import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { clearGoogleToken, finishRedirectSignIn, signInWithGoogleAccount } from '../googleToken';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  // Why a sign-in that went by redirect (phones) failed, shown once back.
  const [signInError, setSignInError] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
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

  const logOut = () => {
    clearGoogleToken();
    return signOut(auth);
  };

  const value = { user, authLoading, signInWithGoogle, signInError, clearSignInError, logOut };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
