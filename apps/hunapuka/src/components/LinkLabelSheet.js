import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, BarButton, SearchField, Segmented, IconTile, tintFor, titleOf, matchesQuery, parseItemEntries } from './ui';
import { indentedOptions } from './NewItemSheet';
import { formatLabelCode } from '../labelCodes';

/**
 * Opened by scanning a blank label that is not on anything yet. Either name
 * the new box it is stuck on (and, while packing, list what goes in it), or
 * put it on something already in the inventory, such as a second side of a
 * box that already has a label.
 */
const LinkLabelSheet = ({ open, code, items, onCreate, onLink, onClose }) => {
  const [mode, setMode] = useState('new');
  const [name, setName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [contents, setContents] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setMode('new');
    setName('');
    setLocationId('');
    setContents('');
    setQuery('');
    setSaving(false);
    const t = setTimeout(() => nameRef.current && nameRef.current.focus(), 50);
    return () => clearTimeout(t);
  }, [open, code]);

  const options = useMemo(() => (open ? indentedOptions(items) : []), [open, items]);
  const names = parseItemEntries(contents);

  // Everything in outline order, for picking what the label is on.
  const outline = useMemo(() => {
    if (!open) return [];
    const out = [];
    const walk = (parentId, depth) => {
      items
        .filter(i => i.locationId === parentId)
        .sort((a, b) => a.order - b.order)
        .forEach(i => {
          out.push({ item: i, depth, count: items.filter(c => c.locationId === i.id).length });
          walk(i.id, depth + 1);
        });
    };
    walk(null, 0);
    return out;
  }, [open, items]);

  if (!code) return null;

  const q = query.trim();
  const shown = q ? outline.filter(o => matchesQuery(o.item, q)) : outline;

  const create = async (e) => {
    if (e) e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({ name: name.trim(), locationId: locationId || null, contents: names });
    } finally {
      setSaving(false);
    }
  };

  const link = async (id) => {
    if (saving) return;
    setSaving(true);
    try {
      await onLink(id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New Label"
      leading={<BarButton label="Cancel" onClick={onClose} />}
      trailing={mode === 'new'
        ? <BarButton label="Save" prominent onClick={create} disabled={!name.trim() || saving} />
        : null}
      size="lg"
    >
      <div className="hp-linklabel-intro">
        <IconTile icon="fas fa-qrcode" tint="indigo" />
        <p>
          Label <strong className="hp-mono">{formatLabelCode(code)}</strong> isn’t on anything yet.
          Say what it’s stuck on, and scanning it will open that from now on.
        </p>
      </div>

      <div className="hp-linklabel-mode">
        <Segmented
          label="What the label is on"
          labels="always"
          block
          value={mode}
          onChange={setMode}
          options={[
            { value: 'new', label: 'New Box', icon: 'fas fa-box' },
            { value: 'existing', label: 'Something I Have', icon: 'fas fa-list' },
          ]}
        />
      </div>

      {mode === 'new' ? (
        <form className="hp-form" onSubmit={create}>
          <div className="hp-group-body">
            <input
              ref={nameRef}
              className="hp-field"
              placeholder="Name, like Winter clothes"
              aria-label="Name"
              value={name}
              onChange={e => setName(e.target.value)}
              enterKeyHint="next"
            />
            <label className="hp-row hp-row-select">
              <span className="hp-row-title">Inside</span>
              <select value={locationId} onChange={e => setLocationId(e.target.value)} aria-label="Location">
                <option value="">Top level</option>
                {options.map(opt => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
              </select>
              <i className="fas fa-chevron-down hp-row-chevron" aria-hidden="true"></i>
            </label>
          </div>

          <h2 className="hp-group-header">What’s Inside</h2>
          <div className="hp-group-body">
            <textarea
              className="hp-field"
              placeholder="Winter jackets, gloves, 3 scarves…"
              aria-label="What’s inside, one item per line or separated by commas"
              rows={4}
              value={contents}
              onChange={e => setContents(e.target.value)}
            />
          </div>
          <p className="hp-group-footer">
            {names.length > 0
              ? `Adds ${names.length} item${names.length > 1 ? 's' : ''} inside it. `
              : 'Optional. '}
            One per line, or separated by commas. Your keyboard’s microphone works here too.
          </p>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      ) : (
        <>
          <div className="hp-move-search">
            <SearchField value={query} onChange={setQuery} placeholder="Find it" />
          </div>
          <div className="hp-group">
            <div className="hp-group-body">
              {shown.length === 0 && (
                <div className="hp-row hp-row-muted">
                  {q ? `Nothing called “${q}”.` : 'Nothing in your inventory yet.'}
                </div>
              )}
              {shown.map(({ item, depth, count }) => (
                <button
                  key={item.id}
                  type="button"
                  className="hp-row is-link"
                  style={q ? undefined : { paddingLeft: `calc(var(--hp-row-px) + ${depth * 18}px)` }}
                  onClick={() => link(item.id)}
                  disabled={saving}
                >
                  <IconTile icon={count > 0 ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(depth)} size="sm" />
                  <span className="hp-row-text">
                    <span className="hp-row-title">{titleOf(item)}</span>
                    {(item.labelCodes || []).length > 0 && (
                      <span className="hp-row-subtitle">
                        Has {item.labelCodes.length} label{item.labelCodes.length > 1 ? 's' : ''} already
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
};

export default LinkLabelSheet;
