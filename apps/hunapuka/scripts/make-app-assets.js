/**
 * Draws the Android app's icon and splash sources (assets/, read by
 * `npx capacitor-assets generate --android`) and the Google Play graphics
 * (store/), all from the same box logo as public/favicon.svg.
 *
 *   node scripts/make-app-assets.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.join(__dirname, '..');
const out = (...p) => path.join(root, ...p);
fs.mkdirSync(out('assets'), { recursive: true });
fs.mkdirSync(out('store'), { recursive: true });

const GRADIENT = `
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2f86ff"/>
    <stop offset="1" stop-color="#0a4ecf"/>
  </linearGradient>`;

// The box, drawn on a 512 grid centred on (256, 256), as in favicon.svg.
const BOX = `
  <rect x="104" y="192" width="304" height="204" rx="28" fill="#dce9ff"/>
  <rect x="80" y="116" width="352" height="88" rx="26" fill="#ffffff"/>
  <circle cx="256" cy="300" r="58" fill="#0b2a6b"/>
  <circle cx="256" cy="300" r="24" fill="#ffc107"/>`;

// The box at `scale` of a size×size canvas, centred, over an optional background.
const iconSvg = ({ size, scale, background = true }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>${GRADIENT}</defs>
  ${background ? '<rect width="512" height="512" fill="url(#bg)"/>' : ''}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${BOX}</g>
</svg>`;

const png = (svg, file) => sharp(Buffer.from(svg)).png().toFile(out(file));

const SPLASH = 2732;
const splashSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${SPLASH}" height="${SPLASH}" viewBox="0 0 ${SPLASH} ${SPLASH}">
  <defs>${GRADIENT}</defs>
  <rect width="${SPLASH}" height="${SPLASH}" fill="url(#bg)"/>
  <g transform="translate(${SPLASH / 2} ${SPLASH / 2}) scale(1.4) translate(-256 -256)">${BOX}</g>
</svg>`;

// Play's feature graphic: 1024×500, no transparency.
const featureSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2f86ff"/>
      <stop offset="1" stop-color="#0a4ecf"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="500" fill="url(#bg)"/>
  <g transform="translate(220 250) scale(0.62) translate(-256 -256)">${BOX}</g>
  <text x="420" y="225" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="78" font-weight="700" fill="#ffffff">HunaPuka</text>
  <text x="422" y="290" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="30" fill="#dce9ff">Everything you own,</text>
  <text x="422" y="332" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="30" fill="#dce9ff">and exactly where it is.</text>
</svg>`;

(async () => {
  // Older launchers show this whole square; adaptive ones combine the next two.
  await png(iconSvg({ size: 1024, scale: 0.85 }), 'assets/icon-only.png');
  // Adaptive icons crop to the middle 66 of 108 units, so the box stays inside that.
  await png(iconSvg({ size: 1024, scale: 0.62, background: false }), 'assets/icon-foreground.png');
  await png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512"><defs>${GRADIENT}</defs><rect width="512" height="512" fill="url(#bg)"/></svg>`, 'assets/icon-background.png');
  await png(splashSvg, 'assets/splash.png');
  await png(splashSvg, 'assets/splash-dark.png');
  // Play rounds the corners itself, so its icon is a full square.
  await png(iconSvg({ size: 512, scale: 0.85 }), 'store/play-icon-512.png');
  await sharp(Buffer.from(featureSvg)).flatten({ background: '#0a4ecf' }).png().toFile(out('store/feature-graphic-1024x500.png'));
  console.log('assets/ and store/ written');
})();
