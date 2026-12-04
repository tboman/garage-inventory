import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

/**
 * Deleting the account, through the deleteHunapukaAccount function, which
 * removes the items, share list, profile pictures and agent connections and
 * then the sign-in. Photos in the person's Google Drive stay theirs.
 */

export const CONFIRM_WORD = 'DELETE';

const callDelete = httpsCallable(functions, 'deleteHunapukaAccount');

// { signInKept }: true when storageloot.shop still uses the same sign-in.
export const deleteAccount = async () => {
  const { data } = await callDelete({ confirm: CONFIRM_WORD });
  return { signInKept: Boolean(data && data.signInKept) };
};

const callRequest = httpsCallable(functions, 'requestAccountDeletion');

// hunapuka.com/delete-account: asks the moderators to delete the account that
// uses `email` (functions/src/deletionRequests.js). { verified } is true when
// this browser is signed in to that same address.
export const requestAccountDeletion = async (email, note) => {
  const { data } = await callRequest({ email, note });
  return { verified: Boolean(data && data.verified) };
};
