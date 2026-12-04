import React, { useEffect, useState } from 'react';
import { ensureShareIndex, addShare, removeShare } from '../api';
import { NavBar, Group, Avatar } from './ui';
import BlockShareSheet from './BlockShareSheet';
import { fetchSharingSuspended } from '../moderationApi';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Rules read this whole list on every access check, so keep it small.
const MAX_SHARES = 50;

const SharingSection = ({
  user, onError, onViewShared, onBlocked, activeOwnerUid, sharedWithMe, loadingShared, banners,
}) => {
  const [blocking, setBlocking] = useState(null);
  const [blockedNotice, setBlockedNotice] = useState(null);
  const [suspended, setSuspended] = useState(false);
  const [emails, setEmails] = useState([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let cancelled = false;
    ensureShareIndex()
      .then(list => { if (!cancelled) setEmails(list); })
      .catch(err => onError(`Failed to load your share list: ${err.message}`))
      .finally(() => { if (!cancelled) setLoadingMine(false); });
    return () => { cancelled = true; };
  }, [onError]);

  // A moderator may have stopped this account sharing; say so instead of
  // letting every Share fail without a reason.
  useEffect(() => {
    let cancelled = false;
    fetchSharingSuspended(user.uid)
      .then(yes => { if (!cancelled) setSuspended(yes); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user.uid]);

  const blocked = (owner, reported) => {
    setBlocking(null);
    setBlockedNotice(`${owner.ownerName || owner.ownerEmail} is blocked${reported ? ' and reported' : ''}.`);
    onBlocked(owner);
  };

  const addEmail = async (e) => {
    e.preventDefault();
    setNotice(null);

    const value = input.trim().toLowerCase();
    if (!value) return;
    if (!EMAIL_RE.test(value)) {
      setNotice('That does not look like an email address.');
      return;
    }
    if (value === (user.email || '').toLowerCase()) {
      setNotice('That is your own account — you already have access.');
      return;
    }
    if (emails.includes(value)) {
      setNotice('That address is already on the list.');
      return;
    }
    if (emails.length >= MAX_SHARES) {
      setNotice(`You can share with at most ${MAX_SHARES} people.`);
      return;
    }

    const snapshot = emails;
    setEmails([...emails, value]);
    setInput('');
    setSaving(true);
    try {
      setEmails(await addShare(value));
    } catch (err) {
      setEmails(snapshot);
      // The rules refuse a share to someone who blocked this account.
      if (err && err.code === 'permission-denied') {
        setNotice(`Could not share with ${value}. They may not want inventories from you.`);
      } else {
        onError(`Failed to share: ${err.message}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const removeEmail = async (value) => {
    const snapshot = emails;
    setEmails(emails.filter(e => e !== value));
    setSaving(true);
    try {
      setEmails(await removeShare(value));
    } catch (err) {
      setEmails(snapshot);
      onError(`Failed to stop sharing: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sharing-section">
      <NavBar title="Sharing" />
      {banners}

      <div className="hp-settings">
        <div className="hp-settings-col">
          <Group footer="This is the address other people add to share their inventory with you.">
            <div className="hp-row hp-row-profile">
              <Avatar name={user.displayName || user.email} src={user.photoURL} size="lg" />
              <span className="hp-row-text">
                <span className="hp-row-title">{user.displayName || 'Signed in'}</span>
                <span className="hp-row-subtitle">{user.email}</span>
              </span>
            </div>
          </Group>

          <Group
            header="Shared with Me"
            footer="Inventories other people have shared with you. You can look, not change. Didn’t expect one? Tap the flag to block or report it."
          >
            {blockedNotice && <div className="hp-row hp-row-muted" role="status">{blockedNotice}</div>}
            {loadingShared ? (
              <div className="hp-row hp-row-muted">Loading…</div>
            ) : sharedWithMe.length === 0 ? (
              <div className="hp-row hp-row-muted">Nobody has shared an inventory with you yet.</div>
            ) : (
              sharedWithMe.map(owner => {
                const viewing = activeOwnerUid === owner.uid;
                const name = owner.ownerName || owner.ownerEmail;
                return (
                  <div key={owner.uid} className="hp-row hp-row-split">
                    <button
                      type="button"
                      className="hp-row is-link"
                      onClick={() => onViewShared(owner)}
                      aria-current={viewing ? 'true' : undefined}
                    >
                      <Avatar name={name} />
                      <span className="hp-row-text">
                        <span className="hp-row-title">{name}</span>
                        {owner.ownerName && <span className="hp-row-subtitle">{owner.ownerEmail}</span>}
                      </span>
                      {viewing && <span className="hp-row-detail">Viewing</span>}
                      <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
                    </button>
                    <button
                      type="button"
                      className="hp-rowbtn"
                      onClick={() => setBlocking(owner)}
                      title={`Block or report ${name}`}
                      aria-label={`Block or report ${name}`}
                    >
                      <i className="fas fa-flag" aria-hidden="true"></i>
                    </button>
                  </div>
                );
              })
            )}
          </Group>
        </div>

        <div className="hp-settings-col">
          <Group
            header="Share My Inventory"
            footer={
              <>
                Anyone listed here can view your whole inventory, read only. They cannot add, edit,
                move, or delete anything. Item names, descriptions and structure are shared; photos
                live in your own Google Drive and stay private to you.
              </>
            }
          >
            {suspended && (
              <div className="hp-row hp-row-warning" role="status">
                HunaPuka’s moderators have stopped this account sharing its inventory, after reports
                from people it was shared with. Email hunapuka@xentranet.com if you think this is a mistake.
              </div>
            )}
            <form onSubmit={addEmail} className="hp-row hp-row-input">
              <i className="fas fa-user-plus hp-row-icon" aria-hidden="true"></i>
              <input
                type="email"
                className="hp-row-field"
                placeholder="their-google-account@example.com"
                aria-label="Email address to share with"
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={loadingMine || suspended}
              />
              <button
                type="submit"
                className="hp-btn is-plain"
                disabled={loadingMine || saving || suspended || !input.trim()}
              >
                Share
              </button>
            </form>
            {notice && <div className="hp-row hp-row-warning">{notice}</div>}
            {loadingMine ? (
              <div className="hp-row hp-row-muted">Loading…</div>
            ) : emails.length === 0 ? (
              <div className="hp-row hp-row-muted">Not shared with anyone yet.</div>
            ) : (
              emails.map(email => (
                <div key={email} className="hp-row">
                  <button
                    type="button"
                    className="hp-remove"
                    onClick={() => removeEmail(email)}
                    disabled={saving}
                    title={`Stop sharing with ${email}`}
                    aria-label={`Stop sharing with ${email}`}
                  >
                    <i className="fas fa-circle-minus" aria-hidden="true"></i>
                  </button>
                  <Avatar name={email} size="sm" />
                  <span className="hp-row-text">
                    <span className="hp-row-title">{email}</span>
                  </span>
                </div>
              ))
            )}
          </Group>
        </div>
      </div>

      <BlockShareSheet owner={blocking} onClose={() => setBlocking(null)} onBlocked={blocked} />
    </div>
  );
};

export default SharingSection;
