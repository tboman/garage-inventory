/**
 * Google sign-in for phones and the installed app, done by hand instead of
 * with Firebase's signInWithRedirect.
 *
 * Firebase's redirect keeps its state in the sessionStorage of
 * /__/auth/handler, which belongs to one browser tab. On Android the installed
 * app opens Google's page in a separate browser tab, so Google's return to the
 * handler finds no state and fails with "missing initial state". Here the
 * state lives in localStorage, which every tab and the installed app share,
 * and Google returns to RETURN_PATH in the app itself, which hands the tokens
 * to Firebase with signInWithCredential (see googleToken.js).
 *
 * Every domain the app runs on needs https://<host>/auth/google in the Google
 * OAuth client's Authorized redirect URIs.
 */

// The Google sign-in client Firebase Auth uses for this project. It is public:
// it appears in every sign-in address.
export const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID ||
  '188446510838-bd6nejqlt3mtqs8lkt6liq4sm5uv1po6.apps.googleusercontent.com';
export const RETURN_PATH = '/auth/google';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const STATE_KEY = 'hp-google-sign-in';
const MAX_AGE_MS = 15 * 60 * 1000;

const randomId = () => {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
};

/** The Google address to send the page to; remembers where to come back to. */
export function googleSignInUrl(loc = window.location) {
  const state = randomId();
  const nonce = randomId();
  const returnTo = loc.pathname === RETURN_PATH ? '/' : `${loc.pathname}${loc.search}${loc.hash}`;
  localStorage.setItem(STATE_KEY, JSON.stringify({ state, nonce, returnTo, at: Date.now() }));
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: `${loc.origin}${RETURN_PATH}`,
    response_type: 'token id_token',
    scope: ['openid', 'email', 'profile', DRIVE_SCOPE].join(' '),
    include_granted_scopes: 'true',
    state,
    nonce,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export function startGoogleSignIn() {
  window.location.assign(googleSignInUrl());
}

const decodeClaims = (jwt) => {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(Array.from(window.atob(part),
      c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
  } catch {
    return null;
  }
};

/**
 * Reads Google's answer when the page is RETURN_PATH. Returns null on any
 * other page; otherwise { returnTo } plus either the tokens, `cancelled`, or
 * an `error` to show. The saved state is used up either way.
 */
export function readGoogleReturn(loc = window.location) {
  if (loc.pathname !== RETURN_PATH) return null;
  const params = new URLSearchParams((loc.hash || '').replace(/^#/, '') || (loc.search || '').replace(/^\?/, ''));
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch { saved = null; }
  localStorage.removeItem(STATE_KEY);
  const returnTo = (saved && typeof saved.returnTo === 'string' && saved.returnTo.startsWith('/')) ? saved.returnTo : '/';

  const error = params.get('error');
  if (error === 'access_denied') return { returnTo, cancelled: true };
  if (error) return { returnTo, error: `Google said “${error}”.` };
  if (!saved || saved.state !== params.get('state') || Date.now() - saved.at > MAX_AGE_MS) {
    return { returnTo, error: 'Sign-in started in another browser or took too long. Try again.' };
  }
  const idToken = params.get('id_token');
  const accessToken = params.get('access_token');
  const claims = idToken && decodeClaims(idToken);
  if (!accessToken || !claims || claims.nonce !== saved.nonce || claims.aud !== GOOGLE_CLIENT_ID) {
    return { returnTo, error: 'Google’s answer could not be checked. Try again.' };
  }
  return { returnTo, idToken, accessToken };
}

let captured = null;

/**
 * Call once before the app renders: takes Google's answer off the address
 * (the tokens must not stay in history) and puts back the page sign-in
 * started from, so the app sees that page's address when it starts.
 */
export function captureGoogleReturn() {
  if (typeof window === 'undefined') return;
  const answer = readGoogleReturn();
  if (!answer) return;
  window.history.replaceState(null, '', answer.returnTo);
  captured = answer;
}

/** The answer captureGoogleReturn kept, once. */
export function takeGoogleReturn() {
  const answer = captured;
  captured = null;
  return answer;
}
