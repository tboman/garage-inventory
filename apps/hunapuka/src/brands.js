/**
 * One app, several looks. Every brand uses the same sign-in, items and
 * backend; only the name, icons, accent colour and wording change, picked by
 * the address the app is opened on.
 *
 * The `uhaul` and `extraspace` entries are partner brands. Their colours are
 * approved, but are approximations read off each logo until the exact values
 * from the partners' brand guidelines arrive; names and icons are still
 * neutral stand-ins. `publicstorage` is a slot whose name, icon and colour
 * are all stand-ins. Use a company's name, logo and colours only with its
 * written permission.
 *
 * To add a brand: add an entry with its hosts, put its icon and manifest in
 * public/brands/<id>/, connect the domain to the `hunapuka` Hosting site, add
 * it to Firebase Auth's authorized domains, and add
 * https://<host>/__/auth/handler and https://<host>/auth/google to the Google
 * sign-in client's redirect URIs.
 */

export const BRANDS = {
  hunapuka: {
    id: 'hunapuka',
    name: 'HunaPuka',
    tagline: 'Everything you own, and exactly where it is.',
    description: 'HunaPuka — a private inventory of what you own and where it is.',
    hosts: ['hunapuka.com', 'www.hunapuka.com'],
    icon: '/favicon.svg',
    touchIcon: '/apple-touch-icon.png',
    manifest: '/manifest.json',
    tint: null, // the system blue the stylesheet already uses
    points: [
      ['fas fa-box-open', 'Boxes inside shelves inside rooms, as deep as you like'],
      ['fas fa-camera', 'Photos stay in your own Google Drive'],
      ['fas fa-user-group', 'Share a read-only view with family'],
    ],
  },
  uhaul: {
    id: 'uhaul',
    name: 'Moving Organizer',
    tagline: 'Know what’s in every box before the truck is unloaded.',
    description: 'Moving Organizer — label your boxes and find anything after the move.',
    hosts: ['uhaul.hunapuka.com'],
    icon: '/brands/uhaul/icon.svg',
    touchIcon: '/brands/uhaul/icon.svg',
    manifest: '/brands/uhaul/manifest.json',
    tint: { light: '#d44511', dark: '#ff5314' }, // orange #FF5314, darkened in light mode so text stays readable
    points: [
      ['fas fa-qrcode', 'Print labels, stick one on each box, scan to say what’s inside'],
      ['fas fa-list-check', 'List a box’s contents in one go, even by voice'],
      ['fas fa-magnifying-glass', 'Find the box with the kettle in seconds'],
    ],
  },
  extraspace: {
    id: 'extraspace',
    name: 'Storage Organizer',
    tagline: 'Everything in your storage unit, and exactly where it is.',
    description: 'Storage Organizer — an inventory of your storage unit, box by box.',
    hosts: ['extraspace.hunapuka.com'],
    icon: '/brands/extraspace/icon.svg',
    touchIcon: '/brands/extraspace/icon.svg',
    manifest: '/brands/extraspace/manifest.json',
    tint: { light: '#1e754b', dark: '#2fae72' }, // green #1E754B, lightened in dark mode so text stays readable
    points: [
      ['fas fa-warehouse', 'Map your unit: shelves, stacks and the boxes on them'],
      ['fas fa-camera', 'Photos stay in your own Google Drive'],
      ['fas fa-file-shield', 'Values and an insurance list for what you store'],
    ],
  },
  publicstorage: {
    id: 'publicstorage',
    name: 'Unit Organizer',
    tagline: 'Know what’s in your unit without opening the door.',
    description: 'Unit Organizer — a list of everything in your storage unit, with photos.',
    hosts: ['publicstorage.hunapuka.com'],
    icon: '/brands/publicstorage/icon.svg',
    touchIcon: '/brands/publicstorage/icon.svg',
    manifest: '/brands/publicstorage/manifest.json',
    tint: { light: '#6d28d9', dark: '#a78bfa' }, // stand-in
    points: [
      ['fas fa-lock', 'A private list of what’s behind the lock'],
      ['fas fa-qrcode', 'Label each box, scan it to see what’s inside'],
      ['fas fa-magnifying-glass', 'Find anything before the drive over'],
    ],
  },
};

export const DEFAULT_BRAND = 'hunapuka';

// Where `?brand=` may pick a brand, for trying one before its domain is set
// up: this computer, and the Firebase addresses (including preview channels).
const isPreviewHost = (host) => host === 'localhost' || host === '127.0.0.1' ||
  /^hunapuka-34ce6(--[a-z0-9-]+)?\.(web\.app|firebaseapp\.com)$/.test(host);

export function resolveBrand(hostname, search = '') {
  const host = String(hostname || '').toLowerCase();
  if (isPreviewHost(host)) {
    const wanted = new URLSearchParams(search).get('brand');
    if (wanted && BRANDS[wanted]) return BRANDS[wanted];
  }
  return Object.values(BRANDS).find(b => b.hosts.includes(host)) || BRANDS[DEFAULT_BRAND];
}

// Custom domains on Firebase Hosting serve /__/auth/, so each can be its own
// sign-in domain. Signing in on the domain the page is on keeps phones'
// redirect sign-in working (see googleToken.js).
export const isBrandHost = (hostname) =>
  Object.values(BRANDS).some(b => b.hosts.includes(String(hostname || '').toLowerCase()));

export const BRAND = typeof window === 'undefined'
  ? BRANDS[DEFAULT_BRAND]
  : resolveBrand(window.location.hostname, window.location.search);

const setLink = (rel, href, extra = {}) => {
  let link = document.querySelector(`link[rel="${rel}"]${extra.type ? `[type="${extra.type}"]` : ''}`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    if (extra.type) link.type = extra.type;
    document.head.appendChild(link);
  }
  link.href = href;
};

/** Puts the brand on the page: title, icons, install details and accent colour. */
export function applyBrand(brand = BRAND) {
  if (typeof document === 'undefined' || brand.id === DEFAULT_BRAND) return;
  const root = document.documentElement;
  root.setAttribute('data-brand', brand.id);
  if (brand.tint) {
    root.style.setProperty('--hp-brand-light', brand.tint.light);
    root.style.setProperty('--hp-brand-dark', brand.tint.dark);
  }
  document.title = brand.name;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', brand.description);
  const appTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appTitle) appTitle.setAttribute('content', brand.name);
  // The .ico would win over the SVG in some browsers, so it goes.
  document.querySelectorAll('link[rel="icon"]:not([type="image/svg+xml"])').forEach(l => l.remove());
  setLink('icon', brand.icon, { type: 'image/svg+xml' });
  setLink('apple-touch-icon', brand.touchIcon);
  setLink('manifest', brand.manifest);
}
