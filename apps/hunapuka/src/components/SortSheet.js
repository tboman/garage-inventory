import React, { useEffect, useMemo, useRef, useState } from 'react';
import DriveImage, { getPhotoBlob } from './DriveImage';
import { suggestFromPhoto, suggestErrorMessage } from '../photoSuggest';
import { Sheet, BarButton, titleOf, parseTags } from './ui';

/**
 * Turns photo items into real items, one after another: look at the photo,
 * type a name (the automatic one is selected, so typing replaces it), notes
 * and tags, then Save & Next. Skip leaves one for later; Delete removes it and
 * its photo. Works through the unsorted items of one place.
 */
const SortSheet = ({ open, items, locationId, startId, updateItem, deleteItem, onClose }) => {
  const [currentId, setCurrentId] = useState(null);
  const [skipped, setSkipped] = useState(() => new Set());
  const [sorted, setSorted] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const nameRef = useRef(null);
  // Which item is on screen now, so a suggestion that returns late is dropped.
  const shownIdRef = useRef(null);
  // null, 'busy', or a message after a failed or empty suggestion.
  const [suggestState, setSuggestState] = useState(null);

  const place = locationId ? items.find(i => i.id === locationId) : null;

  const queue = useMemo(
    () => items.filter(i => i.draft && i.locationId === locationId).sort((a, b) => a.order - b.order),
    [items, locationId]
  );

  useEffect(() => {
    if (!open) return;
    setSkipped(new Set());
    setSorted(0);
    setCurrentId(startId || null);
  }, [open, startId]);

  // Fall forward to the next unsorted, unskipped item whenever the current one
  // is gone (saved, deleted) or was never set.
  const current = queue.find(i => i.id === currentId) || queue.find(i => !skipped.has(i.id)) || null;

  useEffect(() => {
    if (!current) return;
    setName(current.name);
    setDescription(current.description || '');
    setTagsText((current.tags || []).join(', '));
    setSuggestState(null);
    const t = setTimeout(() => {
      if (nameRef.current) {
        nameRef.current.focus();
        nameRef.current.select();
      }
    }, 60);
    return () => clearTimeout(t);
  }, [current && current.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextAfter = (id, alsoSkip = null) => {
    const idx = queue.findIndex(i => i.id === id);
    const ordered = [...queue.slice(idx + 1), ...queue.slice(0, Math.max(idx, 0))];
    const next = ordered.find(i => i.id !== id && !skipped.has(i.id) && i.id !== alsoSkip);
    setCurrentId(next ? next.id : null);
  };

  const save = (e) => {
    if (e) e.preventDefault();
    if (!current || !name.trim()) return;
    updateItem(current.id, {
      name: name.trim(),
      description: description.trim(),
      tags: parseTags(tagsText),
      draft: false,
    });
    setSorted(n => n + 1);
    nextAfter(current.id);
  };

  const skip = () => {
    if (!current) return;
    setSkipped(prev => new Set(prev).add(current.id));
    nextAfter(current.id, current.id);
  };

  const remove = () => {
    if (!current) return;
    if (!window.confirm(`Delete “${current.name}” and its photo?`)) return;
    deleteItem(current.id);
    nextAfter(current.id);
  };

  // Fills in what Cloud Vision sees: the name always (it was asked for), notes
  // only when empty, and its tags added to any already typed.
  const suggest = async () => {
    if (!current || !current.photos || !current.photos[0] || suggestState === 'busy') return;
    const forId = current.id;
    setSuggestState('busy');
    try {
      const blob = await getPhotoBlob(current.photos[0]);
      const s = await suggestFromPhoto(blob, place ? place.name : '');
      if (forId !== shownIdRef.current) return;
      if (!s.name) {
        setSuggestState('Nothing recognisable in this photo.');
        return;
      }
      setName(s.name);
      setDescription(d => d.trim() ? d : s.description);
      setTagsText(t => parseTags([t, ...s.tags].join(',')).join(', '));
      setSuggestState(null);
    } catch (err) {
      setSuggestState(err.code ? suggestErrorMessage(err) : err.message);
    }
  };

  shownIdRef.current = current ? current.id : null;

  const position = current ? queue.findIndex(i => i.id === current.id) + 1 : 0;
  const allDone = !current;
  const leftOver = queue.length;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={place ? `Sort ${titleOf(place)}` : 'Sort Photos'}
      leading={<BarButton label="Done" onClick={onClose} />}
      trailing={!allDone && <BarButton label="Save & Next" prominent onClick={save} disabled={!name.trim()} />}
      size="lg"
    >
      {allDone ? (
        <div className="hp-empty">
          <i className="fas fa-circle-check" aria-hidden="true"></i>
          <p className="hp-empty-title">{leftOver === 0 ? 'All Sorted' : 'Nothing Left This Round'}</p>
          <p>
            {sorted > 0 ? `${sorted} item${sorted > 1 ? 's' : ''} sorted. ` : ''}
            {leftOver > 0 ? `${leftOver} skipped photo item${leftOver > 1 ? 's are' : ' is'} still waiting.` : 'Every photo here has real details now.'}
          </p>
          <button type="button" className="hp-btn is-filled" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="hp-sort" onSubmit={save}>
          <div className="hp-sort-photo">
            {current.photos && current.photos[0] ? (
              <DriveImage src={current.photos[0]} alt={current.name} />
            ) : (
              <div className="hp-sort-nophoto">
                <i className="fas fa-image" aria-hidden="true"></i>
                <span>No photo</span>
              </div>
            )}
            <span className="hp-sort-count">{position} of {queue.length}</span>
          </div>

          <div className="hp-form">
            <div className="hp-group-body">
              <input
                ref={nameRef}
                className="hp-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                aria-label="Name"
                enterKeyHint="next"
              />
              <textarea
                className="hp-field"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes"
                aria-label="Notes"
                rows={2}
              />
              <input
                className="hp-field"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags, separated by commas"
                aria-label="Tags, separated by commas"
                autoCapitalize="none"
              />
            </div>
            {typeof suggestState === 'string' && suggestState !== 'busy' && (
              <p className="hp-sort-note" role="status">{suggestState}</p>
            )}
            <div className="hp-sort-actions">
              <button type="button" className="hp-btn is-plain is-danger" onClick={remove}>
                <i className="fas fa-trash" aria-hidden="true"></i> Delete
              </button>
              <span className="hp-sort-spacer" />
              {current.photos && current.photos[0] && (
                <button type="button" className="hp-btn" onClick={suggest} disabled={suggestState === 'busy'} title="Suggest a name from the photo with Google Cloud Vision">
                  <i className={suggestState === 'busy' ? 'fas fa-circle-notch fa-spin' : 'fas fa-wand-magic-sparkles'} aria-hidden="true"></i> Suggest
                </button>
              )}
              {queue.length > 1 && <button type="button" className="hp-btn" onClick={skip}>Skip</button>}
              <button type="submit" className="hp-btn is-filled" disabled={!name.trim()}>Save &amp; Next</button>
            </div>
          </div>
        </form>
      )}
    </Sheet>
  );
};

export default SortSheet;
