import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import AgentAuthorizePage from './components/AgentAuthorizePage';
import AgentDevicePage from './components/AgentDevicePage';
import PrivacyPage from './components/PrivacyPage';
import DeleteAccountPage from './components/DeleteAccountPage';
import TermsPage from './components/TermsPage';
import { AuthProvider } from './contexts/AuthContext';
import { applyBrand } from './brands';
import { captureGoogleReturn } from './googleRedirect';

// Back from Google's sign-in page on a phone: take the tokens off the address
// and put back the page sign-in started from, before anything reads it.
captureGoogleReturn();

// The address picks the brand; it goes on the page before the first render.
applyBrand();

// A personal AI agent sends people to one of these to approve access to their
// inventory: /oauth/authorize by redirect, or /device with a code to type.
// They are pages of their own, not views of the app, so they skip the app shell,
// as do the privacy policy, terms and account deletion pages, which anyone can read
// without signing in.
const standalonePages = {
  '/oauth/authorize': AgentAuthorizePage,
  '/device': AgentDevicePage,
  '/privacy': PrivacyPage,
  '/delete-account': DeleteAccountPage,
  '/terms': TermsPage,
};
const Page = standalonePages[window.location.pathname.replace(/\/+$/, '') || '/'] || App;

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <AuthProvider>
      <Page />
    </AuthProvider>
  </React.StrictMode>
);