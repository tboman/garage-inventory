import React from 'react';
import { useAuth } from '../contexts/AuthContext';

const LoginScreen = () => {
  const { signInWithGoogle, signInError } = useAuth();

  return (
    <div className="hp-login">
      <div className="hp-login-card">
        <img className="hp-login-icon" src="/favicon.svg" alt="" width="88" height="88" />
        <h1>HunaPuka</h1>
        <p>Everything you own, and exactly where it is.</p>
        <ul className="hp-login-points">
          <li><i className="fas fa-box-open" aria-hidden="true"></i> Boxes inside shelves inside rooms, as deep as you like</li>
          <li><i className="fas fa-camera" aria-hidden="true"></i> Photos stay in your own Google Drive</li>
          <li><i className="fas fa-user-group" aria-hidden="true"></i> Share a read-only view with family</li>
        </ul>
        <button type="button" className="hp-btn is-filled is-large" onClick={signInWithGoogle}>
          <i className="fab fa-google" aria-hidden="true"></i> Continue with Google
        </button>
        {signInError && <p className="hp-login-error" role="alert">{signInError}</p>}
      </div>
    </div>
  );
};

export default LoginScreen;
