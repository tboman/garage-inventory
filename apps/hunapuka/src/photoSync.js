import { collection, getDocs, query, updateDoc, waitForPendingWrites, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { uploadFileToDrive, deleteFileFromDrive } from './driveApi';
import { clearGoogleToken, getCachedGoogleToken } from './googleToken';
import { rememberPhotoBlob } from './components/DriveImage';
import { LOCAL_PREFIX, listJobs, finishJob, updateJob } from './photoOutbox';

/**
 * Sends photos taken on this device to Google Drive, and carries out Drive
 * deletions, whenever there is a connection and a Google token. Item edits
 * need none of this: Firestore keeps them on the device and sends them itself.
 *
 * For each waiting photo it finds the items that point at its `local:` path,
 * uploads it, and puts the Drive address in its place, keeping the photo's
 * position. A photo no item points at any more is dropped without uploading.
 * Item writes are saved first, so a photo item made offline exists on the
 * server before its photo is attached.
 */

const MAX_ATTEMPTS = 5;
const WAIT_FOR_WRITES_MS = 20000;

const needsSignIn = (err) =>
  !!err && (err.name === 'GoogleSignInNeededError' || / 401\b/.test(err.message || ''));
const isGone = (err) => !!err && / 404\b/.test(err.message || '');

export function createPhotoSync(deps) {
  let running = null;
  let again = false;
  let namingHandler = null;

  async function runOnce() {
    const uid = deps.getUid();
    if (!uid || !deps.isOnline()) return;
    const jobs = await deps.listJobs(uid);
    if (jobs.length === 0 || !deps.hasToken()) return;

    await deps.waitForWrites();

    for (const job of jobs) {
      if ((job.attempts || 0) >= MAX_ATTEMPTS) continue;
      try {
        if (job.kind === 'delete') {
          try {
            await deps.deleteFromDrive(job.fileId);
          } catch (err) {
            if (!isGone(err)) throw err;
          }
          await deps.finishJob(job.id);
          continue;
        }

        const ref = LOCAL_PREFIX + job.id;
        const holders = await deps.findItemsWithPhoto(uid, ref);
        if (holders.length === 0) {
          await deps.finishJob(job.id);
          continue;
        }
        const file = new File([job.blob], job.name, { type: job.type });
        const { fileId, viewUrl } = await deps.upload(file);
        deps.rememberBlob(fileId, job.blob);
        holders.forEach(h => h.setPhotos(h.photos.map(p => (p === ref ? viewUrl : p))));
        await deps.finishJob(job.id);
        if (job.naming && namingHandler) {
          Promise.resolve(namingHandler(job.naming, job.blob)).catch(() => {});
        }
      } catch (err) {
        if (needsSignIn(err)) {
          deps.signInLost();
          return;
        }
        if (!deps.isOnline()) return;
        console.warn('Photo sync: will retry', err.message);
        await deps.updateJob({ ...job, attempts: (job.attempts || 0) + 1, lastError: String(err.message || err) });
        // A failed fetch usually means the connection went; try again later.
        if (err instanceof TypeError) return;
      }
    }
  }

  return {
    /** Runs a sync now, or once more after the one already running. */
    syncPhotos() {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        try {
          do {
            again = false;
            // eslint-disable-next-line no-await-in-loop
            await runOnce();
          } while (again);
        } catch (err) {
          console.warn('Photo sync stopped', err.message);
        } finally {
          running = null;
        }
      })();
      return running;
    },
    /** fn(naming, blob): names a photo item from its photo after upload. */
    setNamingHandler(fn) {
      namingHandler = fn;
    },
  };
}

const withTimeout = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);

const photoSync = createPhotoSync({
  getUid: () => (auth.currentUser ? auth.currentUser.uid : null),
  isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  hasToken: () => getCachedGoogleToken() !== null,
  waitForWrites: () => withTimeout(waitForPendingWrites(db), WAIT_FOR_WRITES_MS),
  listJobs,
  finishJob,
  updateJob,
  async findItemsWithPhoto(uid, ref) {
    const snap = await getDocs(query(collection(db, 'users', uid, 'items'), where('photos', 'array-contains', ref)));
    return snap.docs.map(d => ({
      photos: d.data().photos || [],
      // Not awaited: Firestore applies it here at once and sends it when it can.
      setPhotos: (photos) => { updateDoc(d.ref, { photos }).catch(err => console.warn('Photo sync: item update failed', err.message)); },
    }));
  },
  upload: uploadFileToDrive,
  deleteFromDrive: deleteFileFromDrive,
  rememberBlob: rememberPhotoBlob,
  signInLost: clearGoogleToken,
});

export const syncPhotos = photoSync.syncPhotos;
export const setNamingHandler = photoSync.setNamingHandler;
