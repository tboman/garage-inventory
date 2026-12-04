import React, { useEffect } from 'react';
import { BRAND, DEFAULT_BRAND } from '../brands';
import { PRO_CONTACT_EMAIL } from '../proApi';
import useTheme from '../useTheme';
import './LandingPage.css';

/**
 * hunapuka.com/privacy: what HunaPuka keeps, where, who sees it, and how to
 * delete it. Linked from the landing page, the sign-in card, and Settings, and
 * given to the app stores and Google's OAuth consent screen. Keep it in step
 * with what the app actually does; change EFFECTIVE when the text changes.
 */

export const EFFECTIVE = 'December 4, 2026';
const CONTACT = PRO_CONTACT_EMAIL;
// Who runs HunaPuka.
export const COMPANY = 'XentraNET Solutions';
const ADDRESS = ['362 3rd Ave', 'San Francisco, CA 94118'];

const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

const PrivacyPage = () => {
  useTheme();
  useEffect(() => {
    document.title = `Privacy Policy · ${BRAND.name}`;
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
        <h1>Privacy Policy</h1>
        <p className="hl-legal-date">Effective {EFFECTIVE}</p>

        <p>
          HunaPuka is a private inventory of the things you own and where they are.
          It is run by {COMPANY} (“we”, “us”). This policy explains what we collect, including the data we receive from Google, how we use it, where it is kept, who can see it, how we protect it, how long we keep it, and how to delete it.
          {BRAND.id !== DEFAULT_BRAND && ` ${BRAND.name} runs on HunaPuka, and this policy applies to it.`}
        </p>

        <h2>The short version</h2>
        <ul>
          <li>Your inventory is private to your account unless you share it.</li>
          <li>Your item photos are saved in your own Google Drive, not on our servers.</li>
          <li>We don’t sell your data, show ads, or use tracking or analytics tools.</li>
          <li>
            You can delete your account and your data at any time in Settings, or ask us to on
            the <a href="/delete-account">account deletion page</a>.
          </li>
        </ul>

        <h2>What we keep</h2>
        <ul>
          <li>
            <b>Your Google account basics.</b> When you sign in with Google we receive your name, email
            address and profile picture, and keep them on your sign-in account. You can change the name
            and picture in Settings.
          </li>
          <li>
            <b>Your inventory.</b> The places and items you add: names, descriptions, tags, notes,
            values, serial numbers, warranty details, where each thing is, and which photos belong to it.
          </li>
          <li>
            <b>Your share list.</b> The email addresses you share your inventory with. Each of those
            people also gets an entry with your name and email, so they can find what you shared.
          </li>
          <li>
            <b>Blocks and reports.</b> If you block an inventory someone shared with you, we keep that
            you blocked it, with its owner’s name and email. If you also report it, we keep the report:
            your name and email, the reason, and anything you write.
          </li>
          <li>
            <b>A profile picture you upload</b>, if you choose one instead of your Google picture.
          </li>
          <li>
            <b>AI agent connections.</b> If you connect a personal AI agent, we keep which agent it is,
            what you allowed it to do, and when it last used that access.
          </li>
          <li>
            <b>Counts and logs.</b> How many photos you had named each month (to keep within a free
            limit), and server logs that include your account ID, which help us fix problems and are
            kept for a limited time.
          </li>
        </ul>

        <h2>Google user data</h2>
        <p>HunaPuka asks Google for three permissions, and uses each only for the feature named here.</p>
        <ul>
          <li>
            <b>Your name, email address and profile picture</b> (Google Sign-In: openid, email,
            profile). Used to create your account, sign you in, show who you are in the app, and show
            your name and email to the people you choose to share your inventory with.
          </li>
          <li>
            <b>Files HunaPuka creates in your Google Drive</b> (drive.file). Used to save your item
            photos in a folder called HunaPuka in your own Drive, and to show them to you in the app.
            HunaPuka cannot see, open or change any other file in your Drive. The photos stay in your
            Drive, not on our servers, and deleting your HunaPuka account doesn’t remove them; you can
            delete the folder in Drive at any time.
          </li>
          <li>
            <b>A short-lived Google access token</b> that lets the app reach those Drive files. It is
            kept only on your device, expires within an hour, and is never stored on our servers.
          </li>
        </ul>
        <p>
          When you use Suggest Names, a smaller copy of an item photo (about 1000 pixels) is sent to
          Google Cloud Vision to suggest a name, notes and tags. We don’t keep that copy, and you can
          turn Suggest Names off when adding things.
        </p>
        <p>
          We use Google user data only to provide and improve HunaPuka’s features that you use. We
          don’t use it for advertising, sell it, or transfer it to anyone except as described in “Who
          can see it” below. No person at {COMPANY} reads it unless you ask us to (for example, for
          support), it is needed for security or to comply with the law.
        </p>
        <p>
          <b>AI and machine learning.</b> We do not use Google user data, including data from Google
          Workspace APIs such as Drive, to develop, improve or train generalized or non-personalized AI
          or machine-learning models, and we don’t let anyone else do so. HunaPuka never uses Google
          APIs, Google user data or AI to generate or alter images, or to create sexual or intimate
          imagery of anyone, including AI-generated non-consensual intimate imagery.
        </p>
        <p>
          HunaPuka’s use and transfer of information received from Google APIs adheres to
          the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google
          API Services User Data Policy</a>, including the Limited Use requirements.
        </p>

        <h2>Where it is kept</h2>
        <p>
          Your inventory, share list, uploaded profile picture and agent connections are stored with
          Google Firebase (Google Cloud). So that HunaPuka works without a connection, the website
          and the Android app also keep a copy of your inventory on your device, and keep photos you
          add there until they are uploaded to your Drive. Signing out, or uninstalling the app,
          removes them from the device. The app also saves a few settings on your device: your appearance
          choice, a short-lived Google access token so photos load, and similar.
          If an AI agent you connected opens HunaPuka pages for you, a sign-in cookie is set for that.
        </p>

        <h2>Who can see it</h2>
        <ul>
          <li><b>You.</b></li>
          <li>
            <b>People you share with</b> can view your places and items, read-only. You can stop sharing
            with anyone at any time.
          </li>
          <li>
            <b>AI agents you connect</b> can read or change your inventory only as far as you allowed
            when you connected them. You can disconnect them in Settings.
          </li>
          <li>
            <b>HunaPuka’s moderators</b>, if someone you shared with reports your inventory: they see
            the report, your name and email, the item names in your inventory, and how many people you
            share with, so they can decide whether to stop your sharing. If you report an inventory, they
            see your report with your name and email. The owner is never told who blocked or reported them.
          </li>
          <li>
            <b>Service providers</b> that run HunaPuka for us: Google (sign-in, Firebase, Cloud Vision
            and Drive).
          </li>
          <li>
            <b>Anyone the law requires</b>, if we receive a valid legal request.
          </li>
        </ul>
        <p>We don’t sell your information or share it for advertising.</p>

        <h2>How we protect it</h2>
        <ul>
          <li>Everything sent between the app and our servers, Google Drive and Cloud Vision is encrypted in transit (HTTPS/TLS).</li>
          <li>Data stored with Google Firebase and Google Cloud is encrypted at rest.</li>
          <li>
            Security rules on our database let only you, and the people you share with (read-only),
            open your inventory. Access to our systems is limited to the people who run HunaPuka.
          </li>
        </ul>

        <h2>How long we keep it</h2>
        <ul>
          <li><b>Your account and inventory:</b> until you delete them, or delete your account.</li>
          <li><b>Your share list:</b> until you stop sharing, or delete your account.</li>
          <li><b>AI agent connections:</b> until you disconnect the agent, or delete your account.</li>
          <li>
            <b>Blocks and reports you make:</b> until you delete your account. Reports about you, and a
            moderator’s decision to stop your sharing, are kept as moderation records for as long as
            they are needed to prevent abuse.
          </li>
          <li><b>Photo-naming counts:</b> a number per month, deleted with your account.</li>
          <li>
            <b>Account deletion requests</b> sent from the <a href="/delete-account">account deletion page</a>:
            the address, any note, and when it was sent and handled. Only our moderators see them. We
            keep a handled request as the record that we deleted the account, or why we didn’t. A
            count of requests from each network address is kept for two hours, to stop floods.
          </li>
          <li><b>Server logs:</b> about 30 days, then deleted automatically.</li>
          <li><b>Photo copies sent to Cloud Vision:</b> not kept.</li>
          <li><b>Item photos:</b> in your own Google Drive, under your control.</li>
        </ul>
        <p>
          When you delete your account, everything above that we hold is deleted right away, except
          server logs, which expire on their own, moderation records about you, and the record of a
          deletion request.
        </p>

        <h2>Your choices</h2>
        <ul>
          <li><b>See and copy your data:</b> Settings → Export Spreadsheet downloads everything in your inventory.</li>
          <li><b>Correct it:</b> edit any item, or your name and picture in Settings.</li>
          <li>
            <b>Delete it:</b> Settings → Delete Account permanently deletes your inventory, share list,
            uploaded picture, agent connections and sign-in. It takes effect right away. You can also
            ask us on the <a href="/delete-account">account deletion page</a>, without signing in, or email{' '}
            <Mail />, and we’ll delete it for you.
          </li>
        </ul>

        <h2>Children</h2>
        <p>HunaPuka isn’t meant for children under 13, and we don’t knowingly collect their information.</p>

        <h2>Changes</h2>
        <p>
          If we change this policy we’ll update the date above, and tell you in the app before a change
          that affects how your data is used. For example, if we start storing photos on HunaPuka for
          Pro, this page will say so first.
        </p>

        <h2>Contact</h2>
        <p>Questions or requests: <Mail />, or write to us at:</p>
        <address className="hl-legal-address">
          {COMPANY}<br />
          {ADDRESS.map(line => <React.Fragment key={line}>{line}<br /></React.Fragment>)}
        </address>
      </main>

      <footer className="hl-footer">
        <span>© {new Date().getFullYear()} {COMPANY}</span>
        <a href="/">Home</a>
        <a href="/terms">Terms of Service</a>
        <a href="/delete-account">Delete Account</a>
      </footer>
    </div>
  );
};

export default PrivacyPage;
