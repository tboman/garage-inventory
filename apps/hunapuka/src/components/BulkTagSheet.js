import React, { useEffect, useMemo, useState } from 'react';
import { Sheet, BarButton, parseTags } from './ui';

/**
 * What tagging several items at once does to each one: drops the removed
 * tags and adds the new ones, ignoring case. Returns only the items whose
 * tags change, as { id, fields } updates. Exported for tests.
 */
export function tagUpdates(items, add, remove) {
  const removing = new Set(remove.map(t => t.toLowerCase()));
  const out = [];
  for (const item of items) {
    const current = item.tags || [];
    const next = current.filter(t => !removing.has(t.toLowerCase()));
    const have = new Set(next.map(t => t.toLowerCase()));
    for (const t of add) {
      if (!have.has(t.toLowerCase())) {
        next.push(t);
        have.add(t.toLowerCase());
      }
    }
    if (JSON.stringify(next) !== JSON.stringify(current)) out.push({ id: item.id, fields: { tags: next.slice(0, 20) } });
  }
  return out;
}

/**
 * Tags for the items picked in Select mode: add tags to all of them, or take
 * off tags some of them have.
 */
const BulkTagSheet = ({ open, items, onApply, onClose }) => {
  const [text, setText] = useState('');
  const [removing, setRemoving] = useState(() => new Set());

  useEffect(() => {
    if (!open) return;
    setText('');
    setRemoving(new Set());
  }, [open]);

  // Tags already on the picked items, with how many have each.
  const present = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      for (const t of item.tags || []) {
        const key = t.toLowerCase();
        const entry = counts.get(key) || { tag: t, count: 0 };
        entry.count += 1;
        counts.set(key, entry);
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [items]);

  const add = parseTags(text);
  const updates = open ? tagUpdates(items, add, present.filter(p => removing.has(p.tag.toLowerCase())).map(p => p.tag)) : [];

  const toggle = (tag) => setRemoving(prev => {
    const next = new Set(prev);
    const key = tag.toLowerCase();
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const apply = (e) => {
    if (e) e.preventDefault();
    if (updates.length === 0) return;
    onApply(updates);
  };

  const n = items.length;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Tag ${n} Item${n === 1 ? '' : 's'}`}
      leading={<BarButton label="Cancel" onClick={onClose} />}
      trailing={<BarButton label="Save" prominent onClick={apply} disabled={updates.length === 0} />}
    >
      <form className="hp-form" onSubmit={apply}>
        <h2 className="hp-group-header hp-group-header-first">Add to All</h2>
        <div className="hp-group-body">
          <input
            className="hp-field"
            placeholder="Tags, separated by commas"
            aria-label="Tags to add, separated by commas"
            autoCapitalize="none"
            value={text}
            onChange={e => setText(e.target.value)}
            autoFocus
          />
        </div>

        {present.length > 0 && (
          <>
            <h2 className="hp-group-header">Already Tagged</h2>
            <div className="hp-group-body">
              {present.map(({ tag, count }) => {
                const off = removing.has(tag.toLowerCase());
                return (
                  <button
                    key={tag}
                    type="button"
                    className="hp-row is-link"
                    onClick={() => toggle(tag)}
                    aria-pressed={off}
                  >
                    <span className="hp-row-text">
                      <span className={`hp-row-title${off ? ' hp-strike' : ''}`}>#{tag}</span>
                      <span className="hp-row-subtitle">{count === n ? `On all ${n}` : `On ${count} of ${n}`}</span>
                    </span>
                    <span className={`hp-row-detail${off ? ' hp-row-danger' : ' hp-row-tint'}`}>{off ? 'Removing' : 'Remove'}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        <p className="hp-group-footer">
          {updates.length > 0
            ? `Changes the tags on ${updates.length} item${updates.length === 1 ? '' : 's'}.`
            : 'Type tags to add, or tap a tag to take it off.'}
        </p>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Sheet>
  );
};

export default BulkTagSheet;
