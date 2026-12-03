import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { clearGoogleToken, finishRedirectSignIn, signInWithGoogleAccount } from '../googleToken';
import { clearDeviceData, hasUnsyncedWork } from '../deviceData';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

const SIGNED_IN_KEY = 'hunapuka.signedIn';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  // Why a sign-in that went by redirect (phones) failed, shown once back.
  const [signInError, setSignInError] = useState(null);
  // Changing the name or picture edits the same user object, which React cannot
  // see, so this counts changes to make everything that shows them update.
  const [profileVersion, setProfileVersion] = useState(0);
  const refreshProfile = useCallback(() => setProfileVersion(v => v + 1), []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      // public/index.html reads this before the app loads, to keep the
      // prerendered home page out of sight of people who are signed in.
      try {
        if (firebaseUser) localStorage.setItem(SIGNED_IN_KEY, '1');
        else localStorage.removeItem(SIGNED_IN_KEY);
      } catch (e) { /* storage blocked */ }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    finishRedirectSignIn().catch((err) => {
      console.warn('Google sign-in failed', err);
      setSignInError(`Google sign-in did not finish: ${err.message}`);
    });
  }, []);

  const signInWithGoogle = async () => {
    setSignInError(null);
    try {
      return await signInWithGoogleAccount();
    } catch (err) {
      if (err && err.code === 'auth/popup-closed-by-user') return null;
      setSignInError(`Google sign-in did not finish: ${err.message}`);
      return null;
    }
  };

  const clearSignInError = useCallback(() => setSignInError(null), []);

  // Signing out also deletes the offline copy on this device. Changes that have
  // not synced would go with it, so ask first.
  const logOut = async () => {
    const uid = auth.currentUser ? auth.currentUser.uid : null;
    if (await hasUnsyncedWork(uid) && !window.confirm(
      'Some changes or photos on this device have not synced yet, and signing out deletes them. Sign out anyway?',
    )) return;
    clearGoogleToken();
    await signOut(auth);
    await clearDeviceData(uid);
    try { localStorage.removeItem(SIGNED_IN_KEY); } catch (e) { /* storage blocked */ }
    window.location.reload();
  };

  const value = {
    user, authLoading, signInWithGoogle, signInError, clearSignInError, logOut, profileVersion, refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
