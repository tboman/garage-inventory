/**
 * Photos taken on this device wait here, in IndexedDB, until they are in the
 * person's Google Drive; so do Drive deletions made while offline. An item
 * points at a waiting photo as `local:<id>` in its photos list, and
 * photoSync.js swaps that for the Drive address once the upload is done.
 *
 * Jobs carry the uid of the account that made them, so a second account
 * signing in on the same device never uploads someone else's photos.
 */

export const LOCAL_PREFIX = 'local:';
export const isLocalPhoto = (path) => typeof path === 'string' && path.startsWith(LOCAL_PREFIX);
export const localIdOf = (path) => path.slice(LOCAL_PREFIX.length);

const DB_NAME = 'hunapuka-outbox';
const STORE = 'jobs';

function indexedDbBackend() {
  let opening = null;
  const open = () => {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return opening;
  };
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    put: (job) => run('readwrite', s => s.put(job)),
    get: (id) => run('readonly', s => s.get(id)),
    delete: (id) => run('readwrite', s => s.delete(id)),
    all: () => run('readonly', s => s.getAll()),
  };
}

/** Keeps jobs in memory: for tests, and browsers without IndexedDB. */
export function memoryBackend() {
  const jobs = new Map();
  return {
    put: async (job) => { jobs.set(job.id, job); },
    get: async (id) => jobs.get(id),
    delete: async (id) => { jobs.delete(id); },
    all: async () => [...jobs.values()],
  };
}

let backend = null;
const store = () => {
  if (!backend) backend = typeof indexedDB !== 'undefined' ? indexedDbBackend() : memoryBackend();
  return backend;
};

/** Tests swap in a fresh memoryBackend(). */
export function setOutboxBackend(next) {
  backend = next;
}

const listeners = new Set();
export function subscribeOutbox(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const changed = () => listeners.forEach(fn => fn());

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Keeps a photo on this device and returns the `local:` path an item uses for it. */
export async function addLocalPhoto(file, uid) {
  const id = newId();
  await store().put({
    id,
    kind: 'upload',
    uid,
    blob: file,
    name: file.name || `photo-${id}.jpg`,
    type: file.type || 'image/jpeg',
    createdAt: Date.now(),
  });
  changed();
  return LOCAL_PREFIX + id;
}

/** The bytes of a photo still waiting to upload, or null once it is gone. */
export async function getLocalPhoto(path) {
  if (!isLocalPhoto(path)) return null;
  const job = await store().get(localIdOf(path));
  return job && job.kind === 'upload' ? job.blob : null;
}

/** Asks for the photo to be named from Cloud Vision once it is uploaded. */
export async function setLocalPhotoNaming(path, naming) {
  const job = await store().get(localIdOf(path));
  if (!job) return;
  await store().put({ ...job, naming });
}

/** A waiting photo that was removed before it was uploaded. */
export async function discardLocalPhoto(path) {
  await store().delete(localIdOf(path));
  changed();
}

/** A Drive photo to delete once there is a connection. */
export async function queueDriveDelete(fileId, uid) {
  await store().put({ id: `delete-${fileId}`, kind: 'delete', fileId, uid, createdAt: Date.now() });
  changed();
}

/** This account's jobs, oldest first. */
export async function listJobs(uid) {
  const all = await store().all();
  return all.filter(j => j.uid === uid).sort((a, b) => a.createdAt - b.createdAt);
}

/** Saves a job's bookkeeping (failed attempts). */
export async function updateJob(job) {
  await store().put(job);
}

export async function finishJob(id) {
  await store().delete(id);
  changed();
}

/** Forgets everything this account left on the device (signing out). */
export async function clearJobs(uid) {
  for (const job of await listJobs(uid)) {
    // eslint-disable-next-line no-await-in-loop
    await store().delete(job.id);
  }
  changed();
}

/** How many photos this account has waiting to upload. */
export async function countWaitingPhotos(uid) {
  return (await listJobs(uid)).filter(j => j.kind === 'upload').length;
}
