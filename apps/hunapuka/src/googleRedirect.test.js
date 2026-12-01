import { webcrypto } from 'crypto';
import {
  googleSignInUrl, readGoogleReturn, GOOGLE_CLIENT_ID, RETURN_PATH, DRIVE_SCOPE,
} from './googleRedirect';

beforeAll(() => {
  if (!window.crypto || !window.crypto.getRandomValues) {
    Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
  }
});
beforeEach(() => localStorage.clear());

const at = (pathname, search = '', hash = '') => ({ origin: 'https://hunapuka.com', pathname, search, hash });
const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const idTokenFor = (claims) => `${b64url({ alg: 'RS256' })}.${b64url(claims)}.sig`;

function startFrom(page) {
  const url = new URL(googleSignInUrl(page));
  return Object.fromEntries(url.searchParams);
}

function answer(params) {
  return at(RETURN_PATH, '', `#${new URLSearchParams(params)}`);
}

test('sends Google the client, the return address on this domain, and Drive access', () => {
  const p = startFrom(at('/', '?label=K7Q2M9XD'));
  expect(p.client_id).toBe(GOOGLE_CLIENT_ID);
  expect(p.redirect_uri).toBe('https://hunapuka.com/auth/google');
  expect(p.response_type).toBe('token id_token');
  expect(p.scope.split(' ')).toContain(DRIVE_SCOPE);
  expect(p.state).toMatch(/^[0-9a-f]{32}$/);
  expect(p.nonce).toMatch(/^[0-9a-f]{32}$/);
});

test('a matching answer gives the tokens and the page to go back to', () => {
  const p = startFrom(at('/', '?label=K7Q2M9XD'));
  const idToken = idTokenFor({ aud: GOOGLE_CLIENT_ID, nonce: p.nonce, name: 'Ünïcode' });
  const got = readGoogleReturn(answer({ state: p.state, access_token: 'ya29.x', id_token: idToken }));
  expect(got).toEqual({ returnTo: '/?label=K7Q2M9XD', idToken, accessToken: 'ya29.x' });
  // The state is used up: the same answer again is refused.
  expect(readGoogleReturn(answer({ state: p.state, access_token: 'ya29.x', id_token: idToken })).error).toBeTruthy();
});

test('refuses a wrong state, nonce or audience', () => {
  let p = startFrom(at('/'));
  expect(readGoogleReturn(answer({ state: 'nope', access_token: 'a', id_token: idTokenFor({ aud: GOOGLE_CLIENT_ID, nonce: p.nonce }) })).error)
    .toMatch(/another browser/);
  p = startFrom(at('/'));
  expect(readGoogleReturn(answer({ state: p.state, access_token: 'a', id_token: idTokenFor({ aud: GOOGLE_CLIENT_ID, nonce: 'x' }) })).error)
    .toMatch(/could not be checked/);
  p = startFrom(at('/'));
  expect(readGoogleReturn(answer({ state: p.state, access_token: 'a', id_token: idTokenFor({ aud: 'other', nonce: p.nonce }) })).error)
    .toMatch(/could not be checked/);
});

test('cancelling is not an error, and other pages are ignored', () => {
  startFrom(at('/items'));
  expect(readGoogleReturn(answer({ error: 'access_denied' }))).toEqual({ returnTo: '/items', cancelled: true });
  expect(readGoogleReturn(at('/'))).toBeNull();
});

test('starting from the return page itself goes back to the start', () => {
  const p = startFrom(at(RETURN_PATH));
  const got = readGoogleReturn(answer({ state: p.state, access_token: 'a', id_token: idTokenFor({ aud: GOOGLE_CLIENT_ID, nonce: p.nonce }) }));
  expect(got.returnTo).toBe('/');
});
