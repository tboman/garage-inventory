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

export const EFFECTIVE = 'December 3, 2026';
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
          It is run by {COMPANY} (“we”, “us”). This policy explains what we keep, where it is kept, who can see it, and how to delete it.
          {BRAND.id !== DEFAULT_BRAND && ` ${BRAND.name} runs on HunaPuka, and this policy applies to it.`}
        </p>

        <h2>The short version</h2>
        <ul>
          <li>Your inventory is private to your account unless you share it.</li>
          <li>Your item photos are saved in your own Google Drive, not on our servers.</li>
          <li>We don’t sell your data, show ads, or use tracking or analytics tools.</li>
          <li>You can delete your account and your data at any time in Settings.</li>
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

        <h2>Your photos and Google Drive</h2>
        <p>
          Item photos are saved in a folder called HunaPuka in your own Google Drive. We ask Google
          only for access to files HunaPuka creates or that you open with it, not the rest of your
          Drive. The photos stay yours: deleting your HunaPuka account doesn’t remove them, and you can
          delete the folder in Drive at any time.
        </p>
        <p>
          When you use Suggest Names, a smaller copy of the photo (about 1000 pixels) is sent to Google
          Cloud Vision to suggest a name, notes and tags. We don’t keep that copy. You can turn Suggest
          Names off when adding things.
        </p>
        <p>
          HunaPuka uses Google services and the data it receives from them only to run your inventory.
          It never uses them, or AI, to generate or alter images, and never to create sexual or intimate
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
            <b>Service providers</b> that run HunaPuka for us: Google (sign-in, Firebase, Cloud Vision
            and Drive).
          </li>
          <li>
            <b>Anyone the law requires</b>, if we receive a valid legal request.
          </li>
        </ul>
        <p>We don’t sell your information or share it for advertising.</p>

        <h2>Your choices</h2>
        <ul>
          <li><b>See and copy your data:</b> Settings → Export Spreadsheet downloads everything in your inventory.</li>
          <li><b>Correct it:</b> edit any item, or your name and picture in Settings.</li>
          <li>
            <b>Delete it:</b> Settings → Delete Account permanently deletes your inventory, share list,
            uploaded picture, agent connections and sign-in. It takes effect right away. You can also
            email <Mail /> and we’ll delete it for you. <a href="/delete-account">How to delete your account</a>.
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
      </footer>
    </div>
  );
};

export default PrivacyPage;
