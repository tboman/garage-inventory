import { matchesQuery, parseItemEntries, parseItemList, parseTags, subtitleOf, titleOf } from './ui';

const drill = { id: 'a1', name: 'Cordless drill', description: 'Makita 18V', tags: ['Tools', 'power'], lentTo: 'Sam' };

test('search finds an item by name, notes, tag, borrower or id', () => {
  expect(matchesQuery(drill, 'drill')).toBe(true);
  expect(matchesQuery(drill, 'makita')).toBe(true);
  expect(matchesQuery(drill, 'tool')).toBe(true);
  expect(matchesQuery(drill, 'sam')).toBe(true);
  expect(matchesQuery(drill, 'a1')).toBe(true);
  expect(matchesQuery(drill, 'hammer')).toBe(false);
  expect(matchesQuery(drill, '   ')).toBe(false);
});

test('a # query matches tags only', () => {
  expect(matchesQuery(drill, '#tools')).toBe(true);
  expect(matchesQuery(drill, '#pow')).toBe(true);
  expect(matchesQuery(drill, '#makita')).toBe(false);
  expect(matchesQuery({ ...drill, tags: [] }, '#')).toBe(false);
});

test('tags are trimmed, de-duplicated regardless of case, and lose leading #', () => {
  expect(parseTags(' Camping, winter ,camping, #Tools,, ')).toEqual(['Camping', 'winter', 'Tools']);
  expect(parseTags('')).toEqual([]);
});

test('row subtitle and title carry notes, tags, borrower and the OOD mark', () => {
  expect(subtitleOf(drill)).toBe('Makita 18V · #Tools #power · Lent to Sam');
  expect(subtitleOf({ name: 'Box' })).toBe('');
  expect(subtitleOf({ name: 'Winter bin photo 2', draft: true })).toBe('Photo item, to sort');
  expect(titleOf({ name: 'Garage', outOfDate: true })).toBe('Garage (OOD)');
});

test('a typed or dictated list becomes one item per line, or per comma on one line', () => {
  expect(parseItemList('winter jackets, gloves, 3 scarves, ski goggles.'))
    .toEqual(['Winter jackets', 'Gloves', '3 scarves', 'Ski goggles']);
  expect(parseItemList('- Gloves, wool\n• Hat\n\n2. Extension cord\n'))
    .toEqual(['Gloves, wool', 'Hat', 'Extension cord']);
  expect(parseItemList('  ,  ')).toEqual([]);
  expect(parseItemList(Array(150).fill('x').join(','))).toHaveLength(100);
});

test('list lines carry their counts as quantities, and rows show them', () => {
  expect(parseItemEntries('3 scarves, ski goggles, gloves x2')).toEqual([
    { name: 'Scarves', quantity: 3 },
    { name: 'Ski goggles', quantity: 1 },
    { name: 'Gloves', quantity: 2 },
  ]);
  expect(subtitleOf({ name: 'Scarves', quantity: 3, tags: ['winter'] })).toBe('×3 · #winter');
});
