import React from 'react';
import { webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import NewItemSheet from './NewItemSheet';
import LinkLabelSheet from './LinkLabelSheet';
import BlankLabelsSheet from './BlankLabelsSheet';

jest.mock('../photoSuggest', () => ({
  autoNameEnabled: () => false,
  setAutoNameEnabled: () => {},
}));

// jsdom lacks Web Crypto and TextEncoder (the QR library uses it); browsers have both.
beforeAll(() => {
  if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
  if (!globalThis.crypto || !globalThis.crypto.getRandomValues) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});

const items = [
  { id: 'garage', name: 'Garage', locationId: null, order: 0 },
  { id: 'bin', name: 'Winter bin', locationId: 'garage', order: 0, labelCodes: ['ABCDEFGH'] },
];

test('a typed list is added as one item per name, with shared tags', async () => {
  const onAddList = jest.fn(() => Promise.resolve([]));
  render(
    <NewItemSheet open onClose={() => {}} items={items} defaultLocationId="bin"
      onAdd={jest.fn()} onAddList={onAddList} onAddPhotos={jest.fn()} />,
  );
  fireEvent.click(screen.getByRole('radio', { name: 'A List' }));
  fireEvent.change(screen.getByLabelText('Items, one per line or separated by commas'), {
    target: { value: 'winter jackets, gloves, 3 scarves' },
  });
  fireEvent.change(screen.getByLabelText('Tags for all of them, separated by commas'), { target: { value: 'winter' } });
  expect(screen.getByText(/Adds 3 items to Winter bin/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Add 3' }));
  await waitFor(() => expect(onAddList).toHaveBeenCalledWith(
    [{ name: 'Winter jackets', quantity: 1 }, { name: 'Gloves', quantity: 1 }, { name: 'Scarves', quantity: 3 }],
    'bin', { tags: ['winter'] },
  ));
});

test('a new label can name a new box and list what is in it', async () => {
  const onCreate = jest.fn(() => Promise.resolve());
  render(<LinkLabelSheet open code="K7Q2M9XD" items={items} onCreate={onCreate} onLink={jest.fn()} onClose={() => {}} />);
  expect(screen.getByText('K7Q2-M9XD')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ski stuff' } });
  fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'garage' } });
  fireEvent.change(screen.getByLabelText(/What’s inside/), { target: { value: 'Goggles\nGloves' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onCreate).toHaveBeenCalledWith({
    name: 'Ski stuff', locationId: 'garage', contents: [{ name: 'Goggles', quantity: 1 }, { name: 'Gloves', quantity: 1 }],
  }));
});

test('a new label can go on something already in the inventory', async () => {
  const onLink = jest.fn(() => Promise.resolve());
  render(<LinkLabelSheet open code="K7Q2M9XD" items={items} onCreate={jest.fn()} onLink={onLink} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Something I Have' }));
  expect(screen.getByText('Has 1 label already')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Winter bin/ }));
  await waitFor(() => expect(onLink).toHaveBeenCalledWith('bin'));
});

test('a blank sheet holds 30 different small labels, and the print copy matches the preview', async () => {
  render(<BlankLabelsSheet open onClose={() => {}} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print' }).disabled).toBe(false));
  const previewCodes = [...document.querySelectorAll('.is-preview .hp-blank-code')].map(n => n.textContent);
  const printCodes = [...document.querySelectorAll('.hp-blank-print .hp-blank-code')].map(n => n.textContent);
  expect(previewCodes).toHaveLength(30);
  expect(new Set(previewCodes).size).toBe(30);
  expect(printCodes).toEqual(previewCodes);
  expect(document.querySelector('.hp-blank-print svg')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Sheets'), { target: { value: '2' } });
  await waitFor(() => expect(document.querySelectorAll('.hp-blank-print .hp-blank-page')).toHaveLength(2));
  expect(document.querySelectorAll('.hp-blank-print .hp-blank-code')).toHaveLength(60);
});
