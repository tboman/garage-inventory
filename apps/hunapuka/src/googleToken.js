import { signInWithPopup, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { startGoogleSignIn, takeGoogleReturn } from './googleRedirect';
import { isNativeApp, nativeGoogleSignIn } from './native';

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

// The token is shared by every tab (see storeGoogleToken), so one got in
// another tab, such as the browser tab Android opens for Google's page next to
// the installed app, reaches this one too.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === TOKEN_KEY || e.key === null) notify();
  });
}

export function storeGoogleToken(credential) {
  if (!credential || !credential.accessToken) return;
  const token = credential.accessToken;
  // Google OAuth tokens are valid for ~1 hour; store expiry with 5-min buffer
  const expiry = Date.now() + 55 * 60 * 1000;
  // localStorage, not sessionStorage: on Android a phone sign-in can finish in
  // a different tab from the one that started it.
  localStorage.setItem(EXPIRY_KEY, String(expiry));
  localStorage.setItem(TOKEN_KEY, token);
  notify();
}

export function clearGoogleToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EXPIRY_KEY);
  sessionStorage.removeItem('hunapuka_folder_id');
  notify();
}

export function getCachedGoogleToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  const expiry = Number(localStorage.getItem(EXPIRY_KEY) || 0);
  return token && Date.now() < expiry ? token : null;
}

export function hasValidGoogleToken() {
  return getCachedGoogleToken() !== null;
}

/**
 * Phones sign in by sending the whole page to Google and back, not with a
 * popup, and not with Firebase's own redirect either: both keep their state in
 * one tab's sessionStorage, and on Android Google's return can land in another
 * tab, failing with "missing initial state". See googleRedirect.js.
 */
export function signsInByRedirect() {
  if (typeof window === 'undefined' || isNativeApp()) return false;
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
  if (isNativeApp()) {
    const { accessToken } = await nativeGoogleSignIn();
    storeGoogleToken({ accessToken });
    return { accessToken };
  }
  if (signsInByRedirect()) {
    startGoogleSignIn();
    return new Promise(() => {});
  }
  const result = await signInWithPopup(auth, googleProvider);
  storeGoogleToken(GoogleAuthProvider.credentialFromResult(result));
  return result;
}

/**
 * Finishes a phone sign-in when Google has just sent the page back: signs in
 * to Firebase with Google's tokens and keeps the Drive token. Call once when
 * the app starts (captureGoogleReturn must have run before rendering);
 * resolves to nothing otherwise, or when the person cancelled.
 */
export async function finishRedirectSignIn() {
  const answer = takeGoogleReturn();
  if (!answer || answer.cancelled) return;
  if (answer.error) throw new Error(answer.error);
  storeGoogleToken({ accessToken: answer.accessToken });
  await signInWithCredential(auth, GoogleAuthProvider.credential(answer.idToken, answer.accessToken));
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
    startGoogleSignIn();
    return new Promise(() => {});
  }

  // The Android app asks Android's Google account sheet. It never leaves the
  // page, but it still only opens for something the person tapped, never from
  // a background upload.
  if (isNativeApp()) {
    if (!mayLeavePage) throw new GoogleSignInNeededError();
    if (!pendingSignIn) {
      pendingSignIn = nativeGoogleSignIn()
        .then(({ accessToken }) => {
          storeGoogleToken({ accessToken });
          return accessToken;
        })
        .finally(() => {
          pendingSignIn = null;
        });
    }
    return pendingSignIn;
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
