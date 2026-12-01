import React, { useEffect, useState } from 'react';
import { removePhotoFromItem } from '../api';
import DriveImage from './DriveImage';
import useSwipe from '../useSwipe';

const PhotoGallery = ({ item, onPhotoRemoved, onError, onSplit }) => {
  // Index into `photos` of the enlarged one, or null when the lightbox is shut.
  const [enlarged, setEnlarged] = useState(null);

  const photos = item.photos || [];
  const count = photos.length;
  const open = enlarged != null && enlarged < count;
  const many = count > 1;

  const step = (delta) => {
    setEnlarged(i => (i == null || count === 0) ? i : (i + delta + count) % count);
  };

  const { dragX, moved, handlers } = useSwipe(step, open && many);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setEnlarged(null);
      else if (count > 1 && e.key === 'ArrowLeft') setEnlarged(i => (i - 1 + count) % count);
      else if (count > 1 && e.key === 'ArrowRight') setEnlarged(i => (i + 1) % count);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // Capture, so an inspector sheet underneath does not also close on Escape.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, count]);

  // A different item reuses this component; never show its photo by index.
  useEffect(() => { setEnlarged(null); }, [item.id]);

  if (count === 0) return null;

  const handleDelete = async (photoPath) => {
    try {
      await removePhotoFromItem(item.id, photos, photoPath);
      onPhotoRemoved(item.id, photoPath);
      setEnlarged(null);
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <div className={`hp-photos${count === 1 ? ' is-single' : ''}`}>
      {photos.map((photo, idx) => (
        <div key={photo} className="hp-photo">
          <button type="button" className="hp-photo-open" onClick={() => setEnlarged(idx)} aria-label={`Open photo ${idx + 1}`}>
            <DriveImage src={photo} alt={`${item.name} ${idx + 1}`} />
          </button>
          {onPhotoRemoved && (
            <button
              type="button"
              className="hp-photo-delete"
              onClick={() => handleDelete(photo)}
              title="Remove photo"
              aria-label={`Remove photo ${idx + 1}`}
            >
              <i className="fas fa-xmark" aria-hidden="true"></i>
            </button>
          )}
        </div>
      ))}

      {open && (
        <div
          className="photo-lightbox"
          // The click that ends a swipe must not also close the lightbox.
          onClick={() => { if (!moved.current) setEnlarged(null); }}
          {...handlers}
        >
          <div
            className={`photo-lightbox-content${dragX ? ' photo-lightbox-dragging' : ''}`}
            style={{ transform: `translateX(${dragX}px)` }}
            onClick={e => e.stopPropagation()}
          >
            <DriveImage
              src={photos[enlarged]}
              alt={`${item.name} ${enlarged + 1}`}
              draggable={false}
            />
          </div>

          <div className="photo-lightbox-toolbar" onClick={e => e.stopPropagation()}>
            {onPhotoRemoved ? (
              <button type="button" className="hp-glassbtn is-danger" onClick={() => handleDelete(photos[enlarged])} title="Remove photo">
                <i className="fas fa-trash" aria-hidden="true"></i>
              </button>
            ) : <span className="photo-lightbox-spacer" aria-hidden="true" />}
            <span className="photo-lightbox-mid">
              {many && <span className="photo-lightbox-count">{enlarged + 1} of {count}</span>}
              {onSplit && !item.draft && (
                <button
                  type="button"
                  className="hp-glasspill"
                  onClick={() => { const path = photos[enlarged]; setEnlarged(null); onSplit(path); }}
                  title="Move this photo into a new photo item inside"
                >
                  <i className="fas fa-square-plus" aria-hidden="true"></i> Make Item
                </button>
              )}
            </span>
            {/* Keeps the middle centred now that Close sits at the top. */}
            <span className="photo-lightbox-spacer" aria-hidden="true" />
          </div>

          <button
            type="button"
            className="hp-glassbtn photo-lightbox-close"
            onClick={(e) => { e.stopPropagation(); setEnlarged(null); }}
            title="Close (Esc)"
            aria-label="Close photo"
          >
            <i className="fas fa-xmark" aria-hidden="true"></i>
          </button>

          {many && (
            <>
              <button
                className="photo-viewer-nav photo-viewer-prev"
                onClick={(e) => { e.stopPropagation(); step(-1); }}
                title="Previous (left arrow, or swipe right)"
                aria-label="Previous photo"
              >
                <i className="fas fa-chevron-left"></i>
              </button>
              <button
                className="photo-viewer-nav photo-viewer-next"
                onClick={(e) => { e.stopPropagation(); step(1); }}
                title="Next (right arrow, or swipe left)"
                aria-label="Next photo"
              >
                <i className="fas fa-chevron-right"></i>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default PhotoGallery;
