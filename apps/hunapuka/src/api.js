import { collection, getDocs, onSnapshot, setDoc, updateDoc, deleteDoc, doc, getDoc, writeBatch } from 'firebase/firestore';
import { arrayUnion, arrayRemove } from 'firebase/firestore';
import { auth, db } from './firebase';
import { extractFileIdFromUrl } from './driveApi';
import { addLocalPhoto, discardLocalPhoto, isLocalPhoto, queueDriveDelete } from './photoOutbox';
import { syncPhotos } from './photoSync';

// Item writes work offline. Firestore applies each write on this device at
// once (it shows straight away, and survives closing the app) and sends it
// when there is a connection; its promise settles only when the server has
// it, which offline can be hours later. So writes are sent, not awaited, and
// a write the server refuses is reported here. Firestore then undoes it on the
// device, and watchItems shows the undo.
let writeErrorHandler = (err) => console.error('A change could not be saved', err);

export function onWriteError(fn) {
  writeErrorHandler = fn;
}

function send(promise) {
  promise.catch(err => writeErrorHandler(err));
}

function getUid() {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  return user.uid;
}

function itemsCol() {
  return collection(db, 'users', getUid(), 'items');
}

function itemDoc(id) {
  return doc(db, 'users', getUid(), 'items', id);
}

// Who this inventory is shared with, by email. Firestore rules match these
// against request.auth.token.email; a Firebase uid would be unusable here
// because nobody can look up another person's uid.
function sharingDoc() {
  return doc(db, 'users', getUid(), 'sharing', 'config');
}

export async function fetchSharedEmails() {
  const snap = await getDoc(sharingDoc());
  if (!snap.exists()) return [];
  const emails = snap.data().emails;
  return Array.isArray(emails) ? emails : [];
}

// A viewer cannot search other people's share lists, so each share also writes
// a reverse-index entry the recipient can read under their own address. The two
// go in one batch: if they could drift, a share would exist that its recipient
// can never discover, or an entry pointing at access that was revoked.
const SHARE_INDEX_VERSION = 1;

function shareIndexDoc(email, ownerUid) {
  return doc(db, 'share_index', email, 'owners', ownerUid);
}

// Shares made before the reverse index existed have no entry, so their
// recipients would never discover them. Backfill those once, tracked by a
// version marker, since an owner cannot read the index to tell what is missing.
export async function ensureShareIndex() {
  const snap = await getDoc(sharingDoc());
  const data = snap.exists() ? snap.data() : {};
  const emails = Array.isArray(data.emails) ? data.emails : [];
  if (data.indexVersion === SHARE_INDEX_VERSION || emails.length === 0) return emails;

  const uid = getUid();
  const batch = writeBatch(db);
  for (const email of emails) {
    batch.set(shareIndexDoc(email, uid), ownerStamp());
  }
  batch.set(sharingDoc(), { indexVersion: SHARE_INDEX_VERSION }, { merge: true });
  await batch.commit();
  return emails;
}

function ownerStamp() {
  const user = auth.currentUser;
  return {
    ownerEmail: (user?.email || '').toLowerCase(),
    ownerName: user?.displayName || '',
    sharedAt: Date.now(),
  };
}

export async function addShare(email) {
  const uid = getUid();
  const current = await fetchSharedEmails();
  const next = current.includes(email) ? current : [...current, email];

  const batch = writeBatch(db);
  batch.set(sharingDoc(), { emails: next, indexVersion: SHARE_INDEX_VERSION }, { merge: true });
  batch.set(shareIndexDoc(email, uid), ownerStamp());
  await batch.commit();
  return next;
}

export async function removeShare(email) {
  const uid = getUid();
  const current = await fetchSharedEmails();
  const next = current.filter(e => e !== email);

  const batch = writeBatch(db);
  batch.set(sharingDoc(), { emails: next, indexVersion: SHARE_INDEX_VERSION }, { merge: true });
  batch.delete(shareIndexDoc(email, uid));
  await batch.commit();
  return next;
}

export async function fetchSharedWithMe() {
  const email = (auth.currentUser?.email || '').toLowerCase();
  if (!email) return [];
  const snapshot = await getDocs(collection(db, 'share_index', email, 'owners'));
  return snapshot.docs.map(d => ({ uid: d.id, ...d.data() }));
}

// createdAt may be an epoch number (written by this client) or a Firestore
// Timestamp (if ever written server-side). Missing on items predating the field.
function toMillis(value) {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  if (typeof value.toMillis === 'function') return value.toMillis();
  return null;
}

function mapItemDoc(d) {
  const data = d.data();
  return {
    id: d.id,
    ...data,
    locationId: data.locationId ?? null,
    order: data.order ?? 0,
    createdAt: toMillis(data.createdAt),
    // Fractions (0-1) of the parent container canvas; null means unplaced.
    x: typeof data.x === 'number' ? data.x : null,
    y: typeof data.y === 'number' ? data.y : null,
    photos: data.photos || [],
  };
}

// Reads someone else's inventory. Only works when they have shared with the
// signed-in account; the rules enforce that, and grant read only.
export async function fetchItemsFor(ownerUid) {
  const snapshot = await getDocs(collection(db, 'users', ownerUid, 'items'));
  return snapshot.docs.map(mapItemDoc);
}

export async function fetchItems() {
  return fetchItemsFor(getUid());
}

/**
 * Follows an inventory as it changes, from this device's copy when offline.
 * onChange(items, { pendingWrites, fromCache }): pendingWrites is true while
 * changes made here have not reached the server yet. Returns the unsubscribe.
 */
export function watchItems(ownerUid, onChange, onError) {
  return onSnapshot(
    collection(db, 'users', ownerUid, 'items'),
    { includeMetadataChanges: true },
    snap => onChange(snap.docs.map(mapItemDoc), {
      pendingWrites: snap.metadata.hasPendingWrites,
      fromCache: snap.metadata.fromCache,
    }),
    onError,
  );
}

export async function createItem(newItem) {
  const { id: _ignored, ...rest } = newItem;
  const data = { ...rest, createdAt: Date.now() };
  const ref = doc(itemsCol());
  send(setDoc(ref, data));
  return { id: ref.id, ...data };
}

// Several items in one write, so a list either all lands or none of it does.
export async function createItems(newItems) {
  const batch = writeBatch(db);
  const createdAt = Date.now();
  const created = newItems.map(({ id: _ignored, ...rest }) => {
    const ref = doc(itemsCol());
    const data = { ...rest, createdAt };
    batch.set(ref, data);
    return { id: ref.id, ...data };
  });
  send(batch.commit());
  return created;
}

// Many items' changes in as few writes as Firestore allows (500 a batch).
export async function updateItems(updates) {
  for (let start = 0; start < updates.length; start += 450) {
    const batch = writeBatch(db);
    for (const { id, fields } of updates.slice(start, start + 450)) batch.update(itemDoc(id), fields);
    send(batch.commit());
  }
}

export async function updateItem(id, fields) {
  send(updateDoc(itemDoc(id), fields));
}

export async function moveItem(id, locationId, order) {
  // Coordinates are relative to the old parent canvas, so reparenting voids them.
  send(updateDoc(itemDoc(id), { locationId, order, x: null, y: null }));
}

export async function placeItem(id, x, y) {
  send(updateDoc(itemDoc(id), { x, y }));
}

export async function unplaceItem(id) {
  send(updateDoc(itemDoc(id), { x: null, y: null }));
}

// A photo leaving the inventory: one still on this device is dropped, and a
// Drive one is deleted from Drive when there is a connection (photoSync).
async function discardPhoto(path) {
  if (isLocalPhoto(path)) {
    await discardLocalPhoto(path);
    return;
  }
  const fileId = extractFileIdFromUrl(path);
  if (!fileId) return; // Legacy Firebase Storage URL — skip
  await queueDriveDelete(fileId, getUid());
  syncPhotos();
}

// photos: the item's photos, from what is on screen (works offline).
export async function deleteItem(id, photos = []) {
  send(deleteDoc(itemDoc(id)));
  for (const path of photos) {
    // eslint-disable-next-line no-await-in-loop
    await discardPhoto(path).catch(err => console.warn('Photo cleanup skipped', err.message));
  }
}

/**
 * Keeps the photo on this device and returns its local: path straight away,
 * online or not; photoSync puts it in Drive when it can.
 */
export async function uploadPhoto(file) {
  const path = await addLocalPhoto(file, getUid());
  syncPhotos();
  return { path };
}

/**
 * Moves one photo off an item into a new item of its own, in a single write so
 * the photo is never on both or neither. Unlike removePhotoFromItem, the Drive
 * file is kept: it now belongs to the new item.
 */
export async function movePhotoToNewItem(fromItemId, photoPath, newItem) {
  const { id: _ignored, ...rest } = newItem;
  const data = { ...rest, photos: [photoPath], createdAt: Date.now() };
  const ref = doc(itemsCol());
  const batch = writeBatch(db);
  batch.set(ref, data);
  batch.update(itemDoc(fromItemId), { photos: arrayRemove(photoPath) });
  send(batch.commit());
  return { id: ref.id, ...data };
}

export async function addPhotoToItem(itemId, _currentPhotos, photoPath) {
  send(updateDoc(itemDoc(itemId), { photos: arrayUnion(photoPath) }));
}

export async function removePhotoFromItem(itemId, _currentPhotos, photoPath) {
  send(updateDoc(itemDoc(itemId), { photos: arrayRemove(photoPath) }));
  await discardPhoto(photoPath);
}
