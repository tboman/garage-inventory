import React, { useEffect, useState } from 'react';
import { BRAND } from '../brands';
import { PRO_CONTACT_EMAIL } from '../proApi';
import { COMPANY } from './PrivacyPage';
import useTheme from '../useTheme';
import { useAuth } from '../contexts/AuthContext';
import { requestAccountDeletion } from '../accountApi';
import './LandingPage.css';

/**
 * hunapuka.com/delete-account: how to delete a HunaPuka account and what that
 * removes. Google Play asks for a page like this, readable without signing in,
 * as the app's account deletion link. Keep it in step with deleteAccount.js.
 *
 * Ask Us to Delete It sends a request to the moderators' Operations tab
 * (functions/src/deletionRequests.js), who delete the account by hand. It works
 * signed out; signed in to the same address, the request counts as confirmed.
 */

const NOTE_MAX = 1000;

const RequestForm = () => {
  const { user } = useAuth() || {};
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const signedInAs = user && user.emailVerified ? user.email : null;

  useEffect(() => {
    if (signedInAs) setEmail(current => current || signedInAs);
  }, [signedInAs]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { verified } = await requestAccountDeletion(email.trim(), note.trim());
      setSent({ email: email.trim().toLowerCase(), verified });
    } catch (err) {
      setError(err && err.message ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <p className="hl-delete-sent" role="status">
        We’ve got your request to delete the account for <b>{sent.email}</b>.{' '}
        {sent.verified
          ? 'We’ll delete it and email that address when it’s done, usually within a few days.'
          : 'We’ll email that address to confirm it was you before we delete anything.'}
      </p>
    );
  }

  return (
    <form className="hl-delete-form" onSubmit={submit}>
      <label htmlFor="hl-delete-email">Email address you use with HunaPuka</label>
      <input
        id="hl-delete-email"
        className="hp-field"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={e => setEmail(e.target.value)}
      />
      <label htmlFor="hl-delete-note">Anything we should know (optional)</label>
      <textarea
        id="hl-delete-note"
        className="hp-field"
        rows={3}
        maxLength={NOTE_MAX}
        value={note}
        onChange={e => setNote(e.target.value)}
      />
      {signedInAs && (
        <p className="hl-note">
          You’re signed in as {signedInAs}, so a request for that address needs no further check.
        </p>
      )}
      <button type="submit" className="hp-btn is-filled" disabled={busy || !email.trim()}>
        {busy ? 'Sending…' : 'Ask Us to Delete My Account'}
      </button>
      {error && <p className="hl-error" role="alert">{error}</p>}
    </form>
  );
};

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

        <h2>Ask us to delete it</h2>
        <p>
          Can’t sign in, or don’t have the app any more? Send us the address you use with HunaPuka
          and we’ll delete the account for you. Unless you’re signed in to that address in this
          browser, we’ll email it to check the request came from you first.
        </p>
        <RequestForm />
        <p>
          You can also email <Mail /> from that address. We’ll confirm once it’s done.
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
