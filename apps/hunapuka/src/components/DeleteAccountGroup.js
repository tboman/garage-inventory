import React, { useCallback, useState } from 'react';
import { Group, Sheet, BarButton } from './ui';
import { CONFIRM_WORD, deleteAccount } from '../accountApi';

/**
 * Settings → Delete Account. A sheet says what goes and what stays, and the
 * person types DELETE to confirm. Once it is done, closing the sheet signs out.
 */
const DeleteAccountGroup = ({ onDeleted }) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  const ready = typed.trim().toUpperCase() === CONFIRM_WORD && !busy;

  const close = useCallback(() => {
    if (busy) return;
    if (done) {
      onDeleted();
      return;
    }
    setOpen(false);
    setTyped('');
    setError(null);
  }, [busy, done, onDeleted]);

  const confirm = async (e) => {
    if (e) e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      setDone(await deleteAccount());
    } catch (err) {
      setError(err && err.message ? err.message : 'The account could not be deleted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Group footer={<>How HunaPuka handles your data: <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a> and <a href="/terms" target="_blank" rel="noopener">Terms of Service</a>.</>}>
        <button type="button" className="hp-row is-link is-danger is-centered" onClick={() => setOpen(true)}>
          <span className="hp-row-title">Delete Account</span>
        </button>
      </Group>

      <Sheet
        open={open}
        onClose={close}
        title={done ? 'Account Deleted' : 'Delete Account'}
        leading={done ? null : <BarButton label="Cancel" onClick={close} disabled={busy} />}
        trailing={done ? <BarButton label="Done" prominent onClick={close} /> : null}
      >
        {done ? (
          <div className="hp-form hp-delete-account" role="status">
            <p>Your inventory, share list, profile picture and agent connections are deleted.</p>
            {done.signInKept && (
              <p>
                Your sign-in was kept because you also use it on StorageLoot. To delete that too,
                remove your listings and messages there, then delete again.
              </p>
            )}
            <p>Your photos are still in the HunaPuka folder in your Google Drive. Delete that folder in Drive if you no longer want them.</p>
          </div>
        ) : (
          <form className="hp-form hp-delete-account" onSubmit={confirm}>
            <p>This permanently deletes:</p>
            <ul>
              <li>every place and item in your inventory</li>
              <li>who you share with (they lose access right away)</li>
              <li>your uploaded profile picture</li>
              <li>AI agents connected to your inventory</li>
              <li>your HunaPuka sign-in</li>
            </ul>
            <p>
              Photos stay in the HunaPuka folder in your own Google Drive; delete it there if you want.
              Export a spreadsheet first if you want a copy. This can’t be undone.
            </p>
            <div className="hp-group-body">
              <input
                className="hp-field"
                aria-label={`Type ${CONFIRM_WORD} to confirm`}
                placeholder={`Type ${CONFIRM_WORD} to confirm`}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={e => setTyped(e.target.value)}
                disabled={busy}
              />
            </div>
            {error && <p className="hp-delete-error" role="alert">{error}</p>}
            <button type="submit" className="hp-btn is-filled is-large hp-delete-confirm" disabled={!ready}>
              {busy ? 'Deleting…' : 'Delete My Account'}
            </button>
          </form>
        )}
      </Sheet>
    </>
  );
};

export default DeleteAccountGroup;
