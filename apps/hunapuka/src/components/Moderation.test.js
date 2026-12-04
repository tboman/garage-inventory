import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SharingSection from './SharingSection';
import ModerationSection from './ModerationSection';
import {
  blockSharedInventory, listAbuseReports, moderateAbuseReport, fetchSharingSuspended,
  listDeletionRequests, resolveDeletionRequest,
} from '../moderationApi';

jest.mock('../firebase', () => ({ auth: {}, db: {}, storage: {}, functions: {} }));
jest.mock('../api', () => ({
  ensureShareIndex: jest.fn(),
  addShare: jest.fn(),
  removeShare: jest.fn(),
}));
jest.mock('../moderationApi', () => ({
  ...jest.requireActual('../moderationApi'),
  blockSharedInventory: jest.fn(),
  listAbuseReports: jest.fn(),
  moderateAbuseReport: jest.fn(),
  fetchSharingSuspended: jest.fn(),
  listDeletionRequests: jest.fn(),
  resolveDeletionRequest: jest.fn(),
}));

const { isModerator } = jest.requireActual('../moderationApi');
const { ensureShareIndex } = require('../api');

const spammer = { uid: 'sp', ownerName: 'Spam Co', ownerEmail: 'sp@example.com' };
const user = { uid: 'kim', email: 'kim@example.com', displayName: 'Kim' };

function renderSharing(props = {}) {
  return render(
    <SharingSection
      user={user}
      onError={jest.fn()}
      onViewShared={jest.fn()}
      onBlocked={jest.fn()}
      activeOwnerUid={null}
      sharedWithMe={[spammer]}
      loadingShared={false}
      banners={null}
      {...props}
    />,
  );
}

beforeEach(() => {
  ensureShareIndex.mockResolvedValue([]);
  fetchSharingSuspended.mockResolvedValue(false);
});

test('only the two moderators, with verified addresses, are moderators', () => {
  expect(isModerator({ email: 'tomasboman@gmail.com', emailVerified: true })).toBe(true);
  expect(isModerator({ email: 'Moderator@HunaPuka.com', emailVerified: true })).toBe(true);
  expect(isModerator({ email: 'moderator@hunapuka.com', emailVerified: false })).toBe(false);
  expect(isModerator({ email: 'kim@example.com', emailVerified: true })).toBe(false);
  expect(isModerator(null)).toBe(false);
});

test('a shared inventory can be blocked and reported from Shared with Me', async () => {
  blockSharedInventory.mockResolvedValue({ reported: true });
  const onBlocked = jest.fn();
  renderSharing({ onBlocked });

  fireEvent.click(screen.getByRole('button', { name: 'Block or report Spam Co' }));
  expect(screen.getByRole('dialog', { name: 'Block or Report' })).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Harassment'));
  fireEvent.change(screen.getByLabelText('More details (optional)'), { target: { value: ' keeps sharing ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Report' }));

  await waitFor(() => expect(onBlocked).toHaveBeenCalledWith(spammer));
  expect(blockSharedInventory).toHaveBeenCalledWith('sp', { reason: 'harassment', details: 'keeps sharing' });
  expect(screen.getByRole('status').textContent).toBe('Spam Co is blocked and reported.');
});

test('blocking without reporting sends no report', async () => {
  blockSharedInventory.mockResolvedValue({ reported: false });
  renderSharing();
  fireEvent.click(screen.getByRole('button', { name: 'Block or report Spam Co' }));
  fireEvent.click(screen.getByRole('switch', { name: 'Report to HunaPuka' }));
  expect(screen.queryByText('What’s wrong?')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Block' }));
  await waitFor(() => expect(blockSharedInventory).toHaveBeenCalledWith('sp', null));
});

test('an account whose sharing is suspended is told why and cannot share', async () => {
  fetchSharingSuspended.mockResolvedValue(true);
  renderSharing({ sharedWithMe: [] });
  expect(await screen.findByText(/moderators have stopped this account sharing/)).toBeTruthy();
  expect(screen.getByLabelText('Email address to share with').disabled).toBe(true);
});

const report = (overrides = {}) => ({
  id: 'kim_sp',
  status: 'open',
  reason: 'spam',
  reasonLabel: 'Spam or advertising',
  details: 'ads everywhere',
  createdAt: 1764800000000,
  resolvedBy: null,
  resolvedAt: null,
  reporter: { uid: 'kim', email: 'kim@example.com', name: 'Kim' },
  owner: {
    uid: 'sp',
    email: 'sp@example.com',
    name: 'Spam Co',
    reportCount: 2,
    blocked: false,
    sharedWithCount: 40,
    itemNames: ['BUY CHEAP WATCHES'],
    moreItems: true,
  },
  ...overrides,
});

test('moderators see open reports and can block the owner or dismiss', async () => {
  listAbuseReports.mockResolvedValue([report()]);
  moderateAbuseReport.mockResolvedValue({ status: 'blocked' });
  render(<ModerationSection onError={jest.fn()} banners={null} />);

  expect(await screen.findByText('Spam Co')).toBeTruthy();
  expect(listAbuseReports).toHaveBeenCalledWith('open');
  expect(screen.getByText(/shares with 40 · 2 reports/)).toBeTruthy();
  expect(screen.getByText('Kim (kim@example.com)')).toBeTruthy();
  expect(screen.getByText('ads everywhere')).toBeTruthy();
  expect(screen.getByText('BUY CHEAP WATCHES, …')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Block Sharing' }));
  await waitFor(() => expect(moderateAbuseReport).toHaveBeenCalledWith('kim_sp', 'block'));
  await waitFor(() => expect(listAbuseReports).toHaveBeenCalledTimes(2));

  listAbuseReports.mockResolvedValue([report({ status: 'blocked', owner: { ...report().owner, blocked: true } })]);
  fireEvent.click(screen.getByRole('radio', { name: 'Blocked' }));
  expect(await screen.findByRole('button', { name: 'Unblock Sharing' })).toBeTruthy();
  expect(listAbuseReports).toHaveBeenLastCalledWith('blocked');
  expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
});

const deletionRequest = (overrides = {}) => ({
  id: 'kim@example.com',
  email: 'kim@example.com',
  note: 'lost my phone',
  status: 'open',
  verified: false,
  requestCount: 1,
  createdAt: 1764800000000,
  resolvedBy: null,
  resolvedAt: null,
  result: null,
  account: { uid: 'kim', name: 'Kim', createdAt: 1750000000000, lastSignInAt: 1764000000000 },
  ...overrides,
});

test('moderators see account deletion requests and delete the account after confirming', async () => {
  listAbuseReports.mockResolvedValue([]);
  listDeletionRequests.mockResolvedValue([deletionRequest()]);
  resolveDeletionRequest.mockResolvedValue({ status: 'deleted', signInKept: false });
  render(<ModerationSection onError={jest.fn()} banners={null} />);

  fireEvent.click(screen.getByRole('radio', { name: 'Account Deletion' }));
  expect(await screen.findByText('kim@example.com')).toBeTruthy();
  expect(listDeletionRequests).toHaveBeenCalledWith('open');
  expect(screen.getByText('lost my phone')).toBeTruthy();
  expect(screen.getByText('Not confirmed')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Email kim@example.com' }).getAttribute('href')).toMatch(/^mailto:kim@example.com\?/);

  // Two steps, so one slip of the finger deletes nothing.
  fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
  expect(resolveDeletionRequest).not.toHaveBeenCalled();
  listDeletionRequests.mockResolvedValue([]);
  fireEvent.click(screen.getByRole('button', { name: 'Delete Permanently' }));
  await waitFor(() => expect(resolveDeletionRequest).toHaveBeenCalledWith('kim@example.com', 'delete'));
  expect((await screen.findByRole('status')).textContent).toBe('Deleted the account for kim@example.com. Email them that it’s done.');
  expect(await screen.findByText('No open deletion requests.')).toBeTruthy();
});

test('a request for an address with no account can only be dismissed', async () => {
  listAbuseReports.mockResolvedValue([]);
  listDeletionRequests.mockResolvedValue([deletionRequest({ account: null, verified: true })]);
  resolveDeletionRequest.mockResolvedValue({ status: 'dismissed' });
  render(<ModerationSection onError={jest.fn()} banners={null} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Account Deletion' }));
  expect(await screen.findByText('No HunaPuka account uses this address')).toBeTruthy();
  expect(screen.getByText('Confirmed')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Delete Account' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  await waitFor(() => expect(resolveDeletionRequest).toHaveBeenCalledWith('kim@example.com', 'dismiss'));
});
