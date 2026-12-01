import React, { useEffect, useRef, useState } from 'react';
import { parseQuantityPrefix, quantityOf } from '../itemFields';

/**
 * Small iOS-flavoured building blocks shared by every view: a navigation bar
 * whose large title collapses into the bar as you scroll, grouped list
 * sections, a sheet that slides up on phones and centres on wider screens, and
 * a segmented control.
 */

export const NavBar = ({ title, leading, trailing, children, large = true }) => {
  const sentinelRef = useRef(null);
  const [collapsed, setCollapsed] = useState(!large);

  useEffect(() => {
    if (!large || !sentinelRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting),
      // The sticky bar covers the top of the viewport; the title counts as
      // gone once it has slid underneath it.
      { threshold: 0, rootMargin: '-56px 0px 0px 0px' }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [large]);

  return (
    <>
      <div className={`hp-navbar${collapsed ? ' is-collapsed' : ''}`}>
        <div className="hp-navbar-side hp-navbar-leading">{leading}</div>
        <div className="hp-navbar-title" aria-hidden={large && !collapsed}>{title}</div>
        <div className="hp-navbar-side hp-navbar-trailing">{trailing}</div>
      </div>
      {large && (
        <div className="hp-largetitle-wrap">
          <h1 className="hp-largetitle">{title}</h1>
          <div ref={sentinelRef} className="hp-largetitle-sentinel" />
        </div>
      )}
      {children && <div className="hp-navbar-accessory">{children}</div>}
    </>
  );
};

// A location marked out of date carries "(OOD)" wherever its name heads a screen.
export const titleOf = (item) => (item ? `${item.name}${item.outOfDate ? ' (OOD)' : ''}` : '');

/**
 * One search rule for every list: name, notes, tags, who it is lent to, or id.
 * A query starting with # matches tags only, so tapping a tag finds exactly it.
 */
export const matchesQuery = (item, query) => {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const tags = (item.tags || []).map(t => t.toLowerCase());
  if (q.startsWith('#')) {
    const tag = q.slice(1);
    return tag ? tags.some(t => t === tag || t.startsWith(tag)) : tags.length > 0;
  }
  return item.name.toLowerCase().includes(q) ||
    (item.description && item.description.toLowerCase().includes(q)) ||
    tags.some(t => t.includes(q)) ||
    (item.lentTo && item.lentTo.toLowerCase().includes(q)) ||
    String(item.id).includes(q);
};

// "Camping, winter ,camping" -> ["Camping", "winter"]: trimmed, # dropped,
// duplicates removed regardless of case, first spelling kept.
export const parseTags = (text) => {
  const seen = new Set();
  const out = [];
  for (const raw of text.split(',')) {
    const tag = raw.trim().replace(/^#+/, '').slice(0, 40);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out.slice(0, 20);
};

export const MAX_LIST_ITEMS = 100;

// A list of things typed or dictated in one go, one item each. Lines when
// there is more than one line, otherwise commas, so "Gloves, wool" can stay
// one item by putting it on its own line. Bullets and numbering are dropped.
export const parseItemList = (text) => {
  const raw = String(text || '');
  const parts = raw.trim().includes('\n') ? raw.split(/\r?\n/) : raw.split(/[,;]/);
  return parts
    .map(p => p.trim().replace(/^([-*•·–]|\d+[.)])\s+/, '').replace(/\.$/, '').trim().slice(0, 100))
    .filter(Boolean)
    .map(p => p[0].toUpperCase() + p.slice(1))
    .slice(0, MAX_LIST_ITEMS);
};

// A list line by line, with any count turned into a quantity: "3 scarves"
// → { name: 'Scarves', quantity: 3 }.
export const parseItemEntries = (text) => parseItemList(text).map((line) => {
  const { name, quantity } = parseQuantityPrefix(line);
  return { name: name[0].toUpperCase() + name.slice(1), quantity };
});

// Secondary line for list rows: how many, notes, then tags, then who has it.
export const subtitleOf = (item) => [
  item.draft ? 'Photo item, to sort' : null,
  quantityOf(item) > 1 ? `×${quantityOf(item)}` : null,
  item.description,
  (item.tags || []).length > 0 ? item.tags.map(t => `#${t}`).join(' ') : null,
  item.lentTo ? `Lent to ${item.lentTo}` : null,
].filter(Boolean).join(' · ');

export const Switch =({ checked, onChange, label, disabled }) => (
  <input
    type="checkbox"
    role="switch"
    className="hp-switch"
    checked={!!checked}
    onChange={(e) => onChange(e.target.checked)}
    aria-label={label}
    disabled={disabled}
  />
);

export const BarButton =({ icon, label, onClick, title, disabled, prominent, ...rest }) => (
  <button
    type="button"
    className={`hp-barbtn${prominent ? ' is-prominent' : ''}${label ? '' : ' is-icon'}`}
    onClick={onClick}
    title={title || label}
    aria-label={title || label}
    disabled={disabled}
    {...rest}
  >
    {icon && <i className={icon} aria-hidden="true"></i>}
    {label && <span>{label}</span>}
  </button>
);

export const BackButton = ({ label, onClick }) => (
  <button type="button" className="hp-barbtn hp-backbtn" onClick={onClick} title={`Back to ${label}`}>
    <i className="fas fa-chevron-left" aria-hidden="true"></i>
    <span className="hp-backbtn-label">{label}</span>
  </button>
);

export const SearchField = ({ value, onChange, placeholder = 'Search' }) => (
  <label className="hp-search">
    <i className="fas fa-magnifying-glass" aria-hidden="true"></i>
    <input
      type="search"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.stopPropagation(); onChange(''); } }}
      aria-label={placeholder}
    />
    {value && (
      <button type="button" className="hp-search-clear" onClick={() => onChange('')} aria-label="Clear search">
        <i className="fas fa-circle-xmark" aria-hidden="true"></i>
      </button>
    )}
  </label>
);

export const Group = ({ header, footer, children, className = '' }) => (
  <section className={`hp-group ${className}`}>
    {header && <h2 className="hp-group-header">{header}</h2>}
    <div className="hp-group-body">{children}</div>
    {footer && <p className="hp-group-footer">{footer}</p>}
  </section>
);

// `labels`: 'auto' hides labels on phones, 'icons' always hides them, 'always' never does.
export const Segmented = ({ options, value, onChange, label, labels = 'auto', block = false }) => (
  <div
    className={`hp-segmented is-labels-${labels}${block ? ' is-block' : ''}`}
    role="radiogroup"
    aria-label={label}
  >
    {options.map(opt => (
      <button
        key={opt.value}
        type="button"
        role="radio"
        aria-checked={value === opt.value}
        className={value === opt.value ? 'is-active' : ''}
        onClick={() => onChange(opt.value)}
        title={opt.label}
      >
        {opt.icon && <i className={opt.icon} aria-hidden="true"></i>}
        <span className={opt.icon ? 'hp-segmented-label' : ''}>{opt.label}</span>
      </button>
    ))}
  </div>
);

// A coloured rounded square, the way iOS Settings marks each row.
const TINTS = ['blue', 'green', 'orange', 'purple', 'pink', 'teal', 'indigo', 'red'];
export const tintFor = (n) => TINTS[((n % TINTS.length) + TINTS.length) % TINTS.length];

export const IconTile = ({ icon, tint = 'blue', size = 'md' }) => (
  <span className={`hp-tile hp-tile-${tint} hp-tile-${size}`} aria-hidden="true">
    <i className={icon}></i>
  </span>
);

export const Avatar = ({ name, size = 'md', src }) => {
  const [failed, setFailed] = useState(null);
  if (src && failed !== src) {
    return (
      <img
        className={`hp-avatar hp-avatar-${size} is-photo`}
        src={src}
        alt=""
        // Google's picture addresses refuse requests that name another site.
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
      />
    );
  }
  const initials = (name || '?')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(s => s[0].toUpperCase())
    .join('');
  let hash = 0;
  for (const ch of name || '') hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return <span className={`hp-avatar hp-avatar-${size} hp-tile-${tintFor(hash)}`} aria-hidden="true">{initials || '?'}</span>;
};

/**
 * Bottom sheet on phones, centred card on wider screens. Escape and a click on
 * the dimmed backdrop both close it.
 */
export const Sheet = ({ open, onClose, title, leading, trailing, children, size = 'md' }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="hp-sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`hp-sheet hp-sheet-${size}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="hp-sheet-grabber" aria-hidden="true" />
        <div className="hp-sheet-bar">
          <div className="hp-navbar-side hp-navbar-leading">{leading}</div>
          <div className="hp-sheet-title">{title}</div>
          <div className="hp-navbar-side hp-navbar-trailing">{trailing}</div>
        </div>
        <div className="hp-sheet-body">{children}</div>
      </div>
    </div>
  );
};
