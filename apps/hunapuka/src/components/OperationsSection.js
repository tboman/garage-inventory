import React, { useCallback, useEffect, useState } from 'react';
import { NavBar, Group, Segmented, BarButton, Avatar } from './ui';
import { listAbuseReports, moderateAbuseReport } from '../moderationApi';
import DeletionRequests from './DeletionRequests';

const VIEWS = [
  { value: 'reports', label: 'Reports' },
  { value: 'deletion', label: 'Account Deletion' },
];

const FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

const STATUS_LABELS = {
  open: 'Open',
  blocked: 'Sharing blocked',
  dismissed: 'Dismissed',
  unblocked: 'Unblocked',
};

const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');

/**
 * Operations, for the moderators in moderationApi.js only. Reports: reports people
 * filed about inventories shared with them. Blocking stops the owner sharing
 * with anyone and removes their inventory from every recipient's list;
 * unblocking puts it back; dismissing closes the report with no action.
 * Account Deletion lists requests from hunapuka.com/delete-account
 * (DeletionRequests.js).
 */
const OperationsSection = ({ onError, banners }) => {
  const [view, setView] = useState('reports');
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('open');
  const [reports, setReports] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setReports(null);
    try {
      setReports(await listAbuseReports(filter));
    } catch (err) {
      setReports([]);
      onError(`Failed to load reports: ${err.message}`);
    }
  }, [filter, onError]);

  useEffect(() => { if (view === 'reports') load(); }, [load, view]);

  const act = async (report, action) => {
    setBusyId(report.id);
    try {
      await moderateAbuseReport(report.id, action);
      await load();
    } catch (err) {
      onError(`That did not work: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="operations-section">
      <NavBar
        title="Operations"
        trailing={
          <BarButton
            icon="fas fa-arrows-rotate"
            label="Refresh"
            onClick={view === 'reports' ? load : () => setReloadKey(k => k + 1)}
            disabled={view === 'reports' && reports === null}
          />
        }
      />
      {banners}

      <div className="hp-operations">
        <Segmented options={VIEWS} value={view} onChange={setView} label="Operations" labels="always" block />
        {view === 'deletion' ? <DeletionRequests onError={onError} reloadKey={reloadKey} /> : <>
        <Segmented options={FILTERS} value={filter} onChange={setFilter} label="Which reports" labels="always" block />

        {reports === null ? (
          <Group><div className="hp-row hp-row-muted">Loading…</div></Group>
        ) : reports.length === 0 ? (
          <Group><div className="hp-row hp-row-muted">No {filter === 'all' ? '' : `${filter} `}reports.</div></Group>
        ) : (
          reports.map(r => {
            const owner = r.owner;
            const ownerName = owner.name || owner.email || owner.uid;
            const busy = busyId === r.id;
            return (
              <Group
                key={r.id}
                header={`${r.reasonLabel} · ${when(r.createdAt)}`}
                footer={r.resolvedBy ? `${STATUS_LABELS[r.status] || r.status} by ${r.resolvedBy}, ${when(r.resolvedAt)}` : null}
              >
                <div className="hp-row">
                  <Avatar name={ownerName} />
                  <span className="hp-row-text">
                    <span className="hp-row-title">{ownerName}</span>
                    <span className="hp-row-subtitle">
                      {owner.email} · shares with {owner.sharedWithCount} · {owner.reportCount} report{owner.reportCount === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span className={`hp-row-detail hp-mod-status is-${owner.blocked ? 'blocked' : r.status}`}>
                    {owner.blocked ? 'Sharing blocked' : STATUS_LABELS[r.status] || r.status}
                  </span>
                </div>
                <div className="hp-row">
                  <span className="hp-row-text">
                    <span className="hp-row-subtitle">Reported by</span>
                    <span className="hp-row-title">{r.reporter.name ? `${r.reporter.name} (${r.reporter.email})` : r.reporter.email}</span>
                  </span>
                </div>
                {r.details && (
                  <div className="hp-row">
                    <span className="hp-row-text hp-mod-text">{r.details}</span>
                  </div>
                )}
                <div className="hp-row">
                  <span className="hp-row-text">
                    <span className="hp-row-subtitle">Items in the reported inventory</span>
                    <span className="hp-mod-text">
                      {owner.itemNames.length === 0
                        ? 'None'
                        : `${owner.itemNames.join(', ')}${owner.moreItems ? ', …' : ''}`}
                    </span>
                  </span>
                </div>
                <div className="hp-row hp-mod-actions">
                  {owner.blocked ? (
                    <button type="button" className="hp-btn is-tinted" disabled={busy} onClick={() => act(r, 'unblock')}>
                      Unblock Sharing
                    </button>
                  ) : (
                    <button type="button" className="hp-btn is-tinted is-danger" disabled={busy} onClick={() => act(r, 'block')}>
                      Block Sharing
                    </button>
                  )}
                  {r.status === 'open' && (
                    <button type="button" className="hp-btn is-plain" disabled={busy} onClick={() => act(r, 'dismiss')}>
                      Dismiss
                    </button>
                  )}
                </div>
              </Group>
            );
          })
        )}
        </>}
      </div>
    </div>
  );
};

export default OperationsSection;
