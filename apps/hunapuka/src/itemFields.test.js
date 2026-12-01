import {
  parseMoney, parseQuantity, parseQuantityPrefix, detailFields, changedDetails, totalValueOf,
  valueInside, warrantyDaysLeft, warrantyText, itemsToCsv, outlineOf,
} from './itemFields';

test('money is read the way people type it', () => {
  expect(parseMoney('$1,200.50')).toBe(1200.5);
  expect(parseMoney('1200,50')).toBe(1200.5);
  expect(parseMoney('  89 ')).toBe(89);
  expect(parseMoney('')).toBeNull();
  expect(parseMoney('free')).toBeNull();
  expect(parseMoney('-5')).toBeNull();
});

test('quantities are whole numbers from 1', () => {
  expect(parseQuantity('3')).toBe(3);
  expect(parseQuantity('0')).toBeNull();
  expect(parseQuantity('2.5')).toBeNull();
  expect(parseQuantity('')).toBeNull();
});

test('a count in a list line becomes the quantity, but numbers in names stay', () => {
  expect(parseQuantityPrefix('3 scarves')).toEqual({ name: 'scarves', quantity: 3 });
  expect(parseQuantityPrefix('3x scarves')).toEqual({ name: 'scarves', quantity: 3 });
  expect(parseQuantityPrefix('Scarves x3')).toEqual({ name: 'Scarves', quantity: 3 });
  expect(parseQuantityPrefix('Scarves ×3')).toEqual({ name: 'Scarves', quantity: 3 });
  expect(parseQuantityPrefix('Scarves (3)')).toEqual({ name: 'Scarves', quantity: 3 });
  expect(parseQuantityPrefix('2x4 lumber')).toEqual({ name: '2x4 lumber', quantity: 1 });
  expect(parseQuantityPrefix('18V drill')).toEqual({ name: '18V drill', quantity: 1 });
  expect(parseQuantityPrefix('2024 calendar')).toEqual({ name: '2024 calendar', quantity: 1 });
  expect(parseQuantityPrefix('Box 12')).toEqual({ name: 'Box 12', quantity: 1 });
});

test('an edit form becomes fields, and only changed ones are saved', () => {
  const fields = detailFields({ quantity: '1', value: '$120', purchasedOn: '2024-05-02', serial: ' SN-1 ', warrantyUntil: '' });
  expect(fields).toEqual({ quantity: null, value: 120, purchasedOn: '2024-05-02', serial: 'SN-1', warrantyUntil: null });
  expect(changedDetails({ value: 120, serial: 'SN-1' }, fields)).toEqual({ purchasedOn: '2024-05-02' });
});

test('values add up by quantity and through boxes', () => {
  const items = [
    { id: 'g', name: 'Garage', locationId: null, order: 0 },
    { id: 'b', name: 'Bin', locationId: 'g', order: 0, value: 10 },
    { id: 's', name: 'Scarves', locationId: 'b', order: 0, value: 5, quantity: 3 },
    { id: 'x', name: 'Junk', locationId: 'b', order: 1 },
  ];
  expect(totalValueOf(items[2])).toBe(15);
  expect(valueInside('g', items)).toBe(25);
  expect(valueInside('b', items)).toBe(15);
});

test('warranty days count calendar days', () => {
  const today = new Date(2026, 10, 30);
  expect(warrantyDaysLeft({ warrantyUntil: '2026-12-10' }, today)).toBe(10);
  expect(warrantyDaysLeft({}, today)).toBeNull();
  expect(warrantyText({ warrantyUntil: '2026-11-29' }, today)).toMatch(/^Ended /);
  expect(warrantyText({ warrantyUntil: '2026-11-30' }, today)).toBe('Ends today');
  expect(warrantyText({ warrantyUntil: '2026-12-10' }, today)).toMatch(/10 days left$/);
});

test('the CSV lists every item in outline order with its place, and is safe to open', () => {
  const items = [
    { id: 'b', name: 'Bin', locationId: 'g', order: 0 },
    { id: 'g', name: 'Garage', locationId: null, order: 0 },
    { id: 's', name: '=HYPERLINK("x")', locationId: 'b', order: 0, value: 5, quantity: 3, tags: ['winter', 'wool'], description: 'Line 1\nLine 2' },
  ];
  expect(outlineOf(items).map(o => o.item.id)).toEqual(['g', 'b', 's']);
  const csv = itemsToCsv(items, 'https://hunapuka.com');
  const lines = csv.replace(/^﻿/, '').split('\r\n');
  expect(lines[0].startsWith('Name,Place,Quantity,Value each,Total value')).toBe(true);
  expect(lines[1]).toMatch(/^Garage,,1,/);
  expect(lines[2]).toMatch(/^Bin,Garage,1,/);
  expect(lines[3]).toContain(`"'=HYPERLINK(""x"")",Garage > Bin,3,5.00,15.00`);
  expect(lines[3]).toContain('"winter, wool","Line 1');
  expect(csv).toContain('https://hunapuka.com/?id=s');
});
