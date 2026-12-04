import { httpsCallable } from 'firebase/functions';
import { doc, getDoc } from 'firebase/firestore';
import { db, functions } from './firebase';

/**
 * Blocking and reporting unwanted shared inventories, and the Moderation
 * section for moderators. The functions are in functions/src/moderation.js,
 * which keeps the same list of moderators and is what enforces it; here it
 * only decides whether to show the section.
 */

export const MODERATORS = ['tomasboman@gmail.com', 'moderator@hunapuka.com'];

export const isModerator = (user) =>
  Boolean(user && user.emailVerified && MODERATORS.includes((user.email || '').toLowerCase()));

// The same reasons, by key, as REASONS in moderation.js.
export const REASONS = [
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'unwanted', label: 'I don’t know this person or didn’t want it' },
  { value: 'offensive', label: 'Offensive or inappropriate content' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'other', label: 'Something else' },
];
export const DETAILS_MAX = 2000;

const call = (name) => {
  const fn = httpsCallable(functions, name);
  return async (data) => (await fn(data)).data;
};

const block = call('blockSharedInventory');
const list = call('listAbuseReports');
const decide = call('moderateAbuseReport');

// Removes `ownerUid`'s inventory from Shared with Me for good, and with
// `report` ({ reason, details }) also reports it to the moderators.
export const blockSharedInventory = (ownerUid, report = null) => block({ ownerUid, report });

// status: 'open', 'blocked', 'dismissed', 'unblocked' or 'all'.
export const listAbuseReports = async (status = 'open') => (await list({ status })).reports;

// action: 'block', 'unblock' or 'dismiss'.
export const moderateAbuseReport = (reportId, action) => decide({ reportId, action });

// Whether a moderator has suspended this person's sharing.
export const fetchSharingSuspended = async (uid) => (await getDoc(doc(db, 'sharing_blocks', uid))).exists();

const listDeletions = call('listDeletionRequests');
const resolveDeletion = call('resolveDeletionRequest');

// Account deletion requests from hunapuka.com/delete-account.
// status: 'open', 'deleted', 'dismissed' or 'all'.
export const listDeletionRequests = async (status = 'open') => (await listDeletions({ status })).requests;

// action: 'delete' (deletes the account now) or 'dismiss'.
export const resolveDeletionRequest = (requestId, action) => resolveDeletion({ requestId, action });
