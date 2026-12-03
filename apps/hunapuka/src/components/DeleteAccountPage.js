import React, { useEffect } from 'react';
import { BRAND } from '../brands';
import { PRO_CONTACT_EMAIL } from '../proApi';
import { COMPANY } from './PrivacyPage';
import useTheme from '../useTheme';
import './LandingPage.css';

/**
 * hunapuka.com/delete-account: how to delete a HunaPuka account and what that
 * removes. Google Play asks for a page like this, readable without signing in,
 * as the app's account deletion link. Keep it in step with deleteAccount.js.
 */

const Mail = () => (
  <a href={`mailto:${PRO_CONTACT_EMAIL}?subject=${encodeURIComponent('Delete my HunaPuka account')}`}>{PRO_CONTACT_EMAIL}</a>
);

const DeleteAccountPage = () => {
  useTheme();
  useEffect(() => {
    document.title = `Delete Your Account · ${BRAND.name}`;
  }, []);

  return (
    <div className="hl">
      <header className="hl-nav">
        <a className="hl-brand" href="/">
          <img src={BRAND.icon} alt="" width="32" height="32" />
          <span>{BRAND.name}</span>
        </a>
      </header>

      <main className="hl-legal">
        <h1>Delete your HunaPuka account</h1>
        <p>
          You can delete your HunaPuka account and its data at any time, from the Android app or the
          website. HunaPuka is run by {COMPANY}.
        </p>

        <h2>In the app or on the website</h2>
        <ol>
          <li>Open the HunaPuka app, or sign in at <a href="/">hunapuka.com</a>.</li>
          <li>Go to <b>Settings</b>.</li>
          <li>Tap <b>Delete Account</b>, type DELETE, and confirm.</li>
        </ol>
        <p>It takes effect right away, and you are signed out.</p>

        <h2>By email</h2>
        <p>
          If you can’t sign in, email <Mail /> from the address you use with HunaPuka and ask us to
          delete your account. We’ll confirm once it’s done.
        </p>

        <h2>What is deleted</h2>
        <ul>
          <li>Every place and item in your inventory, with their details and notes</li>
          <li>Who you share your inventory with (they lose access right away)</li>
          <li>Your uploaded profile picture</li>
          <li>AI agents connected to your inventory</li>
          <li>Your HunaPuka sign-in</li>
        </ul>

        <h2>What is kept</h2>
        <ul>
          <li>
            <b>Your photos.</b> They are in the HunaPuka folder in your own Google Drive, and stay
            there. Delete that folder in Drive if you no longer want them.
          </li>
          <li>
            <b>Server logs</b> that include your account ID, kept for a limited time to fix problems,
            then deleted.
          </li>
          <li>
            <b>StorageLoot.</b> If you also use the same sign-in on storageloot.shop, your sign-in and
            your listings and messages there are kept until you remove them there.
          </li>
        </ul>

        <p>
          See the <a href="/privacy">Privacy Policy</a> for more about what HunaPuka keeps.
        </p>
      </main>

      <footer className="hl-footer">
        <span>© {new Date().getFullYear()} {COMPANY}</span>
        <a href="/">Home</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
      </footer>
    </div>
  );
};

export default DeleteAccountPage;
