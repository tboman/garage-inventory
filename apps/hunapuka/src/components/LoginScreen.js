import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { BRAND, DEFAULT_BRAND } from '../brands';
import LandingPage from './LandingPage';
import { isNativeApp } from '../native';

// hunapuka.com gets the full landing page; partner brands and the Android app
// (already installed, nothing to sell) keep this short card.
const LoginScreen = ({ themePreference, onThemeChange }) => {
  const { signInWithGoogle, signInError } = useAuth();
  if (BRAND.id === DEFAULT_BRAND && !isNativeApp()) {
    return <LandingPage themePreference={themePreference} onThemeChange={onThemeChange} />;
  }

  return (
    <div className="hp-login">
      <div className="hp-login-card">
        <img className="hp-login-icon" src={BRAND.icon} alt="" width="88" height="88" />
        <h1>{BRAND.name}</h1>
        <p>{BRAND.tagline}</p>
        <ul className="hp-login-points">
          {BRAND.points.map(([icon, text]) => (
            <li key={text}><i className={icon} aria-hidden="true"></i> {text}</li>
          ))}
        </ul>
        <button type="button" className="hp-btn is-filled is-large" onClick={signInWithGoogle}>
          <i className="fab fa-google" aria-hidden="true"></i> Continue with Google
        </button>
        {signInError && <p className="hp-login-error" role="alert">{signInError}</p>}
        <p className="hp-login-legal"><a href="/terms">Terms of Service</a> · <a href="/privacy">Privacy Policy</a> · <a href="/delete-account">Delete Account</a></p>
      </div>
    </div>
  );
};

export default LoginScreen;
