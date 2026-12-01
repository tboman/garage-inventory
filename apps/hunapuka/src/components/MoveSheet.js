import React, { useEffect, useMemo, useState } from 'react';
import { Sheet, BarButton, SearchField, IconTile, tintFor, titleOf } from './ui';

/**
 * Pick a new place for an item. Drag and drop needs a mouse, so this is how
 * things move on a phone (and a quicker way on a big tree anywhere). The item
 * itself and everything inside it are left out, since nothing can go inside
 * its own contents.
 */
const MoveSheet = ({ open, item, items, onMove, onClose, movingIds = null, onMoveMany }) => {
  const [query, setQuery] = useState('');
  const many = !!(movingIds && movingIds.length > 0);
  const rootsKey = many ? movingIds.join(',') : item ? item.id : '';

  useEffect(() => { if (open) setQuery(''); }, [open]);

  const blocked = useMemo(() => {
    const out = new Set();
    if (!rootsKey) return out;
    const stack = rootsKey.split(',');
    while (stack.length) {
      const id = stack.pop();
      out.add(id);
      for (const i of items) if (i.locationId === id) stack.push(i.id);
    }
    return out;
  }, [rootsKey, items]);

  // Every eligible place in outline order, with its depth for indenting.
  const places = useMemo(() => {
    if (!open || !rootsKey) return [];
    const childCount = new Map();
    for (const i of items) {
      if (i.locationId != null) childCount.set(i.locationId, (childCount.get(i.locationId) || 0) + 1);
    }
    const out = [];
    const walk = (parentId, depth, trail) => {
      items
        .filter(i => i.locationId === parentId && !blocked.has(i.id))
        .sort((a, b) => a.order - b.order)
        .forEach(i => {
          out.push({ item: i, depth, trail, count: childCount.get(i.id) || 0 });
          walk(i.id, depth + 1, [...trail, titleOf(i)]);
        });
    };
    walk(null, 0, []);
    return out;
  }, [open, rootsKey, items, blocked]);

  if (!rootsKey) return null;

  // Where everything being moved is now, when that is one place; otherwise undefined.
  const moving = many ? items.filter(i => movingIds.includes(i.id)) : [item];
  const here = moving.length > 0 && moving.every(i => i.locationId === moving[0].locationId)
    ? moving[0].locationId
    : undefined;

  const q = query.trim().toLowerCase();
  const shown = q ? places.filter(p => p.item.name.toLowerCase().includes(q)) : places;

  const choose = (targetId) => {
    if (many) onMoveMany(movingIds, targetId);
    else if (targetId !== item.locationId) onMove(item.id, targetId);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={many ? `Move ${movingIds.length} Item${movingIds.length === 1 ? '' : 's'}` : `Move ${titleOf(item)}`}
      leading={<BarButton label="Cancel" onClick={onClose} />}
      size="lg"
    >
      <div className="hp-move-search">
        <SearchField value={query} onChange={setQuery} placeholder="Find a place" />
      </div>
      <div className="hp-group">
        <div className="hp-group-body">
          {!q && (
            <button type="button" className="hp-row is-link" onClick={() => choose(null)}>
              <IconTile icon="fas fa-house" tint="blue" size="sm" />
              <span className="hp-row-text"><span className="hp-row-title">Top Level</span></span>
              {here === null && <i className="fas fa-check hp-move-check" aria-label="Current place"></i>}
            </button>
          )}
          {shown.length === 0 && q && <div className="hp-row hp-row-muted">No place called “{query.trim()}”.</div>}
          {shown.map(({ item: place, depth, trail, count }) => (
            <button
              key={place.id}
              type="button"
              className="hp-row is-link"
              style={q ? undefined : { paddingLeft: `calc(var(--hp-row-px) + ${depth * 18}px)` }}
              onClick={() => choose(place.id)}
            >
              <IconTile icon={count > 0 ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(depth)} size="sm" />
              <span className="hp-row-text">
                <span className="hp-row-title">{titleOf(place)}</span>
                {q && <span className="hp-row-subtitle">{trail.length ? trail.join(' › ') : 'Top level'}</span>}
              </span>
              {here === place.id && <i className="fas fa-check hp-move-check" aria-label="Current place"></i>}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
};

export default MoveSheet;
