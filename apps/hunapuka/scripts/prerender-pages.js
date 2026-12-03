/**
 * Runs after `react-scripts build` (see the build script in package.json).
 *
 * The site is a single-page app, so /privacy and /delete-account are served as
 * the empty app shell and only fill in once JavaScript runs. Google's app
 * verification, Google Play and search engines read them without running it, and
 * saw no policy. This renders those pages to HTML and writes them to
 * build/privacy.html and build/delete-account.html; firebase.json serves them for
 * /privacy and /delete-account. The app's script still loads and takes over as on
 * any other page.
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

// useTheme reads localStorage, which Node lacks. The page's own head script sets
// the theme before anything paints, so the HTML doesn't need it.
const themeFile = path.join(src, 'useTheme.js');
const theme = new Module(themeFile);
theme.filename = themeFile;
theme.loaded = true;
theme.exports = { __esModule: true, default: () => {}, THEME_OPTIONS: [] };
require.cache[themeFile] = theme;

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const PAGES = [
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

const shell = fs.readFileSync(path.join(build, 'index.html'), 'utf8');

const replaceOnce = (html, pattern, replacement, what) => {
  if (!pattern.test(html)) throw new Error(`prerender: ${what} not found in build/index.html`);
  return html.replace(pattern, () => replacement);
};

for (const page of PAGES) {
  const Page = require(path.join(src, page.component)).default;
  const body = renderToStaticMarkup(React.createElement(Page));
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
