/**
 * Runs after `react-scripts build` (see the build script in package.json).
 *
 * The site is a single-page app, so every address is served the empty app shell
 * and only fills in once JavaScript runs. Google's app verification, Google Play
 * and search engines read pages without running it, and saw nothing. This renders
 * the public pages to HTML:
 *
 *   build/index.html           the hunapuka.com home page (served for /)
 *   build/privacy.html         /privacy
 *   build/terms.html           /terms
 *   build/delete-account.html  /delete-account
 *   build/app.html             the untouched shell, for every other address
 *
 * firebase.json routes the addresses. The app's script still loads on each and
 * takes over. The home page HTML sits in a .hp-static wrapper that the script in
 * public/index.html hides from signed-in people, partner brands and the Android
 * app, so only signed-out visitors to hunapuka.com see it before the app draws.
 *
 *   node scripts/prerender-pages.js
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');

// babel-preset-react-app in its test setup turns the app's modules into CommonJS
// for this Node version. Its JSX then needs React's development build, which is
// fine here: only the HTML it renders is kept.
process.env.BABEL_ENV = 'test';
process.env.NODE_ENV = 'test';
const babel = require('@babel/core');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const build = path.join(root, 'build');

const loadJs = require.extensions['.js'];
require.extensions['.js'] = (module, filename) => {
  if (!filename.startsWith(src)) return loadJs(module, filename);
  const { code } = babel.transformFileSync(filename, {
    babelrc: false,
    configFile: false,
    presets: [[require.resolve('babel-preset-react-app'), { runtime: 'automatic' }]],
  });
  module._compile(code, filename);
};
// Styles and images are already in the build; the pages only need their names.
for (const ext of ['.css', '.svg', '.png']) require.extensions[ext] = module => { module.exports = {}; };

// Modules that need a browser get stand-ins.
const stub = (file, exports) => {
  const filename = path.join(src, file);
  const module = new Module(filename);
  module.filename = filename;
  module.loaded = true;
  module.exports = { __esModule: true, ...exports };
  require.cache[filename] = module;
};
// useTheme reads localStorage. The page's own head script sets the theme before
// anything paints, so the HTML doesn't need it.
const { THEME_OPTIONS } = require(path.join(src, 'useTheme.js'));
stub('useTheme.js', { default: () => {}, THEME_OPTIONS });
// The home page's sign-up buttons only need something to call.
stub('contexts/AuthContext.js', {
  useAuth: () => ({ signInWithGoogle: () => {}, signInError: null }),
  AuthProvider: ({ children }) => children,
});
// The account deletion request form calls a function only when sent.
stub('accountApi.js', { requestAccountDeletion: async () => ({ verified: false }) });

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const PAGES = [
  {
    file: 'terms.html',
    component: 'components/TermsPage',
    title: 'Terms of Service · HunaPuka',
    description: 'The terms for using HunaPuka, including acceptable use and how HunaPuka uses Google services.',
  },
  {
    file: 'privacy.html',
    component: 'components/PrivacyPage',
    title: 'Privacy Policy · HunaPuka',
    description: 'How HunaPuka collects, uses, stores, shares, protects and deletes your data, including data from Google.',
  },
  {
    file: 'delete-account.html',
    component: 'components/DeleteAccountPage',
    title: 'Delete Your Account · HunaPuka',
    description: 'How to delete your HunaPuka account and what is deleted.',
  },
];

const escape = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// app.html is the shell from a previous run, if this runs twice on one build.
const shellFile = fs.existsSync(path.join(build, 'app.html')) ? 'app.html' : 'index.html';
const shell = fs.readFileSync(path.join(build, shellFile), 'utf8');
fs.writeFileSync(path.join(build, 'app.html'), shell);

const replaceOnce = (html, pattern, replacement, what) => {
  if (!pattern.test(html)) throw new Error(`prerender: ${what} not found in build/index.html`);
  return html.replace(pattern, () => replacement);
};

const HOME = {
  file: 'index.html',
  component: 'components/LandingPage',
  props: { themePreference: 'system', onThemeChange: () => {} },
  wrap: body => `<div class="hp-static">${body}</div>`,
  title: 'HunaPuka: home inventory app',
  description: 'HunaPuka is a home inventory app: record what you own, where it is kept and what it is worth. Photos stay in your own Google Drive.',
};

for (const page of [...PAGES, HOME]) {
  const Page = require(path.join(src, page.component)).default;
  const markup = renderToStaticMarkup(React.createElement(Page, page.props));
  const body = page.wrap ? page.wrap(markup) : markup;
  let html = shell;
  html = replaceOnce(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`, 'the root element');
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${escape(page.title)}</title>`, 'the title');
  html = replaceOnce(html, /<meta name="description" content="[^"]*"/, `<meta name="description" content="${escape(page.description)}"`, 'the description');
  // The page now speaks for itself; the home page summary for no-JavaScript
  // readers would only be in the way.
  html = replaceOnce(html, /<noscript>[\s\S]*?<\/noscript>/, '', 'the noscript summary');
  fs.writeFileSync(path.join(build, page.file), html);
  console.log(`prerendered build/${page.file} (${Math.round(body.length / 1024)} KB of page)`);
}
