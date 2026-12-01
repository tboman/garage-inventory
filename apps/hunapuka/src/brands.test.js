import { resolveBrand, isBrandHost, applyBrand, BRANDS } from './brands';

test('each domain gets its brand, and anything else gets HunaPuka', () => {
  expect(resolveBrand('hunapuka.com').id).toBe('hunapuka');
  expect(resolveBrand('UHAUL.hunapuka.com').id).toBe('uhaul');
  expect(resolveBrand('extraspace.hunapuka.com').id).toBe('extraspace');
  expect(resolveBrand('publicstorage.hunapuka.com').id).toBe('publicstorage');
  expect(resolveBrand('example.com').id).toBe('hunapuka');
});

test('?brand= tries a brand only on local and preview addresses', () => {
  expect(resolveBrand('localhost', '?brand=uhaul').id).toBe('uhaul');
  expect(resolveBrand('hunapuka-34ce6.web.app', '?brand=extraspace').id).toBe('extraspace');
  expect(resolveBrand('hunapuka-34ce6--brands-ab12cd.web.app', '?brand=uhaul').id).toBe('uhaul');
  expect(resolveBrand('hunapuka.com', '?brand=uhaul').id).toBe('hunapuka');
  expect(resolveBrand('evil-hunapuka-34ce6.web.app', '?brand=uhaul').id).toBe('hunapuka');
  expect(resolveBrand('localhost', '?brand=nope').id).toBe('hunapuka');
});

test('sign-in runs on brand domains, not on preview ones', () => {
  expect(isBrandHost('uhaul.hunapuka.com')).toBe(true);
  expect(isBrandHost('hunapuka.com')).toBe(true);
  expect(isBrandHost('localhost')).toBe(false);
});

test('a brand puts its name, icon, manifest and colour on the page', () => {
  document.head.innerHTML = `
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="manifest" href="/manifest.json">
    <meta name="description" content="x">`;
  applyBrand(BRANDS.uhaul);
  expect(document.title).toBe('Moving Organizer');
  expect(document.documentElement.getAttribute('data-brand')).toBe('uhaul');
  expect(document.documentElement.style.getPropertyValue('--hp-brand-light')).toBe('#d44511');
  expect(document.querySelectorAll('link[rel="icon"]')).toHaveLength(1);
  expect(document.querySelector('link[rel="icon"]').getAttribute('href')).toBe('/brands/uhaul/icon.svg');
  expect(document.querySelector('link[rel="manifest"]').getAttribute('href')).toBe('/brands/uhaul/manifest.json');
  expect(document.querySelector('meta[name="description"]').getAttribute('content')).toMatch(/^Moving Organizer/);
});

test('every brand has what the app reads', () => {
  for (const b of Object.values(BRANDS)) {
    expect(b.name && b.tagline && b.description && b.icon && b.touchIcon && b.manifest).toBeTruthy();
    expect(b.points.length).toBeGreaterThan(0);
    expect(b.hosts.length).toBeGreaterThan(0);
  }
});
