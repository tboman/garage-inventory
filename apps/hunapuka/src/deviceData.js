import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore';
import { db } from './firebase';
import { clearJobs, listJobs } from './photoOutbox';

/**
 * What HunaPuka keeps on the device for working offline: Firestore's copy of
 * the inventory and its unsent changes, and photos not uploaded yet. Signing
 * out removes it, so a shared computer keeps nothing of the account.
 */

const SETTLE_MS = 3000;

/** True when changes or photos made here have not reached the server yet. */
export async function hasUnsyncedWork(uid) {
  if (uid && (await listJobs(uid).catch(() => [])).length > 0) return true;
  const settled = await Promise.race([
    waitForPendingWrites(db).then(() => true, () => true),
    new Promise(resolve => setTimeout(() => resolve(false), SETTLE_MS)),
  ]);
  return !settled;
}

/**
 * Deletes this device's copy. Firestore cannot be used again in this page
 * afterwards, so the caller reloads.
 */
export async function clearDeviceData(uid) {
  if (uid) await clearJobs(uid).catch(() => {});
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (err) {
    // Another tab still has it open; that tab's sign-out clears it.
    console.warn('Could not clear the offline copy', err.message);
  }
}
