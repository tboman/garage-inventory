import React, { useState } from 'react';
import DriveImage from './DriveImage';
import useSwipe from '../useSwipe';
import { titleOf } from './ui';

const DEFAULT_RATIO = 4 / 3;

/**
 * Fills the same frame a container's backdrop occupies, so moving between a
 * container and a leaf photo keeps one consistent picture size. Steps through
 * every photo in the current location, not just the item you opened — by the
 * arrow buttons, the arrow keys, or a sideways swipe or drag on the photo.
 */
const PhotoViewer = ({ entries, index, onStep, onClose, onOpenContainer }) => {
  const [ratio, setRatio] = useState(DEFAULT_RATIO);
  const many = entries.length > 1;
  const { dragX, handlers } = useSwipe(onStep, many);

  const entry = entries[index];
  if (!entry) return null;

  const { src, item } = entry;

  return (
    <div className="photo-viewer-wrap">
      <div
        className={`container-canvas photo-viewer${many ? ' photo-viewer-swipeable' : ''}`}
        style={{ '--ratio': ratio }}
        {...handlers}
      >
        <div
          className={`photo-viewer-slide${dragX ? ' photo-viewer-slide-dragging' : ''}`}
          style={{ transform: `translateX(${dragX}px)` }}
        >
          {src ? (
            <DriveImage
              src={src}
              alt={item.name}
              className="photo-viewer-img"
              draggable={false}
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.target;
                if (w && h) setRatio(w / h);
              }}
            />
          ) : (
            <div className="photo-viewer-empty">
              <i className="fas fa-box fa-2x"></i>
              <span className="small">No photo</span>
            </div>
          )}
        </div>

        <button
          className="hp-glassbtn photo-viewer-close"
          onClick={onClose}
          title="Close (Esc)"
        >
          <i className="fas fa-xmark"></i>
        </button>

        {many && (
          <>
            <button
              className="photo-viewer-nav photo-viewer-prev"
              onClick={() => onStep(-1)}
              title="Previous (left arrow)"
              aria-label="Previous photo"
            >
              <i className="fas fa-chevron-left"></i>
            </button>
            <button
              className="photo-viewer-nav photo-viewer-next"
              onClick={() => onStep(1)}
              title="Next (right arrow)"
              aria-label="Next photo"
            >
              <i className="fas fa-chevron-right"></i>
            </button>
          </>
        )}
      </div>

      <div className="photo-viewer-caption">
        <div className="photo-viewer-caption-text">
          <strong>{titleOf(item)}</strong>
          {item.description && <div className="hp-secondary">{item.description}</div>}
        </div>
        {item.childCount > 0 && (
          <button
            className="hp-btn is-tinted"
            onClick={() => onOpenContainer(item)}
          >
            Open <i className="fas fa-arrow-right"></i>
          </button>
        )}
        {many && (
          <span className="hp-pill">{index + 1} of {entries.length}</span>
        )}
      </div>
    </div>
  );
};

export default PhotoViewer;
