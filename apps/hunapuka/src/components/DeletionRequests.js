import React, { useCallback, useEffect, useState } from 'react';
import { Group, Segmented, Avatar } from './ui';
import { listDeletionRequests, resolveDeletionRequest } from '../moderationApi';

const FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'deleted', label: 'Deleted' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

const STATUS_LABELS = { open: 'Open', deleted: 'Deleted', dismissed: 'Dismissed' };

const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');
const day = (ms) => (ms ? new Date(ms).toLocaleDateString() : 'never');

const confirmMail = (email) =>
  `mailto:${email}?subject=${encodeURIComponent('Your request to delete your HunaPuka account')}&body=${encodeURIComponent(
    'Hi,\n\nWe received a request to delete the HunaPuka account for this address. Reply to this email to confirm it was you, and we will delete it.\n\nHunaPuka',
  )}`;

/**
 * Operations → Account Deletion: requests from hunapuka.com/delete-account.
 * Delete Account runs the same deletion as Settings → Delete Account, for the
 * account that uses the request's address. A request not marked confirmed
 * could come from anyone, so the moderator checks with the address first.
 */
const DeletionRequests = ({ onError, reloadKey }) => {
  const [filter, setFilter] = useState('open');
  const [requests, setRequests] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [armedId, setArmedId] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setRequests(null);
    try {
      setRequests(await listDeletionRequests(filter));
    } catch (err) {
      setRequests([]);
      onError(`Failed to load deletion requests: ${err.message}`);
    }
  }, [filter, onError]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const act = async (request, action) => {
    setBusyId(request.id);
    setArmedId(null);
    setNotice(null);
    try {
      const result = await resolveDeletionRequest(request.id, action);
      if (action === 'delete') {
        setNotice(
          result && result.signInKept
            ? `Deleted ${request.email}’s HunaPuka data. Their sign-in stays, because StorageLoot still uses it. Email them that it’s done.`
            : `Deleted the account for ${request.email}. Email them that it’s done.`,
        );
      }
      await load();
    } catch (err) {
      onError(`That did not work: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Segmented options={FILTERS} value={filter} onChange={setFilter} label="Which requests" labels="always" block />
      {notice && <p className="hp-mod-notice" role="status">{notice}</p>}

      {requests === null ? (
        <Group><div className="hp-row hp-row-muted">Loading…</div></Group>
      ) : requests.length === 0 ? (
        <Group><div className="hp-row hp-row-muted">No {filter === 'all' ? '' : `${filter} `}deletion requests.</div></Group>
      ) : (
        requests.map(r => {
          const busy = busyId === r.id;
          const account = r.account;
          return (
            <Group
              key={r.id}
              header={`Asked ${when(r.createdAt)}${r.requestCount > 1 ? ` · ${r.requestCount} times` : ''}`}
              footer={r.resolvedBy ? `${STATUS_LABELS[r.status] || r.status} by ${r.resolvedBy}, ${when(r.resolvedAt)}` : null}
            >
              <div className="hp-row">
                <Avatar name={(account && account.name) || r.email} />
                <span className="hp-row-text">
                  <span className="hp-row-title">{r.email}</span>
                  <span className="hp-row-subtitle">
                    {r.status !== 'open'
                      ? r.result === 'deleted-signin-kept' ? 'Data deleted; StorageLoot sign-in kept' : STATUS_LABELS[r.status]
                      : account
                        ? `${account.name || 'No name'} · joined ${day(account.createdAt)} · last signed in ${day(account.lastSignInAt)}`
                        : 'No HunaPuka account uses this address'}
                  </span>
                </span>
                <span className={`hp-row-detail hp-mod-status is-${r.verified ? 'verified' : 'open'}`}>
                  {r.verified ? 'Confirmed' : 'Not confirmed'}
                </span>
              </div>
              {r.note && (
                <div className="hp-row">
                  <span className="hp-row-text hp-mod-text">{r.note}</span>
                </div>
              )}
              {r.status === 'open' && !r.verified && (
                <div className="hp-row">
                  <span className="hp-row-text hp-mod-text">
                    Sent while not signed in to this address. <a href={confirmMail(r.email)}>Email {r.email}</a> to
                    check it was them before deleting.
                  </span>
                </div>
              )}
              {r.status === 'open' && (
                <div className="hp-row hp-mod-actions">
                  {account && (armedId === r.id ? (
                    <button type="button" className="hp-btn is-tinted is-danger" disabled={busy} onClick={() => act(r, 'delete')}>
                      {busy ? 'Deleting…' : 'Delete Permanently'}
                    </button>
                  ) : (
                    <button type="button" className="hp-btn is-tinted is-danger" disabled={busy} onClick={() => setArmedId(r.id)}>
                      Delete Account
                    </button>
                  ))}
                  {armedId === r.id && !busy && (
                    <button type="button" className="hp-btn is-plain" onClick={() => setArmedId(null)}>Cancel</button>
                  )}
                  {armedId !== r.id && (
                    <button type="button" className="hp-btn is-plain" disabled={busy} onClick={() => act(r, 'dismiss')}>
                      Dismiss
                    </button>
                  )}
                </div>
              )}
            </Group>
          );
        })
      )}
    </>
  );
};

export default DeletionRequests;
