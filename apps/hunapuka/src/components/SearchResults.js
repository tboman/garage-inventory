import React from 'react';
import { IconTile, tintFor, titleOf, subtitleOf } from './ui';
import { pathOf } from './ItemInspector';

const SearchResults = ({ results, allItems, onSelect }) => {
  if (results.length === 0) {
    return (
      <div className="hp-empty">
        <i className="fas fa-magnifying-glass" aria-hidden="true"></i>
        <p className="hp-empty-title">No Results</p>
        <p>Check the spelling or try a different word.</p>
      </div>
    );
  }

  return (
    <div className="hp-group-body">
      {results.map(item => {
        const trail = pathOf(item, allItems);
        const hasChildren = allItems.some(i => i.locationId === item.id);
        return (
          <button key={item.id} type="button" className="hp-row is-link" onClick={() => onSelect(item)}>
            <IconTile icon={hasChildren ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(trail.length)} size="sm" />
            <span className="hp-row-text">
              <span className="hp-row-title">{titleOf(item)}</span>
              <span className="hp-row-subtitle">
                {trail.length > 0 ? trail.map(titleOf).join(' › ') : 'Top level'}
                {subtitleOf(item) ? ` · ${subtitleOf(item)}` : ''}
              </span>
            </span>
            {(item.photos || []).length > 0 && (
              <span className="hp-row-detail"><i className="fas fa-camera" aria-hidden="true"></i> {item.photos.length}</span>
            )}
            <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
          </button>
        );
      })}
    </div>
  );
};

export default SearchResults;
