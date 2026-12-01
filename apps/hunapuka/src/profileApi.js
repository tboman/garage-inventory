import { updateProfile } from 'firebase/auth';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import { loadBitmap } from './photoSuggest';

/**
 * The person's own name and picture, kept on their Firebase Auth profile.
 * Google fills both in when the account is made; after that they are ours to
 * change. Pictures go to Firebase Storage under avatars/{uid}/ (storage.rules
 * lets only the owner write there); item photos still live in Drive.
 */

export const MAX_NAME_LENGTH = 60;
const AVATAR_SIDE = 256;
const AVATAR_PREFIX = 'avatars/';

const currentUser = () => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  return user;
};

export const cleanName = (name) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);

/** The picture Google has for the account, if any. */
export const googlePhotoOf = (user) =>
  ((user && user.providerData) || []).find(p => p.providerId === 'google.com' && p.photoURL)?.photoURL || null;

/** True when the picture is one uploaded here, not Google's. */
export const isUploadedPhoto = (url) => {
  if (!url) return false;
  try {
    const { hostname, pathname } = new URL(url);
    return hostname === 'firebasestorage.googleapis.com' && decodeURIComponent(pathname).includes(`/o/${AVATAR_PREFIX}`);
  } catch {
    return false;
  }
};

// People you share with see your name in their list, from the entry each
// share writes under their address; keep those entries in step with a rename.
async function refreshShareEntries(user, name) {
  const config = await getDoc(doc(db, 'users', user.uid, 'sharing', 'config'));
  const emails = config.exists() && Array.isArray(config.data().emails) ? config.data().emails : [];
  if (emails.length === 0) return;
  const batch = writeBatch(db);
  const ownerEmail = (user.email || '').toLowerCase();
  for (const email of emails) {
    batch.set(doc(db, 'share_index', email, 'owners', user.uid), { ownerEmail, ownerName: name }, { merge: true });
  }
  await batch.commit();
}

export async function saveDisplayName(name) {
  const user = currentUser();
  const clean = cleanName(name);
  if (!clean) throw new Error('Enter a name.');
  await updateProfile(user, { displayName: clean });
  await refreshShareEntries(user, clean);
  return clean;
}

// A square JPEG, cropped from the middle of the picture.
async function squareJpeg(file) {
  const bitmap = await loadBitmap(file);
  const w = bitmap.width || bitmap.naturalWidth;
  const h = bitmap.height || bitmap.naturalHeight;
  const side = Math.min(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIDE;
  canvas.height = AVATAR_SIDE;
  canvas.getContext('2d').drawImage(bitmap, (w - side) / 2, (h - side) / 2, side, side, 0, 0, AVATAR_SIDE, AVATAR_SIDE);
  if (bitmap.close) bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not read that picture.'))), 'image/jpeg', 0.85);
  });
}

// The old upload is no longer shown anywhere, so it goes; failing to delete it
// only leaves a small file behind.
async function deleteUploaded(url) {
  if (!isUploadedPhoto(url)) return;
  try { await deleteObject(ref(storage, url)); } catch { /* already gone */ }
}

export async function uploadAvatar(file) {
  const user = currentUser();
  if (!file || !/^image\//.test(file.type)) throw new Error('Choose a picture file.');
  const blob = await squareJpeg(file);
  // A new name each time, so browsers never show a cached older picture.
  const target = ref(storage, `${AVATAR_PREFIX}${user.uid}/${Date.now()}.jpg`);
  await uploadBytes(target, blob, { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000' });
  const url = await getDownloadURL(target);
  const previous = user.photoURL;
  await updateProfile(user, { photoURL: url });
  await deleteUploaded(previous);
  return url;
}

/** Back to the Google picture, or to initials when there is none. */
export async function removeAvatar() {
  const user = currentUser();
  const previous = user.photoURL;
  await updateProfile(user, { photoURL: googlePhotoOf(user) });
  await deleteUploaded(previous);
}
