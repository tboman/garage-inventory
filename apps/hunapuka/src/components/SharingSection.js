import React, { useEffect, useState } from 'react';
import { ensureShareIndex, addShare, removeShare } from '../api';
import ConnectedAgents from './ConnectedAgents';
import { NavBar, Group, Avatar, Segmented, IconTile } from './ui';
import { THEME_OPTIONS } from '../useTheme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Rules read this whole list on every access check, so keep it small.
const MAX_SHARES = 50;

const SharingSection = ({
  user, onError, onViewShared, activeOwnerUid, sharedWithMe, loadingShared, onSignOut, banners,
  themePreference, onThemeChange, onExportCsv, onInsuranceList,
}) => {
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
      onError(`Failed to share: ${err.message}`);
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
              <Avatar name={user.displayName || user.email} size="lg" />
              <span className="hp-row-text">
                <span className="hp-row-title">{user.displayName || 'Signed in'}</span>
                <span className="hp-row-subtitle">{user.email}</span>
              </span>
            </div>
          </Group>

          <Group
            header="Shared with Me"
            footer="Inventories other people have shared with you. You can look, not change."
          >
            {loadingShared ? (
              <div className="hp-row hp-row-muted">Loading…</div>
            ) : sharedWithMe.length === 0 ? (
              <div className="hp-row hp-row-muted">Nobody has shared an inventory with you yet.</div>
            ) : (
              sharedWithMe.map(owner => {
                const viewing = activeOwnerUid === owner.uid;
                return (
                  <button
                    key={owner.uid}
                    type="button"
                    className="hp-row is-link"
                    onClick={() => onViewShared(owner)}
                    aria-current={viewing ? 'true' : undefined}
                  >
                    <Avatar name={owner.ownerName || owner.ownerEmail} />
                    <span className="hp-row-text">
                      <span className="hp-row-title">{owner.ownerName || owner.ownerEmail}</span>
                      {owner.ownerName && <span className="hp-row-subtitle">{owner.ownerEmail}</span>}
                    </span>
                    {viewing && <span className="hp-row-detail">Viewing</span>}
                    <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
                  </button>
                );
              })
            )}
          </Group>

          {onExportCsv && onInsuranceList && (
            <Group
              header="Your Data"
              footer="The spreadsheet has every item with its place, details, tags and notes. The insurance list prints things with a value, with photos and a total."
            >
              <button type="button" className="hp-row is-link" onClick={onInsuranceList}>
                <IconTile icon="fas fa-file-shield" tint="blue" size="sm" />
                <span className="hp-row-text"><span className="hp-row-title">Insurance List</span></span>
                <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
              </button>
              <button type="button" className="hp-row is-link" onClick={onExportCsv}>
                <IconTile icon="fas fa-file-csv" tint="green" size="sm" />
                <span className="hp-row-text">
                  <span className="hp-row-title">Export Spreadsheet</span>
                  <span className="hp-row-subtitle">CSV, opens in Excel, Numbers or Google Sheets</span>
                </span>
                <i className="fas fa-arrow-down hp-row-chevron" aria-hidden="true"></i>
              </button>
            </Group>
          )}

          <Group header="Appearance" footer="System follows your device’s light or dark setting.">
            <div className="hp-row hp-row-segmented">
              <Segmented
                label="Appearance"
                value={themePreference}
                onChange={onThemeChange}
                options={THEME_OPTIONS}
                labels="always"
                block
              />
            </div>
          </Group>

          <Group>
            <button type="button" className="hp-row is-link is-danger is-centered" onClick={onSignOut}>
              <span className="hp-row-title">Sign Out</span>
            </button>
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
            <form onSubmit={addEmail} className="hp-row hp-row-input">
              <i className="fas fa-user-plus hp-row-icon" aria-hidden="true"></i>
              <input
                type="email"
                className="hp-row-field"
                placeholder="their-google-account@example.com"
                aria-label="Email address to share with"
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={loadingMine}
              />
              <button
                type="submit"
                className="hp-btn is-plain"
                disabled={loadingMine || saving || !input.trim()}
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

          <ConnectedAgents onError={onError} />
        </div>
      </div>
    </div>
  );
};

export default SharingSection;
