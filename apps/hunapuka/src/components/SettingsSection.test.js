import React from 'react';
import { render, screen } from '@testing-library/react';
import SettingsSection from './SettingsSection';
import SharingSection from './SharingSection';
import { fetchConnectedAgents } from '../poppyApi';
import { ensureShareIndex } from '../api';

jest.mock('../poppyApi', () => ({
  fetchConnectedAgents: jest.fn(() => Promise.resolve([])),
  disconnectAgent: jest.fn(),
}));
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

const user = { displayName: 'Sam', email: 'sam@example.com' };

test('Settings holds appearance, connected agents and sign out', async () => {
  render(<SettingsSection user={user} onError={() => {}} onSignOut={() => {}} themePreference="system" onThemeChange={() => {}} />);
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
});
