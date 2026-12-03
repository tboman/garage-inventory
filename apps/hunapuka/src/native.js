import { signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { auth } from './firebase';

/**
 * The Android app is this same web app inside a Capacitor shell, which puts
 * window.Capacitor on the page. Google does not allow its sign-in page inside
 * an app's web view, so there sign-in goes through Android's own Google
 * account sheet (the @capacitor-firebase/authentication plugin), and the
 * tokens it returns sign in to Firebase here, as on the web.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export function isNativeApp() {
  return typeof window !== 'undefined' &&
    !!window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform();
}

/**
 * Signs in with the Google account sheet, with Drive access. Resolves to
 * { accessToken } once Firebase is signed in too. Also used to get a fresh
 * Drive token, since Google's last about an hour.
 */
export async function nativeGoogleSignIn() {
  // Loaded only in the app, so the website never downloads the plugin.
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  const result = await FirebaseAuthentication.signInWithGoogle({
    scopes: [DRIVE_SCOPE],
    skipNativeAuth: true,
  });
  const credential = result && result.credential;
  if (!credential || !credential.idToken) throw new Error('Google sign-in did not finish.');
  if (!credential.accessToken) throw new Error('Google sign-in returned no Drive access.');
  await signInWithCredential(auth, GoogleAuthProvider.credential(credential.idToken, credential.accessToken));
  return { accessToken: credential.accessToken };
}
