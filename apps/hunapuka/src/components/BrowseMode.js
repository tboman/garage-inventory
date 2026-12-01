import React, { useEffect, useMemo, useState } from 'react';
import ContainerCanvas from './ContainerCanvas';
import DriveImage from './DriveImage';
import PhotoViewer from './PhotoViewer';
import { resolvePlacements } from '../autoLayout';
import { NavBar, BackButton, SearchField, Segmented, IconTile, tintFor, titleOf, matchesQuery } from './ui';

const LAYOUT_KEY = 'hunapuka.browseLayout';

const readLayout = () => {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'canvas';
  } catch {
    return 'canvas';
  }
};

/**
 * Read-only graphical browser. One container at a time, shown either as its
 * own photo canvas with the contents pinned on it, or as a grid of cards that
 * uses the full width. Containers descend; leaves open a full-frame photo
 * viewer that steps through every photo in the location. Nothing in here
 * writes to Firestore.
 */
const BrowseMode = ({ items, at, onNavigate, canShowPhotos, photosNeedSignIn = false, rootTitle = 'Browse', banners }) => {
  const [query, setQuery] = useState('');
  const [highlightId, setHighlightId] = useState(null);
  // Index into `strip`, or null when the canvas or grid is showing.
  const [viewIndex, setViewIndex] = useState(null);
  const [layout, setLayoutState] = useState(readLayout);

  const setLayout = (next) => {
    setLayoutState(next);
    try { window.localStorage.setItem(LAYOUT_KEY, next); } catch { /* private mode */ }
  };

  const childCounts = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      if (item.locationId == null) continue;
      counts.set(item.locationId, (counts.get(item.locationId) || 0) + 1);
    }
    return counts;
  }, [items]);

  // An `at` pointing at a deleted item falls back to the top level.
  const container = at != null ? items.find(i => i.id === at) || null : null;
  const containerId = container ? container.id : null;

  const trail = useMemo(() => {
    const out = [];
    let id = containerId;
    while (id != null) {
      // eslint-disable-next-line no-loop-func
      const item = items.find(i => i.id === id);
      if (!item) break;
      out.unshift(item);
      id = item.locationId;
    }
    return out;
  }, [containerId, items]);

  const pins = useMemo(() => {
    const children = items
      .filter(i => i.locationId === containerId)
      .sort((a, b) => a.order - b.order)
      .map(i => ({ ...i, childCount: childCounts.get(i.id) || 0 }));
    return resolvePlacements(children);
  }, [items, containerId, childCounts]);

  // Photos are unreachable on a shared inventory (drive.file only covers files
  // this account made through this app) and with Drive disconnected. A canvas
  // of grey placeholders helps nobody, so those cases always get the grid.
  const anyPhotosHere = pins.some(p => (p.photos || []).length > 0);
  const canCanvas = canShowPhotos && anyPhotosHere;
  // Signed out of Google, your own photos still take their place as
  // placeholders that sign in when tapped. Shared photos never load.
  const showThumbs = canShowPhotos || photosNeedSignIn;
  const effectiveLayout = canCanvas ? layout : 'grid';

  const backdrop = container && container.photos && container.photos.length > 0
    ? container.photos[0]
    : null;

  // Every photo in this location, in sibling order. Items with no photo still
  // get an entry so arrowing left and right reaches everything that is here.
  const strip = useMemo(() => {
    const out = [];
    for (const item of pins) {
      const photos = item.photos || [];
      if (photos.length === 0) out.push({ src: null, item });
      else for (const src of photos) out.push({ src, item });
    }
    return out;
  }, [pins]);

  const go = (id, highlight = null) => {
    setHighlightId(highlight);
    setViewIndex(null);
    onNavigate(id);
  };

  const openItem = (item) => {
    if ((childCounts.get(item.id) || 0) > 0) {
      go(item.id);
      return;
    }
    if (!canShowPhotos) return;
    const idx = strip.findIndex(e => e.item.id === item.id);
    if (idx >= 0) setViewIndex(idx);
  };

  const step = (delta) => {
    setViewIndex(i => (i == null || strip.length === 0)
      ? i
      : (i + delta + strip.length) % strip.length);
  };

  useEffect(() => {
    const onKey = (e) => {
      // Let the search field keep its own arrow and escape handling.
      if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;

      if (e.key === 'Escape') {
        if (viewIndex != null) setViewIndex(null);
        else if (container) onNavigate(container.locationId);
        return;
      }
      if (viewIndex == null || strip.length === 0) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewIndex(i => (i - 1 + strip.length) % strip.length);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewIndex(i => (i + 1) % strip.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewIndex, container, strip.length, onNavigate]);

  const pathOf = (item) => {
    const names = [];
    let id = item.locationId;
    while (id != null) {
      // eslint-disable-next-line no-loop-func
      const parent = items.find(i => i.id === id);
      if (!parent) break;
      names.unshift(titleOf(parent));
      id = parent.locationId;
    }
    return names;
  };

  const q = query.trim();
  const results = q ? items.filter(item => matchesQuery(item, q)) : [];

  const parent = trail.length > 1 ? trail[trail.length - 2] : null;
  const depth = trail.length;

  return (
    <div className="browse-mode">
      <NavBar
        title={container ? titleOf(container) : rootTitle}
        leading={container && (
          <BackButton label={parent ? titleOf(parent) : rootTitle} onClick={() => go(container.locationId)} />
        )}
        trailing={canCanvas && !q && (
          <Segmented
            label="Layout"
            value={effectiveLayout}
            onChange={(v) => { setViewIndex(null); setLayout(v); }}
            options={[
              { value: 'canvas', label: 'Canvas', icon: 'fas fa-image' },
              { value: 'grid', label: 'Grid', icon: 'fas fa-table-cells' },
            ]}
          />
        )}
      >
        <div className="hp-browse-accessory">
          <SearchField value={query} onChange={setQuery} placeholder="Find anything" />
        </div>
        {trail.length > 0 && !q && (
          <nav className="hp-pathbar" aria-label="Path">
            <button type="button" onClick={() => go(null)}>
              <i className="fas fa-house" aria-hidden="true"></i>
              <span className="hp-visually-hidden">{rootTitle}</span>
            </button>
            {trail.map((item, idx) => (
              <React.Fragment key={item.id}>
                <i className="fas fa-chevron-right hp-pathbar-sep" aria-hidden="true"></i>
                {idx === trail.length - 1 && viewIndex == null ? (
                  <span className="is-current" aria-current="page">{titleOf(item)}</span>
                ) : (
                  <button type="button" onClick={() => go(item.id)}>{titleOf(item)}</button>
                )}
              </React.Fragment>
            ))}
            {viewIndex != null && strip[viewIndex] && (
              <>
                <i className="fas fa-chevron-right hp-pathbar-sep" aria-hidden="true"></i>
                <span className="is-current" aria-current="page">{titleOf(strip[viewIndex].item)}</span>
              </>
            )}
          </nav>
        )}
      </NavBar>

      {banners}

      <div className="hp-browse">
        {q ? (
          results.length === 0 ? (
            <div className="hp-empty">
              <i className="fas fa-magnifying-glass" aria-hidden="true"></i>
              <p className="hp-empty-title">No Results for “{query.trim()}”</p>
            </div>
          ) : (
            <div className="hp-group-body">
              {results.map(item => {
                const path = pathOf(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="hp-row is-link"
                    onClick={() => {
                      setQuery('');
                      go(item.locationId, item.id);
                    }}
                  >
                    {showThumbs && item.photos && item.photos.length > 0 ? (
                      <span className="hp-thumb"><DriveImage src={item.photos[0]} alt="" /></span>
                    ) : (
                      <IconTile icon={childCounts.get(item.id) ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(path.length)} size="sm" />
                    )}
                    <span className="hp-row-text">
                      <span className="hp-row-title">{titleOf(item)}</span>
                      <span className="hp-row-subtitle">{path.length > 0 ? path.join(' › ') : 'Top level'}</span>
                    </span>
                    <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <>
            {container && container.description && viewIndex == null && (
              <p className="hp-browse-desc">{container.description}</p>
            )}

            {viewIndex != null && canShowPhotos ? (
              <PhotoViewer
                entries={strip}
                index={viewIndex}
                onStep={step}
                onClose={() => setViewIndex(null)}
                onOpenContainer={(item) => go(item.id)}
              />
            ) : pins.length === 0 ? (
              <div className="hp-empty">
                <i className="fas fa-box-open" aria-hidden="true"></i>
                <p className="hp-empty-title">Nothing In Here Yet</p>
              </div>
            ) : effectiveLayout === 'canvas' ? (
              <ContainerCanvas
                backdrop={backdrop}
                pins={pins}
                highlightId={highlightId}
                onPinClick={openItem}
                hint="Nothing in here yet"
              />
            ) : (
              <ul className={`hp-grid${showThumbs ? '' : ' is-compact'}`}>
                {pins.map(item => {
                  const isContainer = item.childCount > 0;
                  const photo = showThumbs && item.photos && item.photos.length > 0 ? item.photos[0] : null;
                  const clickable = isContainer || canShowPhotos;
                  const Card = clickable ? 'button' : 'div';
                  return (
                    <li key={item.id}>
                      <Card
                        className={`hp-card${highlightId === item.id ? ' is-highlight' : ''}${clickable ? ' is-link' : ''}${item.draft ? ' is-draft' : ''}`}
                        {...(clickable ? { type: 'button', onClick: () => openItem(item) } : {})}
                      >
                        <span className="hp-card-media">
                          {photo ? (
                            <DriveImage src={photo} alt="" />
                          ) : (
                            <IconTile icon={isContainer ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(depth)} size={showThumbs ? 'xl' : 'md'} />
                          )}
                          {photo && isContainer && <span className="hp-card-badge">{item.childCount}</span>}
                        </span>
                        <span className="hp-card-body">
                          <span className="hp-card-title">{titleOf(item)}</span>
                          <span className="hp-card-sub">
                            {item.draft
                              ? 'Photo item'
                              : item.lentTo
                              ? `Lent to ${item.lentTo}`
                              : isContainer
                              ? `${item.childCount} item${item.childCount > 1 ? 's' : ''}`
                              : item.description || ((item.photos || []).length > 0 ? `${item.photos.length} photo${item.photos.length > 1 ? 's' : ''}` : '')}
                          </span>
                        </span>
                        {isContainer && !photo && <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default BrowseMode;
