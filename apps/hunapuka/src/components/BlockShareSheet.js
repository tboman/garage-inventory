import React, { useCallback, useEffect, useState } from 'react';
import { Sheet, BarButton, Group, Switch } from './ui';
import { REASONS, DETAILS_MAX, blockSharedInventory } from '../moderationApi';

/**
 * Sharing → Shared with Me → Block or Report. Blocking removes the inventory
 * from the list for good and stops its owner sharing with this account again.
 * Reporting also sends it to HunaPuka's moderators, who can stop the owner
 * sharing with anyone.
 */
const BlockShareSheet = ({ owner, onClose, onBlocked }) => {
  const [report, setReport] = useState(true);
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setReport(true);
    setReason('spam');
    setDetails('');
    setError(null);
  }, [owner]);

  const close = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);

  const submit = async (e) => {
    if (e) e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await blockSharedInventory(owner.uid, report ? { reason, details: details.trim() } : null);
      onBlocked(owner, report);
    } catch (err) {
      setError(err && err.message ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const name = owner ? owner.ownerName || owner.ownerEmail : '';

  return (
    <Sheet
      open={Boolean(owner)}
      onClose={close}
      title="Block or Report"
      leading={<BarButton label="Cancel" onClick={close} disabled={busy} />}
      trailing={<BarButton label={report ? 'Report' : 'Block'} prominent onClick={submit} disabled={busy} />}
    >
      {owner && (
        <form className="hp-form hp-block-share" onSubmit={submit}>
          <p>
            Block <strong>{name}</strong>
            {owner.ownerName && owner.ownerEmail ? <> ({owner.ownerEmail})</> : null}? Their inventory
            disappears from Shared with Me and they can’t share with you again. They are not told
            who blocked them.
          </p>

          <Group footer="Moderators can stop an account sharing with anyone. They see your name and address, this inventory’s item names, and what you write here.">
            <div className="hp-row">
              <span className="hp-row-text"><span className="hp-row-title">Report to HunaPuka</span></span>
              <Switch checked={report} onChange={setReport} label="Report to HunaPuka" />
            </div>
          </Group>

          {report && (
            <Group header="What’s wrong?">
              {REASONS.map(r => (
                <label key={r.value} className="hp-row is-link">
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                  />
                  <span className="hp-row-text"><span className="hp-row-title">{r.label}</span></span>
                </label>
              ))}
              <textarea
                className="hp-field hp-block-details"
                aria-label="More details (optional)"
                placeholder="More details (optional)"
                rows={3}
                maxLength={DETAILS_MAX}
                value={details}
                onChange={e => setDetails(e.target.value)}
              />
            </Group>
          )}

          {error && <p className="hp-delete-error" role="alert">{error}</p>}
        </form>
      )}
    </Sheet>
  );
};

export default BlockShareSheet;
