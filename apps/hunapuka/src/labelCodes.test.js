import { webcrypto } from 'crypto';
import { newLabelCode, newLabelCodes, formatLabelCode, normalizeLabelCode, itemWithLabel, LAYOUTS } from './labelCodes';

// jsdom has no Web Crypto; browsers do.
beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.getRandomValues) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});

test('codes are 8 readable characters and survive formatting and retyping', () => {
  const code = newLabelCode();
  expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
  expect(normalizeLabelCode(formatLabelCode(code))).toBe(code);
  expect(normalizeLabelCode(formatLabelCode(code).toLowerCase())).toBe(code);
});

test('a batch of codes has no repeats', () => {
  const codes = newLabelCodes(300);
  expect(new Set(codes).size).toBe(300);
});

test('anything that is not a code is refused', () => {
  expect(normalizeLabelCode('')).toBeNull();
  expect(normalizeLabelCode(null)).toBeNull();
  expect(normalizeLabelCode('K7Q2-M9X')).toBeNull();
  expect(normalizeLabelCode('K7Q2-M9X0')).toBeNull(); // 0 is not used
  expect(normalizeLabelCode('k7q2 m9xd')).toBe('K7Q2M9XD');
});

test('finds the item a label is stuck on', () => {
  const items = [{ id: 'a' }, { id: 'b', labelCodes: ['K7Q2M9XD', 'ABCDEFGH'] }];
  expect(itemWithLabel(items, 'ABCDEFGH').id).toBe('b');
  expect(itemWithLabel(items, 'ZZZZZZZZ')).toBeNull();
});

test('sheet layouts fit on US Letter', () => {
  for (const l of Object.values(LAYOUTS)) {
    expect(l.left * 2 + l.cols * l.width + (l.cols - 1) * l.colGap).toBeCloseTo(8.5, 2);
    expect(l.top + l.rows * l.height + (l.rows - 1) * l.rowGap).toBeLessThanOrEqual(11);
  }
});
