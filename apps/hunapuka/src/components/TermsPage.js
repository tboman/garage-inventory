import React, { useEffect } from 'react';
import { BRAND } from '../brands';
import { PRO_CONTACT_EMAIL } from '../proApi';
import { COMPANY } from './PrivacyPage';
import useTheme from '../useTheme';
import './LandingPage.css';

/**
 * hunapuka.com/terms: the Terms of Service, with the acceptable-use rules
 * (including the ban on non-consensual intimate imagery), how HunaPuka uses
 * Google services, and the warranty disclaimer. A standalone page like
 * /privacy, prerendered to HTML by scripts/prerender-pages.js. Change EFFECTIVE
 * when the text changes.
 */
export const TERMS_EFFECTIVE = 'December 3, 2026';

const Mail = () => <a href={`mailto:${PRO_CONTACT_EMAIL}`}>{PRO_CONTACT_EMAIL}</a>;
const ext = { target: '_blank', rel: 'noopener noreferrer' };

const TermsPage = () => {
  useTheme();
  useEffect(() => {
    document.title = `Terms of Service · ${BRAND.name}`;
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
        <h1>Terms of Service</h1>
        <p className="hl-legal-date">Effective {TERMS_EFFECTIVE}</p>

        <p>
          These terms are an agreement between you and {COMPANY} (“we”, “us”), which runs HunaPuka on
          the web at hunapuka.com and as an Android app. By creating an account or using HunaPuka you
          agree to them. If you don’t agree, please don’t use HunaPuka.
        </p>

        <h2>1. What HunaPuka is</h2>
        <p>
          HunaPuka is a home inventory app. It helps you record the things you own, which room, shelf
          or box they are in, and details such as value, serial number and warranty, so you can find
          things, share a read-only view with your household, and prepare a list for insurance. It is
          meant for personal and household use.
        </p>

        <h2>2. Your account</h2>
        <ul>
          <li>You sign in with a Google account. Keep it secure; you are responsible for what happens under your account.</li>
          <li>You must be at least 13 years old, and old enough to agree to these terms where you live.</li>
          <li>Give accurate information, and use HunaPuka only for yourself or your household.</li>
        </ul>

        <h2>3. How HunaPuka uses Google services</h2>
        <p>HunaPuka uses Google services only to provide its features:</p>
        <ul>
          <li><b>Google Sign-In</b>, to create your account and sign you in.</li>
          <li><b>Google Drive</b>, to save your item photos in a HunaPuka folder in your own Drive. HunaPuka can reach only the files it creates or you open with it.</li>
          <li><b>Google Cloud Vision</b>, when you use Suggest Names, to suggest a name, notes and tags from a photo of something you own.</li>
        </ul>
        <p>
          HunaPuka complies with the <a href="https://developers.google.com/terms" {...ext}>Google APIs
          Terms of Service</a> and the <a href="https://developers.google.com/terms/api-services-user-data-policy" {...ext}>Google
          API Services User Data Policy</a>, including the Limited Use requirements. HunaPuka does not
          use AI to generate or alter images, and never uses Google APIs, Google user data or AI to
          create sexual or intimate imagery of anyone, including AI-generated non-consensual intimate
          imagery (NCII). Your use of Google’s services is also covered by Google’s own terms. See
          our <a href="/privacy">Privacy Policy</a> for what data we receive and how we handle it.
        </p>

        <h2>4. Acceptable use</h2>
        <p>You agree not to use HunaPuka to store, share or create:</p>
        <ul>
          <li>Non-consensual intimate imagery of anyone, real or AI-generated, or any sexual content involving minors.</li>
          <li>Content that is illegal, or that harasses, threatens, defames or invades the privacy of others.</li>
          <li>Content you don’t have the right to use.</li>
          <li>Malware, or anything meant to harm HunaPuka, its users or Google’s services.</li>
        </ul>
        <p>You also agree not to:</p>
        <ul>
          <li>Try to get into other people’s accounts or data, or get around HunaPuka’s security or limits.</li>
          <li>Overload, scrape, reverse engineer or resell HunaPuka, except as the law allows.</li>
          <li>Use HunaPuka in a way that breaks the law or the terms of Google’s services.</li>
        </ul>
        <p>
          We may remove content or suspend or close accounts that break these rules, including stopping
          an account from sharing its inventory, and report illegal content to the authorities where the
          law requires. If someone shares an inventory with you that you don’t want, block or report it
          from Sharing → Shared with Me, or email us.
        </p>

        <h2>5. Your content</h2>
        <p>
          What you put in HunaPuka stays yours. You give us permission to store, copy and process it
          only as needed to run HunaPuka for you: for example to sync it between your devices, show it
          to people you choose to share with, and suggest names for photos when you ask. Item photos are
          kept in your own Google Drive. You are responsible for what you add and for who you share it
          with.
        </p>

        <h2>6. Suggestions and estimates</h2>
        <p>
          Name suggestions, values and any estimates in HunaPuka are for convenience. They may be wrong,
          and they are not a professional appraisal, insurance advice or a guarantee of coverage. Check
          anything important with your insurer or a qualified professional.
        </p>

        <h2>7. Paid plans</h2>
        <p>
          HunaPuka is free to use. If you choose a paid plan, such as Pro, its price and what it includes
          are shown before you buy, and you can cancel at any time by emailing <Mail />.
        </p>

        <h2>8. Ending your account</h2>
        <p>
          You can stop using HunaPuka and delete your account at any time in Settings
          (<a href="/delete-account">how to delete your account</a>). We may suspend or close an account
          that breaks these terms, or stop offering HunaPuka; if we stop offering it, we’ll give you
          reasonable notice so you can export your data first.
        </p>

        <h2>9. Disclaimer</h2>
        <p>
          HunaPuka is provided “as is” and “as available”, without warranties of any kind, express or
          implied, including warranties of merchantability, fitness for a particular purpose and
          non-infringement. We don’t promise that HunaPuka will always be available, error-free or
          secure, or that data in it will never be lost. Keep your own copy of anything important;
          Settings → Export Spreadsheet downloads your inventory.
        </p>

        <h2>10. Limitation of liability</h2>
        <p>
          To the fullest extent the law allows, {COMPANY} is not liable for any indirect, incidental,
          special, consequential or punitive damages, or for lost data, profits or goodwill, arising
          from your use of HunaPuka. Our total liability for any claim about HunaPuka is limited to the
          greater of the amount you paid us for HunaPuka in the 12 months before the claim, or US$50.
          Some places don’t allow these limits, so they may not all apply to you.
        </p>

        <h2>11. Changes to these terms</h2>
        <p>
          We may update these terms. We’ll change the date above, and tell you in the app before a change
          that matters takes effect. If you keep using HunaPuka after that, the new terms apply.
        </p>

        <h2>12. Governing law</h2>
        <p>
          These terms are governed by the laws of the State of California, USA, without regard to its
          conflict-of-law rules. Disputes will be heard in the state or federal courts in San Francisco,
          California, unless the law where you live gives you the right to bring them there.
        </p>

        <h2>13. Contact</h2>
        <p>Questions about these terms: <Mail />.</p>
      </main>

      <footer className="hl-footer">
        <span>© {new Date().getFullYear()} {COMPANY}</span>
        <a href="/">Home</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/delete-account">Delete Account</a>
      </footer>
    </div>
  );
};

export default TermsPage;
