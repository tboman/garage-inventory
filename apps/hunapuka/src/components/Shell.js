import React from 'react';
import { Avatar, IconTile, tintFor } from './ui';
import { BRAND } from '../brands';

const TABS = [
  { view: 'browse', label: 'Browse', icon: 'fas fa-images' },
  { view: 'manage', label: 'Inventory', icon: 'fas fa-list-ul' },
  { view: 'sharing', label: 'Sharing', icon: 'fas fa-user-group' },
  { view: 'settings', label: 'Settings', icon: 'fas fa-gear' },
];
// Only moderators (moderationApi.js) see this one.
const OPERATIONS_TAB = { view: 'operations', label: 'Operations', icon: 'fas fa-screwdriver-wrench' };
const tabsFor = (moderator) => (moderator ? [...TABS, OPERATIONS_TAB] : TABS);

// Sections that are about the account, not whichever inventory is on screen.
const ACCOUNT_VIEWS = ['sharing', 'settings', 'operations'];

/** Bottom tab bar for phones. */
export const TabBar = ({ view, onSelect, sharedBadge, moderator = false }) => (
  <nav className="hp-tabbar" aria-label="Sections">
    {tabsFor(moderator).map(tab => (
      <button
        key={tab.view}
        type="button"
        className={`hp-tab${view === tab.view ? ' is-active' : ''}`}
        onClick={() => onSelect(tab.view)}
        aria-current={view === tab.view ? 'page' : undefined}
      >
        <span className="hp-tab-icon">
          <i className={tab.icon} aria-hidden="true"></i>
          {tab.view === 'sharing' && sharedBadge && <span className="hp-tab-dot" aria-hidden="true" />}
        </span>
        <span className="hp-tab-label">{tab.label}</span>
      </button>
    ))}
  </nav>
);

/**
 * Sidebar for tablets and desktops: the sections, the top-level places
 * in whatever inventory is on screen (one click to browse straight into one),
 * and the inventories other people have shared with you.
 */
export const Sidebar = ({
  view,
  onSelect,
  user,
  onSignOut,
  places,
  placesTitle,
  activePlaceId,
  onOpenPlace,
  sharedWithMe,
  activeOwner,
  onViewShared,
  onViewMine,
  moderator = false,
}) => (
  <aside className="hp-sidebar" aria-label="Navigation">
    <div className="hp-sidebar-brand">
      <img src={BRAND.icon} alt="" width="28" height="28" />
      <span>{BRAND.name}</span>
    </div>

    <div className="hp-sidebar-scroll">
      <div className="hp-sidebar-section">
        {tabsFor(moderator).map(tab => (
          <button
            key={tab.view}
            type="button"
            className={`hp-sidebar-item${view === tab.view && !(tab.view === 'browse' && activePlaceId) ? ' is-active' : ''}`}
            onClick={() => onSelect(tab.view)}
            aria-current={view === tab.view ? 'page' : undefined}
          >
            <i className={tab.icon} aria-hidden="true"></i>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {places.length > 0 && (
        <div className="hp-sidebar-section">
          <h2 className="hp-sidebar-heading">{placesTitle}</h2>
          {places.map((place, idx) => (
            <button
              key={place.id}
              type="button"
              className={`hp-sidebar-item${view === 'browse' && activePlaceId === place.id ? ' is-active' : ''}`}
              onClick={() => onOpenPlace(place.id)}
              title={place.name}
            >
              <IconTile icon="fas fa-box-open" tint={tintFor(idx)} size="xs" />
              <span>{place.name}</span>
              {place.count > 0 && <span className="hp-sidebar-count">{place.count}</span>}
            </button>
          ))}
        </div>
      )}

      {(sharedWithMe.length > 0 || activeOwner) && (
        <div className="hp-sidebar-section">
          <h2 className="hp-sidebar-heading">Inventories</h2>
          <button
            type="button"
            className={`hp-sidebar-item${!activeOwner && !ACCOUNT_VIEWS.includes(view) ? ' is-current-owner' : ''}`}
            onClick={onViewMine}
          >
            <Avatar name={user.displayName || user.email} src={user.photoURL} size="xs" />
            <span>My Inventory</span>
            {!activeOwner && <i className="fas fa-check hp-sidebar-check" aria-label="Showing"></i>}
          </button>
          {sharedWithMe.map(owner => (
            <button
              key={owner.uid}
              type="button"
              className={`hp-sidebar-item${activeOwner && activeOwner.uid === owner.uid ? ' is-current-owner' : ''}`}
              onClick={() => onViewShared(owner)}
              title={owner.ownerEmail}
            >
              <Avatar name={owner.ownerName || owner.ownerEmail} size="xs" />
              <span>{owner.ownerName || owner.ownerEmail}</span>
              {activeOwner && activeOwner.uid === owner.uid && (
                <i className="fas fa-check hp-sidebar-check" aria-label="Showing"></i>
              )}
            </button>
          ))}
        </div>
      )}
    </div>

    <div className="hp-sidebar-footer">
      <Avatar name={user.displayName || user.email} src={user.photoURL} size="sm" />
      <span className="hp-sidebar-user">
        <span>{user.displayName || 'Signed in'}</span>
        <span className="hp-secondary">{user.email}</span>
      </span>
      <button type="button" className="hp-rowbtn" onClick={onSignOut} title="Sign out" aria-label="Sign out">
        <i className="fas fa-arrow-right-from-bracket" aria-hidden="true"></i>
      </button>
    </div>
  </aside>
);
