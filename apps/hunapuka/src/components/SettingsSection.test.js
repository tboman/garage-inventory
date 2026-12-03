import React from 'react';
import { render, screen } from '@testing-library/react';
import SettingsSection from './SettingsSection';
import SharingSection from './SharingSection';
import { fetchConnectedAgents } from '../poppyApi';
import { ensureShareIndex } from '../api';
import { fireEvent, waitFor } from '@testing-library/react';
import { saveDisplayName } from '../profileApi';
import { deleteAccount } from '../accountApi';

jest.mock('../accountApi', () => ({ CONFIRM_WORD: 'DELETE', deleteAccount: jest.fn() }));

jest.mock('../poppyApi', () => ({
  fetchConnectedAgents: jest.fn(() => Promise.resolve([])),
  disconnectAgent: jest.fn(),
}));
jest.mock('../profileApi', () => ({
  ...jest.requireActual('../profileApi'),
  saveDisplayName: jest.fn(),
  uploadAvatar: jest.fn(),
  removeAvatar: jest.fn(),
}));
jest.mock('../firebase', () => ({ auth: {}, db: {}, storage: {}, functions: {} }));
jest.mock('../api', () => ({
  ensureShareIndex: jest.fn(() => Promise.resolve([])),
  addShare: jest.fn(),
  removeShare: jest.fn(),
}));

// CRA resets mock implementations before each test.
beforeEach(() => {
  fetchConnectedAgents.mockResolvedValue([]);
  ensureShareIndex.mockResolvedValue([]);
});

const user = { uid: 'u1', displayName: 'Sam', email: 'sam@example.com' };

test('Settings holds your data, appearance, connected agents and sign out', async () => {
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} themePreference="system" onThemeChange={() => {}} onExportCsv={() => {}} onInsuranceList={() => {}} />);
  expect(screen.getByRole('button', { name: /Insurance List/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Export Spreadsheet/ })).toBeTruthy();
  expect(screen.getAllByText('Settings').length).toBeGreaterThan(0);
  expect(screen.getByText('Appearance')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sign Out' })).toBeTruthy();
  expect(await screen.findByText('No agents are connected.')).toBeTruthy();
});

test('Sharing no longer has them', async () => {
  render(<SharingSection user={user} onError={() => {}} onViewShared={() => {}} sharedWithMe={[]} loadingShared={false} />);
  expect(await screen.findByText('Not shared with anyone yet.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Sign Out' })).toBeNull();
  expect(screen.queryByText('Connected AI Agents')).toBeNull();
  expect(screen.queryByText('Appearance')).toBeNull();
  expect(screen.queryByText('Your Data')).toBeNull();
});

test('the profile shows your name and email and saves a new name', async () => {
  saveDisplayName.mockImplementation(async n => n.trim());
  const onChanged = jest.fn();
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} onProfileChanged={onChanged} themePreference="system" onThemeChange={() => {}} />);
  expect(screen.getByText('sam@example.com')).toBeTruthy();
  const field = screen.getByLabelText('Name');
  expect(field.value).toBe('Sam');
  const save = screen.getByRole('button', { name: 'Save' });
  expect(save.disabled).toBe(true);
  fireEvent.change(field, { target: { value: ' Sam Lee ' } });
  fireEvent.click(save);
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(saveDisplayName).toHaveBeenCalledWith(' Sam Lee ');
  expect(screen.getByRole('button', { name: 'Add Picture' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remove Picture' })).toBeNull();
  await screen.findByText('No agents are connected.');
});

test('only a picture uploaded here can be removed', async () => {
  const uploaded = 'https://firebasestorage.googleapis.com/v0/b/x.appspot.com/o/avatars%2Fu1%2F1.jpg?alt=media&token=t';
  render(<SettingsSection user={{ ...user, photoURL: uploaded }} onError={() => {}} onSignOut={() => {}} onProfileChanged={() => {}} themePreference="system" onThemeChange={() => {}} />);
  expect(screen.getByRole('button', { name: 'Change Picture' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove Picture' })).toBeTruthy();
  await screen.findByText('No agents are connected.');
});

test('Upgrade to Pro says whom to email', async () => {
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} themePreference="system" onThemeChange={() => {}} />);
  expect(screen.getByText('$2.99 a month')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Upgrade to Pro/ }));
  expect(screen.getByRole('status').textContent).toBe('To upgrade, email hunapuka@xentranet.com for more information.');
  expect(screen.getByRole('link', { name: 'hunapuka@xentranet.com' }).getAttribute('href')).toBe('mailto:hunapuka@xentranet.com?subject=HunaPuka%20Pro');
  await screen.findByText('No agents are connected.');
});

test('Delete Account needs DELETE typed, then signs out when closed', async () => {
  deleteAccount.mockResolvedValue({ signInKept: false });
  const onSignOut = jest.fn();
  render(<SettingsSection user={user} onError={() => {}} onSignOut={onSignOut} themePreference="system" onThemeChange={() => {}} />);
  expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy');
  fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
  const dialog = screen.getByRole('dialog', { name: 'Delete Account' });
  const confirm = screen.getByRole('button', { name: 'Delete My Account' });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'delete' } });
  expect(confirm.disabled).toBe(false);
  fireEvent.click(confirm);
  expect(await screen.findByRole('dialog', { name: 'Account Deleted' })).toBeTruthy();
  expect(dialog).toBeTruthy();
  expect(deleteAccount).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/sign-in was kept/)).toBeNull();
  expect(onSignOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
  await screen.findByText('No agents are connected.');
});

test('Delete Account says when StorageLoot keeps the sign-in, and shows failures', async () => {
  deleteAccount.mockRejectedValueOnce(new Error('The account could not be fully deleted.'));
  deleteAccount.mockResolvedValueOnce({ signInKept: true });
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} themePreference="system" onThemeChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
  fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } });
  fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));
  expect((await screen.findByRole('alert')).textContent).toBe('The account could not be fully deleted.');
  fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));
  expect(await screen.findByText(/sign-in was kept because you also use it on StorageLoot/)).toBeTruthy();
  await screen.findByText('No agents are connected.');
});

test('Cancel closes Delete Account without deleting', async () => {
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} themePreference="system" onThemeChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(deleteAccount).not.toHaveBeenCalled();
  await screen.findByText('No agents are connected.');
});
