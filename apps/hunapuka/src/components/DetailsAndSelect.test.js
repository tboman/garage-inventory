import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import ItemInspector from './ItemInspector';
import ManageView from './ManageView';
import { initialExpandDepth } from './TreeItem';
import { buildReport } from './InsuranceReportSheet';
import { tagUpdates } from './BulkTagSheet';

// Nothing here talks to Firebase or Google, and dragging is not what is tested
// (react-dnd ships as ES modules, which this Jest setup does not compile).
jest.mock('react-dnd', () => ({
  useDrag: () => [{ isDragging: false }, () => {}],
  useDrop: () => [{ isOver: false }, () => {}],
}));
jest.mock('../firebase', () => ({ auth: {}, db: {}, functions: {}, googleProvider: {} }));
jest.mock('../photoSuggest', () => ({ autoNameEnabled: () => false, setAutoNameEnabled: () => {} }));

const items = [
  { id: 'g', name: 'Garage', locationId: null, order: 0 },
  { id: 'b', name: 'Winter bin', locationId: 'g', order: 0, tags: ['winter'] },
  { id: 's', name: 'Scarves', locationId: 'b', order: 0, value: 5, quantity: 3, tags: ['Winter', 'wool'] },
  { id: 'd', name: 'Drill', locationId: 'g', order: 1, value: 120, serial: 'MK-1', purchasedOn: '2024-05-02' },
  { id: 'h', name: 'Hose', locationId: 'g', order: 2 },
];

const noop = () => {};

test('the insurance list groups valued things by place, with totals', () => {
  const all = buildReport(items);
  expect(all.sections.map(s => s.place)).toEqual(['Garage › Winter bin', 'Garage']);
  expect(all.total).toBe(135);
  expect(all.count).toBe(4); // 3 scarves and a drill
  expect(all.unvalued).toBe(3);

  const bin = buildReport(items, { rootId: 'b', onlyValued: false });
  expect(bin.sections.map(s => [s.place, s.rows.map(r => r.name)])).toEqual([
    ['Garage', ['Winter bin']],
    ['Garage › Winter bin', ['Scarves']],
  ]);
});

test('tagging several items adds and removes tags, ignoring case', () => {
  const updates = tagUpdates(items.filter(i => i.id === 'b' || i.id === 's' || i.id === 'h'), ['Storage'], ['winter']);
  expect(updates).toEqual([
    { id: 'b', fields: { tags: ['Storage'] } },
    { id: 's', fields: { tags: ['wool', 'Storage'] } },
    { id: 'h', fields: { tags: ['Storage'] } },
  ]);
  expect(tagUpdates([{ id: 'x', tags: ['a'] }], ['A'], [])).toEqual([]);
});

const inspectorProps = {
  allItems: items, onEditingChange: noop, onSelect: noop, deleteItem: noop, addItem: noop, onArrange: noop,
  onToggleOutOfDate: noop, onLend: noop, onMove: noop, onLabel: noop, onTagSearch: noop, onSnap: noop,
  onSort: noop, onSplitPhoto: noop, onPhotoAdded: noop, onPhotoRemoved: noop, onError: noop,
};

test('details are shown when recorded, and a box shows what its contents are worth', () => {
  const { rerender } = render(<ItemInspector {...inspectorProps} item={items[3]} editing={false} updateItem={noop} />);
  expect(screen.getByText('Serial Number')).toBeTruthy();
  expect(screen.getByText('MK-1')).toBeTruthy();
  expect(screen.getByText('$120.00')).toBeTruthy();

  rerender(<ItemInspector {...inspectorProps} item={items[0]} editing={false} updateItem={noop} />);
  expect(screen.getByText('Value of What’s Inside')).toBeTruthy();
  expect(screen.getByText('$135.00')).toBeTruthy();
});

test('editing saves only the details that changed', () => {
  const updateItem = jest.fn();
  render(<ItemInspector {...inspectorProps} item={items[4]} editing updateItem={updateItem} />);
  fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '$24.50' } });
  fireEvent.change(screen.getByLabelText('Warranty until'), { target: { value: '2027-01-31' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(updateItem).toHaveBeenCalledWith('h', { quantity: 2, value: 24.5, warrantyUntil: '2027-01-31' });
});

const manageProps = {
  banners: null, inspectorPane: false, focusItemId: null, onFocusItem: noop, moveItem: noop, updateItem: noop,
  setOutOfDate: noop, setLentTo: noop, addPhotoItems: noop, splitPhoto: noop, deleteItem: noop, addItem: noop,
  addItems: noop, placeItem: noop, unplaceItem: noop, onPhotoAdded: noop, onPhotoRemoved: noop, onError: noop,
  pendingLabel: null, onLabelDone: noop,
};

const renderManage = (props) => render(
  <ManageView {...manageProps} items={items} {...props} />,
);

const row = (name) => screen.getAllByRole('treeitem').find(r => within(r).queryByText(name));

test('Select mode picks rows and moves them together', async () => {
  const moveMany = jest.fn();
  renderManage({ moveMany, updateMany: noop, deleteMany: noop });
  fireEvent.click(screen.getByRole('button', { name: 'Select' }));
  expect(screen.getAllByText('Select Items').length).toBeGreaterThan(0);
  fireEvent.click(row('Drill'));
  fireEvent.click(row('Hose'));
  expect(screen.getAllByText('2 Selected').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Move' }));
  const sheet = screen.getByRole('dialog', { name: 'Move 2 Items' });
  fireEvent.click(within(sheet).getByRole('button', { name: /Winter bin/ }));
  await waitFor(() => expect(moveMany).toHaveBeenCalledWith(['d', 'h'], 'b'));
});

test('Select mode deletes after saying what goes with it', async () => {
  const deleteMany = jest.fn();
  renderManage({ moveMany: noop, updateMany: noop, deleteMany });
  fireEvent.click(screen.getByRole('button', { name: 'Select' }));
  fireEvent.click(row('Winter bin'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  const sheet = screen.getByRole('dialog', { name: 'Delete 1 Item?' });
  expect(within(sheet).getByText(/also deletes the 1 thing inside/)).toBeTruthy();
  fireEvent.click(within(sheet).getByRole('button', { name: 'Delete 2 Items' }));
  await waitFor(() => expect(deleteMany).toHaveBeenCalledWith(['b']));
});

test('Select mode tags everything picked', async () => {
  const updateMany = jest.fn();
  renderManage({ moveMany: noop, updateMany, deleteMany: noop });
  fireEvent.click(screen.getByRole('button', { name: 'Select' }));
  fireEvent.click(row('Drill'));
  fireEvent.click(row('Hose'));
  fireEvent.click(screen.getByRole('button', { name: 'Tag' }));
  fireEvent.change(screen.getByLabelText('Tags to add, separated by commas'), { target: { value: 'tools' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateMany).toHaveBeenCalledWith([
    { id: 'd', fields: { tags: ['tools'] } },
    { id: 'h', fields: { tags: ['tools'] } },
  ]));
});

test('on a phone, editing an item puts Cancel and Save in the sheet bar', async () => {
  const updateItem = jest.fn();
  renderManage({ updateItem });
  fireEvent.click(row('Hose'));
  const sheet = screen.getByRole('dialog', { name: 'Details' });
  expect(within(sheet).getByRole('button', { name: 'Done' })).toBeTruthy();
  fireEvent.click(within(sheet).getByRole('button', { name: 'Edit' }));

  const editSheet = screen.getByRole('dialog', { name: 'Edit Item' });
  expect(within(editSheet).queryByRole('button', { name: 'Done' })).toBeNull();
  // The bar's Save saves and closes the sheet.
  fireEvent.change(within(editSheet).getByDisplayValue('Hose'), { target: { value: 'Garden hose' } });
  fireEvent.click(within(editSheet).getAllByRole('button', { name: 'Save' })[0]);
  expect(updateItem).toHaveBeenCalledWith('h', { name: 'Garden hose' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  // The form's own Save goes back to the details, and Cancel does too.
  fireEvent.click(row('Hose'));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Details' })).getByRole('button', { name: 'Edit' }));
  fireEvent.change(within(screen.getByRole('dialog', { name: 'Edit Item' })).getByDisplayValue('Hose'), { target: { value: 'Hose reel' } });
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Edit Item' })).getAllByRole('button', { name: 'Save' })[1]);
  expect(updateItem).toHaveBeenLastCalledWith('h', { name: 'Hose reel' });
  expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();

  fireEvent.click(within(screen.getByRole('dialog', { name: 'Details' })).getByRole('button', { name: 'Edit' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Edit Item' })).getAllByRole('button', { name: 'Cancel' })[0]);
  expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
});

test('Add List on a place adds a typed list inside it', async () => {
  const addItems = jest.fn(async (names) => names.map((n, i) => ({ id: `n${i}`, name: n })));
  renderManage({ addItems });
  fireEvent.click(screen.getByRole('button', { name: 'Details for Garage' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Details' })).getByRole('button', { name: 'Add List' }));

  const sheet = screen.getByRole('dialog', { name: 'New Items' });
  expect(within(sheet).getByLabelText('Location').value).toBe('g');
  fireEvent.change(within(sheet).getByLabelText('Items, one per line or separated by commas'), { target: { value: 'Gloves, 2 hats' } });
  fireEvent.click(within(sheet).getByRole('button', { name: 'Add 2' }));
  await waitFor(() => expect(addItems).toHaveBeenCalledWith(expect.any(Array), 'g', { tags: [] }));
  expect(addItems.mock.calls[0][0]).toHaveLength(2);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New Items' })).toBeNull());
  expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
});

test('the tree opens two levels on load, so boxes at the third show but stay shut', () => {
  renderManage({
    items: [
      ...items,
      { id: 'p', name: 'Paper bag', locationId: 's', order: 0 },
      { id: 'r', name: 'Receipts', locationId: 'p', order: 0 },
    ],
  });
  expect(row('Garage').getAttribute('aria-expanded')).toBe('true');
  expect(row('Winter bin').getAttribute('aria-expanded')).toBe('true');
  expect(row('Scarves').getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Paper bag')).toBeNull();
});

test('with more than 30 rows at the third level, only the top level opens', () => {
  const many = Array.from({ length: 31 }, (_, i) => ({ id: `m${i}`, name: `Thing ${i}`, locationId: 'b', order: i }));
  renderManage({ items: [...items, ...many] });
  expect(row('Garage').getAttribute('aria-expanded')).toBe('true');
  expect(row('Winter bin').getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Thing 0')).toBeNull();
});

test('initialExpandDepth counts the rows the second level would show', () => {
  const base = [{ id: 'r', name: 'Room', locationId: null, order: 0 }, { id: 'c', name: 'Closet', locationId: 'r', order: 0 }];
  const inside = (n) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, name: `x${i}`, locationId: 'c', order: i }));
  expect(initialExpandDepth([...base, ...inside(30)])).toBe(2);
  expect(initialExpandDepth([...base, ...inside(31)])).toBe(1);
});
