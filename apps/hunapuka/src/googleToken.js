import { signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider } from 'firebase/auth';
import { auth, googleProvider } from './firebase';

const TOKEN_KEY = 'google_access_token';
const EXPIRY_KEY = 'google_token_expiry';

// Every DriveImage asks for a token independently, so a view holding many
// photos would otherwise fire one signInWithPopup per image at the same instant.
// Firebase services a single popup and rejects the rest with
// "INTERNAL ASSERTION FAILED: Pending promise was never set", and the browser
// blocks the extra windows. Concurrent callers share this one in-flight promise.
let pendingSignIn = null;

// Components watch the token so a reconnect can retry every image at once.
const listeners = new Set();

export function subscribeGoogleToken(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach(fn => fn());
}

export function storeGoogleToken(credential) {
  if (!credential || !credential.accessToken) return;
  const token = credential.accessToken;
  // Google OAuth tokens are valid for ~1 hour; store expiry with 5-min buffer
  const expiry = Date.now() + 55 * 60 * 1000;
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(EXPIRY_KEY, String(expiry));
  notify();
}

export function clearGoogleToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(EXPIRY_KEY);
  sessionStorage.removeItem('hunapuka_folder_id');
  notify();
}

export function getCachedGoogleToken() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const expiry = Number(sessionStorage.getItem(EXPIRY_KEY) || 0);
  return token && Date.now() < expiry ? token : null;
}

export function hasValidGoogleToken() {
  return getCachedGoogleToken() !== null;
}

/**
 * Phones sign in by sending the whole page to Google and back, not with a
 * popup. On Android, Google's return to hunapuka.com/__/auth/handler can land
 * in the installed app's window instead of the popup, where the state the
 * popup saved does not exist, and sign-in fails with "missing initial state".
 * Firebase recommends redirects on mobile for the same reason.
 */
export function signsInByRedirect() {
  if (typeof window === 'undefined') return false;
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  return standalone || /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent || '');
}

export class GoogleSignInNeededError extends Error {
  constructor() {
    super('Google Drive needs you to sign in again. Tap Reconnect, then try again.');
    this.name = 'GoogleSignInNeededError';
  }
}

/**
 * Signs in with Google, by popup on computers and by redirect on phones. A
 * redirect leaves the page, so the returned promise never settles there; the
 * result is picked up by finishRedirectSignIn when the app loads again.
 */
export async function signInWithGoogleAccount() {
  if (signsInByRedirect()) {
    await signInWithRedirect(auth, googleProvider);
    return new Promise(() => {});
  }
  const result = await signInWithPopup(auth, googleProvider);
  storeGoogleToken(GoogleAuthProvider.credentialFromResult(result));
  return result;
}

/**
 * Keeps the Drive token from a redirect sign-in. Call once when the app
 * starts; resolves to nothing when the page was not opened by a redirect.
 */
export async function finishRedirectSignIn() {
  const result = await getRedirectResult(auth);
  if (result) storeGoogleToken(GoogleAuthProvider.credentialFromResult(result));
}

/**
 * Returns a Google token for Drive, signing in when there is no usable cached
 * one. Only call this from something the user actually clicked: a popup with no
 * user gesture behind it gets blocked. Rendering never calls this.
 *
 * On phones, signing in leaves the page. Pass `mayLeavePage: true` only where
 * that loses nothing (a sign-in button); elsewhere, such as in the middle of an
 * upload, a missing token throws GoogleSignInNeededError instead.
 */
export async function getGoogleAccessToken({ mayLeavePage = false } = {}) {
  const cached = getCachedGoogleToken();
  if (cached) return cached;

  if (signsInByRedirect()) {
    if (!mayLeavePage) throw new GoogleSignInNeededError();
    await signInWithRedirect(auth, googleProvider);
    return new Promise(() => {});
  }

  if (!pendingSignIn) {
    pendingSignIn = signInWithPopup(auth, googleProvider)
      .then(result => {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        storeGoogleToken(credential);
        if (!credential || !credential.accessToken) {
          throw new Error('Google sign-in returned no Drive access token');
        }
        return credential.accessToken;
      })
      .finally(() => {
        pendingSignIn = null;
      });
  }

  return pendingSignIn;
}
