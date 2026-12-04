import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { BRAND } from '../brands';
import { PRO_PRICE, PRO_CONTACT_EMAIL } from '../proApi';
import { COMPANY } from './PrivacyPage';
import { THEME_OPTIONS } from '../useTheme';
import { Segmented } from './ui';
import './LandingPage.css';

/**
 * What hunapuka.com shows people who are not signed in: what the app does,
 * how signing up works (free, Google, photos in your own Drive), and the Pro
 * plan at PRO_PRICE. Partner brands keep the short sign-in card instead
 * (LoginScreen). Every sign-up button is the same Google sign-in.
 */

const SIGN_UP_FACTS = [
  ['fas fa-gift', 'Free to use', 'No card, no trial clock.'],
  ['fas fa-right-to-bracket', 'Sign in with Google', 'No new password to remember.'],
  ['fas fa-lock', 'Photos stay in your Drive', 'Saved in your own Google Drive, not on HunaPuka’s servers.'],
  ['fas fa-mobile-screen', 'Phone and computer', 'Add it to your home screen like an app.'],
];

const FEATURES = [
  ['fas fa-box-open', 'blue', 'Places inside places',
    'Rooms, shelves, boxes, bags, as deep as you like. Drag things where they really are.'],
  ['fas fa-camera', 'orange', 'Snap now, sort later',
    'Photograph a shelf full of things in seconds. HunaPuka can suggest names from the photo.'],
  ['fas fa-microphone', 'green', 'Lists by voice',
    'Say what’s in the box, one thing after another, and each becomes its own item.'],
  ['fas fa-qrcode', 'indigo', 'QR labels',
    'Print labels, stick one on each box, and scan it to see what’s inside without opening it.'],
  ['fas fa-file-shield', 'teal', 'Insurance list',
    'Record values, serial numbers and warranties, then print a list with photos and a total.'],
  ['fas fa-user-group', 'pink', 'Share with family',
    'Give the people you live with a read-only view, so nobody has to ask where the drill went.'],
];

// What each Google service is used for. Google's app verification reads the
// home page for this, so keep it in step with the privacy policy.
const GOOGLE_USES = [
  ['fas fa-right-to-bracket', 'Google Sign-In',
    'To create your account and sign you in. HunaPuka receives your name, email address and profile picture.'],
  ['fas fa-folder-open', 'Google Drive',
    'To save your item photos in a HunaPuka folder in your own Drive. HunaPuka can see only the files it creates or you open with it, never the rest of your Drive.'],
  ['fas fa-tag', 'Google Cloud Vision',
    'When you use Suggest Names, to look at a photo of something you own and suggest a name, notes and tags for it. It only describes the photo; nothing is changed or created.'],
];

const STEPS = [
  ['Sign in with Google', 'One tap, and your empty inventory is ready.'],
  ['Add a place', 'The garage, the hall closet, a storage unit.'],
  ['Put things inside', 'Type a list, say it out loud, or snap photos.'],
];

const PRO_FEATURES = [
  ['fas fa-cloud', 'Photos stored on HunaPuka',
    'Share your whole inventory, photos included. The people you share with see every picture, with no access to your Drive.'],
  ['fas fa-comments', 'Chat with your inventory',
    'Ask “Where are the camping stove and the gas?” or “What’s in the blue bin?” and get an answer in plain words.'],
  ['fas fa-shield-halved', 'Insurance estimates',
    'AI estimates what your things are worth and what insuring them could cost, ready for your agent.'],
  ['fas fa-bullhorn', 'Classified ads in one click',
    'Pick an item and get a title, description, suggested price and photos, ready to post.'],
];

const COMPARE = [
  ['Unlimited places and items', true, true],
  ['QR labels, voice lists, photo name suggestions', true, true],
  ['Insurance list and spreadsheet export', true, true],
  ['Read-only sharing with family', true, true],
  ['Photos', 'In your Google Drive', 'Stored on HunaPuka'],
  ['Shared views include photos', false, true],
  ['Chat with your inventory', false, true],
  ['AI insurance estimates', false, true],
  ['One-click classified ads', false, true],
];

const SignUpButton = ({ label = 'Continue with Google', large = true }) => {
  const { signInWithGoogle, signInError } = useAuth();
  return (
    <div className="hl-signup">
      <button
        type="button"
        className={`hp-btn is-filled${large ? ' is-large' : ''}`}
        onClick={signInWithGoogle}
      >
        <i className="fab fa-google" aria-hidden="true"></i> {label}
      </button>
      {signInError && <p className="hl-error" role="alert">{signInError}</p>}
    </div>
  );
};

const Check = ({ value }) => {
  if (value === true) return <i className="fas fa-check hl-yes" aria-label="Included"></i>;
  if (value === false) return <i className="fas fa-minus hl-no" aria-label="Not included"></i>;
  return <span>{value}</span>;
};

// A still picture of the inventory, drawn with the app's own row style.
const TreeMock = () => (
  <div className="hl-device" aria-hidden="true">
    <div className="hl-device-bar">
      <span className="hl-device-title">Inventory</span>
      <i className="fas fa-plus"></i>
    </div>
    <div className="hl-device-search"><i className="fas fa-magnifying-glass"></i> Search 214 items</div>
    <ul className="hl-tree">
      <li className="is-open"><i className="fas fa-chevron-down hl-chev"></i><span className="hl-tile is-blue"><i className="fas fa-warehouse"></i></span>Garage<em>12</em></li>
      <li className="is-open d1"><i className="fas fa-chevron-down hl-chev"></i><span className="hl-tile is-green"><i className="fas fa-box-open"></i></span>Camping shelf<em>5</em></li>
      <li className="d2"><i className="fas fa-chevron-right hl-chev"></i><span className="hl-tile is-orange"><i className="fas fa-box-open"></i></span>Tent bag<em>3</em></li>
      <li className="d2"><span className="hl-chev"></span><span className="hl-tile is-orange"><i className="fas fa-cube"></i></span>Camping stove</li>
      <li className="d2"><span className="hl-chev"></span><span className="hl-tile is-orange"><i className="fas fa-cube"></i></span>Headlamps<small>×2</small></li>
      <li className="d1"><i className="fas fa-chevron-right hl-chev"></i><span className="hl-tile is-green"><i className="fas fa-box-open"></i></span>Winter bin<em>8</em></li>
      <li><i className="fas fa-chevron-right hl-chev"></i><span className="hl-tile is-blue"><i className="fas fa-door-closed"></i></span>Hall closet<em>21</em></li>
      <li><i className="fas fa-chevron-right hl-chev"></i><span className="hl-tile is-blue"><i className="fas fa-couch"></i></span>Living room<em>34</em></li>
    </ul>
  </div>
);

const ChatMock = () => (
  <div className="hl-chat" aria-hidden="true">
    <p className="hl-bubble is-me">Where’s the camping stove?</p>
    <p className="hl-bubble">In the <b>Camping shelf</b> in the <b>Garage</b>, next to the tent bag. The gas canisters are in the same box.</p>
    <p className="hl-bubble is-me">What would it cost to insure the garage?</p>
    <p className="hl-bubble">Your 12 garage items come to about <b>$3,400</b>. I can turn that into a list for your insurer.</p>
  </div>
);

const LandingPage = ({ themePreference, onThemeChange }) => (
  <div className="hl">
    <header className="hl-nav">
      <a className="hl-brand" href="/">
        <img src={BRAND.icon} alt="" width="32" height="32" />
        <span>{BRAND.name}</span>
      </a>
      <nav className="hl-links" aria-label="Page sections">
        <a href="#features">Features</a>
        <a href="#pro">Pro</a>
        <a href="#plans">Plans</a>
      </nav>
      {onThemeChange && (
        <div className="hl-theme">
          <Segmented
            label="Appearance"
            value={themePreference}
            onChange={onThemeChange}
            options={THEME_OPTIONS}
            labels="icons"
          />
        </div>
      )}
      <SignUpButton label="Sign In" large={false} />
    </header>

    <main>
      <section className="hl-hero">
        <div className="hl-hero-text">
          <h1>{BRAND.tagline}</h1>
          <p className="hl-lede">
            {BRAND.name} is a private inventory of everything you own: what it is, which box it’s in,
            and where that box lives. Find anything in seconds, and know what you have when it matters.
          </p>

          <div className="hl-card hl-start" aria-labelledby="hl-start-title">
            <h2 id="hl-start-title">Start your inventory free</h2>
            <SignUpButton />
            <ul className="hl-facts">
              {SIGN_UP_FACTS.map(([icon, title, text]) => (
                <li key={title}>
                  <i className={icon} aria-hidden="true"></i>
                  <span><b>{title}</b> {text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <TreeMock />
      </section>

      <section className="hl-section" id="features" aria-labelledby="hl-features-title">
        <p className="hl-eyebrow">Free for everyone</p>
        <h2 id="hl-features-title">Everything you need to know what you have</h2>
        <div className="hl-grid">
          {FEATURES.map(([icon, tint, title, text]) => (
            <article key={title} className="hl-card hl-feature">
              <span className={`hl-tile is-${tint} is-lg`}><i className={icon} aria-hidden="true"></i></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="hl-section" aria-labelledby="hl-steps-title">
        <h2 id="hl-steps-title">Up and running in a minute</h2>
        <ol className="hl-steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="hl-step-n">{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="hl-section" id="google" aria-labelledby="hl-google-title">
        <p className="hl-eyebrow">What HunaPuka does with Google</p>
        <h2 id="hl-google-title">How HunaPuka uses Google services</h2>
        <p className="hl-lede hl-section-lede">
          HunaPuka is a home inventory app. It helps you record the things you own, where they are
          kept, and what they are worth. It uses Google services for that and nothing else.
        </p>
        <div className="hl-grid">
          {GOOGLE_USES.map(([icon, title, text]) => (
            <article key={title} className="hl-card hl-feature">
              <span className="hl-tile is-blue"><i className={icon} aria-hidden="true"></i></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="hl-card hl-commit">
          <h3>What HunaPuka never does</h3>
          <ul>
            <li>HunaPuka does not use AI to generate or alter images, and does not create images of people.</li>
            <li>
              HunaPuka never uses Google APIs, Google user data or AI to create sexual or intimate imagery
              of anyone, including AI-generated non-consensual intimate imagery (NCII).
            </li>
            <li>HunaPuka does not sell your data, show ads, or share your data for advertising.</li>
          </ul>
          <p>
            HunaPuka’s use of information received from Google APIs adheres to the Google API Services
            User Data Policy, including the Limited Use requirements. See
            the <a href="/privacy">Privacy Policy</a> and the <a href="/terms">Terms of Service</a>.
          </p>
        </div>
      </section>

      <section className="hl-section hl-pro" id="pro" aria-labelledby="hl-pro-title">
        <div className="hl-pro-head">
          <p className="hl-eyebrow"><span className="hl-badge">Pro</span> {PRO_PRICE} a month</p>
          <h2 id="hl-pro-title">Pro: share everything, and let AI do the busywork</h2>
          <p className="hl-lede">
            A subscription for people who want their whole household on the same page, and an
            assistant that knows every shelf.
          </p>
        </div>
        <div className="hl-pro-body">
          <div className="hl-pro-list">
            {PRO_FEATURES.map(([icon, title, text]) => (
              <article key={title} className="hl-pro-item">
                <span className="hl-tile is-pro"><i className={icon} aria-hidden="true"></i></span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
          <ChatMock />
        </div>
        <div className="hl-pro-buy">
          <p className="hl-price"><b>{PRO_PRICE}</b> / month</p>
          <ol className="hl-pro-how">
            <li><span className="hl-step-n">1</span>Create a free account with Google.</li>
            <li><span className="hl-step-n">2</span>Upgrade to Pro from Settings in the app.</li>
          </ol>
          <SignUpButton label="Sign Up Free" large={false} />
          <p className="hl-note">Everything in Free, plus the above. Your inventory carries over when you upgrade.</p>
        </div>
      </section>

      <section className="hl-section" id="plans" aria-labelledby="hl-plans-title">
        <h2 id="hl-plans-title">Free and Pro</h2>
        <div className="hl-card hl-table-wrap">
          <table className="hl-table">
            <thead>
              <tr>
                <th scope="col"><span className="hl-sr">Feature</span></th>
                <th scope="col">Free <span className="hl-plan-price">$0</span></th>
                <th scope="col">Pro <span className="hl-plan-price is-pro">{PRO_PRICE}/mo</span></th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([label, free, pro]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td><Check value={free} /></td>
                  <td><Check value={pro} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hl-section hl-final" aria-labelledby="hl-final-title">
        <h2 id="hl-final-title">Know where everything is.</h2>
        <p className="hl-lede">Free, private, and ready on your phone in a minute.</p>
        <SignUpButton />
      </section>
    </main>

    <footer className="hl-footer">
      <span>© {new Date().getFullYear()} {COMPANY}</span>
      <span>Your items are private to your account. Shared views are read-only.</span>
      <a href="#google">How we use Google</a>
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
      <a href={`mailto:${PRO_CONTACT_EMAIL}`}>{PRO_CONTACT_EMAIL}</a>
    </footer>
  </div>
);

export default LandingPage;
