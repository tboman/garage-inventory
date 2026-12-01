/**
 * Blank labels: QR codes printed before they belong to anything. Each carries
 * a random code; scanning one that is not on anything yet asks which box it is
 * stuck on. Items keep the codes stuck on them in `labelCodes`, so one box can
 * have a label on each side, and deleting the box frees its labels.
 */

// No 0/O, 1/I/L, so a code can be read off a label and typed.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 8;

export function newLabelCode() {
  const bytes = new Uint8Array(LENGTH);
  crypto.getRandomValues(bytes);
  // 256 is not a multiple of 31, so the first letters come up a little more
  // often. That is fine: codes only need to differ, not be secret.
  return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join('');
}

export function newLabelCodes(count) {
  const codes = new Set();
  while (codes.size < count) codes.add(newLabelCode());
  return [...codes];
}

// "K7Q2M9XD" → "K7Q2-M9XD", easier to read off a label.
export const formatLabelCode = (code) => (code.length === LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

// Accepts the code as printed or typed: any case, with or without the dash.
export function normalizeLabelCode(text) {
  const code = String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (code.length !== LENGTH) return null;
  return [...code].every(ch => ALPHABET.includes(ch)) ? code : null;
}

export const labelLink = (code, origin = window.location.origin) => `${origin}/?label=${code}`;

// The code in the address bar when the page was opened from a blank label.
export const readLabelParam = () => normalizeLabelCode(new URLSearchParams(window.location.search).get('label'));

export function clearLabelParam() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('label')) return;
  params.delete('label');
  const qs = params.toString();
  window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
}

export const itemWithLabel = (items, code) => items.find(i => Array.isArray(i.labelCodes) && i.labelCodes.includes(code)) || null;

/**
 * Sheet layouts, in inches, for US Letter. Measurements are Avery's; the same
 * labels sell as 5160/8160 (small) and 5163/8163 (large).
 */
export const LAYOUTS = {
  small: {
    name: 'Small',
    detail: '30 a sheet · Avery 5160',
    cols: 3, rows: 10, width: 2.625, height: 1, top: 0.5, left: 0.1875, colGap: 0.125, rowGap: 0,
  },
  large: {
    name: 'Large',
    detail: '10 a sheet · Avery 5163',
    cols: 2, rows: 5, width: 4, height: 2, top: 0.5, left: 0.15625, colGap: 0.1875, rowGap: 0,
  },
};
