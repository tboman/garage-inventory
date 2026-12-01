/**
 * The details people keep for insurance: how many, what each is worth, when
 * it was bought, its serial number and when its warranty ends. All optional,
 * stored on the item as `quantity` (only when more than one), `value` (each,
 * a plain number), `purchasedOn` and `warrantyUntil` ('YYYY-MM-DD') and
 * `serial`. A missing field and null mean the same: not recorded.
 */

export const CURRENCY = 'USD';

const moneyFormat = new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY });
export const formatMoney = (n) => moneyFormat.format(n);

export const quantityOf = (item) => (Number.isInteger(item.quantity) && item.quantity > 1 ? item.quantity : 1);

export const hasValue = (item) => typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0;

// What this item is worth in all: each × how many.
export const totalValueOf = (item) => (hasValue(item) ? item.value * quantityOf(item) : 0);

// What everything inside a place is worth, at any depth, not counting the place itself.
export function valueInside(id, items) {
  let sum = 0;
  const stack = [id];
  while (stack.length) {
    const parent = stack.pop();
    for (const i of items) {
      if (i.locationId !== parent) continue;
      sum += totalValueOf(i);
      stack.push(i.id);
    }
  }
  return sum;
}

// "$1,200.50", "1200,50", "1 200" → a number; anything else → null. Empty → null.
export function parseMoney(text) {
  let s = String(text == null ? '' : text).trim().replace(/[^\d.,-]/g, '');
  if (!s) return null;
  // A comma followed by exactly two digits at the end is a decimal comma.
  if (/,\d{2}$/.test(s) && !s.includes('.')) s = s.replace(/,(\d{2})$/, '.$1');
  s = s.replace(/,/g, '');
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function parseQuantity(text) {
  const n = Number(String(text == null ? '' : text).trim());
  return Number.isInteger(n) && n >= 1 && n <= 99999 ? n : null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const cleanDate = (s) => (typeof s === 'string' && DATE_RE.test(s) ? s : null);

// Dates are calendar days, so they are read and shown without a time zone shift.
const dayOf = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const formatDay = (s) => dayOf(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

// null without a warranty date; otherwise whole days left (negative once it has ended).
export function warrantyDaysLeft(item, today = new Date()) {
  const until = cleanDate(item.warrantyUntil);
  if (!until) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((dayOf(until) - start) / 86400000);
}

export function warrantyText(item, today = new Date()) {
  const days = warrantyDaysLeft(item, today);
  if (days === null) return null;
  const date = formatDay(item.warrantyUntil);
  if (days < 0) return `Ended ${date}`;
  if (days === 0) return `Ends today`;
  if (days <= 60) return `Ends ${date} · ${days} day${days > 1 ? 's' : ''} left`;
  return `Until ${date}`;
}

/**
 * "3 scarves", "scarves x3", "scarves ×3" and "scarves (3)" → name and quantity.
 * Numbers that are part of the name ("2x4 lumber", "18V drill", "2024
 * calendar") are left alone.
 */
export function parseQuantityPrefix(text) {
  const s = String(text || '').trim();
  let m = s.match(/^(\d{1,3})\s*[x×]?\s+(\D.*)$/i);
  if (m) return { name: m[2].trim(), quantity: Number(m[1]) };
  // An x only counts on its own ("Scarves x3"), so "Box 12" stays a name.
  m = s.match(/^(.*\S)(?:\s+x\s*(\d{1,3})|\s*×\s*(\d{1,3})|\s*\((\d{1,3})\))$/i);
  if (m && /\D/.test(m[1])) return { name: m[1].trim(), quantity: Number(m[2] || m[3] || m[4]) };
  return { name: s, quantity: 1 };
}

// The fields an edit form changes, ready for Firestore: null clears a field.
export function detailFields({ quantity, value, purchasedOn, serial, warrantyUntil }) {
  const q = parseQuantity(quantity);
  return {
    quantity: q && q > 1 ? q : null,
    value: parseMoney(value),
    purchasedOn: cleanDate(purchasedOn),
    serial: String(serial || '').trim().slice(0, 120) || null,
    warrantyUntil: cleanDate(warrantyUntil),
  };
}

// Only the fields that differ from the item, so saving touches nothing else.
export function changedDetails(item, fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    const current = item[k] === undefined ? null : item[k];
    if (current !== v) out[k] = v;
  }
  return out;
}

/* ---------- Export ---------- */

// Items in outline order (each place followed by what is inside it), with their paths.
export function outlineOf(items) {
  const out = [];
  const byParent = new Map();
  for (const i of items) {
    const k = i.locationId == null ? null : i.locationId;
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k).push(i);
  }
  const walk = (parentId, path) => {
    const kids = (byParent.get(parentId) || []).slice().sort((a, b) => a.order - b.order);
    for (const i of kids) {
      out.push({ item: i, path });
      walk(i.id, [...path, i.name]);
    }
  };
  walk(null, []);
  return out;
}

// Spreadsheet apps run cells that start with these as formulas; a leading
// apostrophe keeps them as text.
const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const CSV_COLUMNS = [
  'Name', 'Place', 'Quantity', 'Value each', 'Total value', 'Purchased', 'Serial number',
  'Warranty until', 'Tags', 'Notes', 'Lent to', 'Out of date', 'Photos', 'Inside', 'ID', 'Link',
];

export function itemsToCsv(items, origin) {
  const counts = new Map();
  for (const i of items) if (i.locationId != null) counts.set(i.locationId, (counts.get(i.locationId) || 0) + 1);
  const rows = [CSV_COLUMNS];
  for (const { item, path } of outlineOf(items)) {
    rows.push([
      item.name,
      path.join(' > '),
      quantityOf(item),
      hasValue(item) ? item.value.toFixed(2) : '',
      hasValue(item) ? totalValueOf(item).toFixed(2) : '',
      cleanDate(item.purchasedOn) || '',
      item.serial || '',
      cleanDate(item.warrantyUntil) || '',
      (item.tags || []).join(', '),
      item.description || '',
      item.lentTo || '',
      item.outOfDate ? 'yes' : '',
      (item.photos || []).length || '',
      counts.get(item.id) || '',
      item.id,
      `${origin}/?id=${encodeURIComponent(item.id)}`,
    ]);
  }
  // Excel reads a byte-order mark as "this is UTF-8".
  return `﻿${rows.map(r => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export function downloadCsv(items) {
  const blob = new Blob([itemsToCsv(items, window.location.origin)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `hunapuka-inventory-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
