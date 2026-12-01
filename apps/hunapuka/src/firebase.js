import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { getStorage } from 'firebase/storage';
import { isBrandHost } from './brands';

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  // Each brand's domain signs in on itself (Hosting serves /__/auth/ on every
  // connected domain), so phones' redirect sign-in stays on one site. Local
  // and preview addresses use the configured one.
  authDomain: typeof window !== 'undefined' && isBrandHost(window.location.hostname)
    ? window.location.hostname
    : process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');
export const db = getFirestore(app);
export const functions = getFunctions(app, 'us-central1');
// Only profile pictures live here; item photos stay in each person's Drive.
export const storage = getStorage(app);
