import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, BarButton, Switch, IconTile, Segmented, titleOf, parseTags, parseItemEntries } from './ui';
import { autoNameEnabled, setAutoNameEnabled } from '../photoSuggest';

export const indentedOptions = (items, parentId = null, indent = 0) => {
  const out = [];
  items
    .filter(item => item.locationId === parentId)
    .sort((a, b) => a.order - b.order)
    .forEach(item => {
      out.push({ id: item.id, name: ' '.repeat(indent) + titleOf(item) });
      out.push(...indentedOptions(items, item.id, indent + 1));
    });
  return out;
};

/**
 * Adding things. Two ways, into one chosen place:
 * - Quick photos: every photo becomes a photo item with an automatic name, to
 *   be given real details later. The sheet stays open so you can keep going.
 * - With details: a name, notes and tags typed now.
 * - A list: many names typed or dictated at once, one item each, when
 *   `onAddList` is given.
 * `photoFirst` leads with the camera (phones, and "Snap Inside"); otherwise the
 * name field leads and takes focus. `startAsList` opens on the list ("Add List").
 */
const NewItemSheet = ({
  open, onClose, items, defaultLocationId, onAdd, onAddList, onAddPhotos, photoFirst = false, startAsList = false,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [locationId, setLocationId] = useState('');
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(0);
  const [progress, setProgress] = useState(null); // { done, total } while uploading
  const [autoName, setAutoName] = useState(autoNameEnabled);
  const [listMode, setListMode] = useState(false);
  const [listText, setListText] = useState('');
  const nameRef = useRef(null);
  const listRef = useRef(null);
  const cameraRef = useRef(null);
  const libraryRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setName('');
    setDescription('');
    setTagsText('');
    setListText('');
    setAdded(0);
    setProgress(null);
    setLocationId(defaultLocationId || '');
    if (startAsList) setListMode(true);
    if (photoFirst) return undefined;
    // Wait for the sheet to mount before focusing, or iOS will not raise the keyboard.
    const t = setTimeout(() => {
      const field = (listMode || startAsList) && onAddList ? listRef.current : nameRef.current;
      if (field) field.focus();
    }, 50);
    return () => clearTimeout(t);
    // listMode is read only when the sheet opens, not each time it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultLocationId, photoFirst, startAsList]);

  const options = useMemo(() => (open ? indentedOptions(items) : []), [open, items]);
  const place = locationId ? items.find(i => i.id === locationId) : null;
  const uploading = progress !== null;
  const asList = listMode && !!onAddList;
  const listNames = asList ? parseItemEntries(listText) : [];
  const canAdd = asList ? listNames.length > 0 : !!name.trim();

  const switchMode = (mode) => {
    setListMode(mode === 'list');
    setTimeout(() => {
      const field = mode === 'list' ? listRef.current : nameRef.current;
      if (field) field.focus();
    }, 0);
  };

  const submit = async (e) => {
    if (e) e.preventDefault();
    if (asList) {
      if (listNames.length === 0 || saving) return;
      setSaving(true);
      try {
        await onAddList(listNames, locationId || null, { tags: parseTags(tagsText) });
      } finally {
        setSaving(false);
      }
      return;
    }
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onAdd({ name: trimmed, locationId: locationId || null, description: description.trim(), tags: parseTags(tagsText) });
    } finally {
      setSaving(false);
    }
  };

  const takePhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const created = await onAddPhotos(files, locationId || null, (done, total) => setProgress({ done, total }));
    setProgress(null);
    setAdded(n => n + created.length);
  };

  const photos = (
    <>
      <h2 className="hp-group-header">Quick Photos</h2>
      <div className="hp-group-body">
        <div className="hp-snap">
          <button type="button" className="hp-snap-btn is-primary" onClick={() => cameraRef.current?.click()} disabled={uploading}>
            <i className="fas fa-camera" aria-hidden="true"></i>
            <span>{added > 0 ? 'Take Another' : 'Take Photo'}</span>
          </button>
          <button type="button" className="hp-snap-btn" onClick={() => libraryRef.current?.click()} disabled={uploading}>
            <i className="fas fa-images" aria-hidden="true"></i>
            <span>Choose Photos</span>
          </button>
        </div>
        {(uploading || added > 0) && (
          <div className="hp-row hp-row-muted" aria-live="polite">
            {uploading ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                <span>Adding photo {Math.min(progress.done + 1, progress.total)} of {progress.total}…</span>
              </>
            ) : (
              <>
                <i className="fas fa-circle-check hp-snap-done" aria-hidden="true"></i>
                <span>{added} photo item{added > 1 ? 's' : ''} added to {place ? titleOf(place) : 'the top level'}</span>
              </>
            )}
          </div>
        )}
        <label className="hp-row">
          <IconTile icon="fas fa-wand-magic-sparkles" tint="purple" size="sm" />
          <span className="hp-row-text"><span className="hp-row-title">Suggest Names</span></span>
          <Switch
            checked={autoName}
            onChange={(on) => { setAutoName(on); setAutoNameEnabled(on); }}
            label="Suggest names from photos"
          />
        </label>
      </div>
      <p className="hp-group-footer">
        Each photo becomes a photo item you can give real details later.{' '}
        {autoName
          ? 'A small copy is sent to Google Cloud Vision to suggest a name, tags and any printed text; Google does not keep it or train on it. The original stays only in your Drive.'
          : `Names are like “${place ? place.name : 'Photo'} photo 1”.`}
      </p>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={takePhotos} hidden />
      <input ref={libraryRef} type="file" accept="image/*" multiple onChange={takePhotos} hidden />
    </>
  );

  const modePicker = onAddList && (
    <div className="hp-newitem-mode">
      <Segmented
        label="Add one item or a list"
        labels="always"
        block
        value={asList ? 'list' : 'one'}
        onChange={switchMode}
        options={[
          { value: 'one', label: 'One Item' },
          { value: 'list', label: 'A List' },
        ]}
      />
    </div>
  );

  const list = (
    <>
      <div className="hp-group-body">
        <textarea
          ref={listRef}
          className="hp-field"
          placeholder="Winter jackets, gloves, 3 scarves…"
          aria-label="Items, one per line or separated by commas"
          rows={photoFirst ? 4 : 6}
          value={listText}
          onChange={e => setListText(e.target.value)}
        />
        <input
          className="hp-field"
          placeholder="Tags for all of them, separated by commas"
          aria-label="Tags for all of them, separated by commas"
          autoCapitalize="none"
          value={tagsText}
          onChange={e => setTagsText(e.target.value)}
        />
      </div>
      <p className="hp-group-footer">
        {listNames.length > 0
          ? `Adds ${listNames.length} item${listNames.length > 1 ? 's' : ''} to ${place ? titleOf(place) : 'the top level'}. `
          : ''}
        One per line, or separated by commas. Your keyboard’s microphone works here too.
      </p>
    </>
  );

  const details = asList ? (
    <>
      <h2 className="hp-group-header">{photoFirst ? 'Or Type a List' : 'Items'}</h2>
      {modePicker}
      {list}
    </>
  ) : (
    <>
      <h2 className="hp-group-header">{photoFirst ? 'Or Add With Details' : 'Details'}</h2>
      {modePicker}
      <div className="hp-group-body">
        <input
          ref={nameRef}
          className="hp-field"
          placeholder="Name"
          aria-label="Name"
          value={name}
          onChange={e => setName(e.target.value)}
          enterKeyHint="done"
        />
        <textarea
          className="hp-field"
          placeholder="Notes"
          aria-label="Notes"
          rows={photoFirst ? 2 : 3}
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
        <input
          className="hp-field"
          placeholder="Tags, separated by commas"
          aria-label="Tags, separated by commas"
          autoCapitalize="none"
          value={tagsText}
          onChange={e => setTagsText(e.target.value)}
        />
      </div>
    </>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={photoFirst ? 'Add Things' : asList ? 'New Items' : 'New Item'}
      leading={<BarButton label={added > 0 ? 'Done' : 'Cancel'} onClick={onClose} disabled={uploading} />}
      trailing={(
        <BarButton
          label={asList && listNames.length > 0 ? `Add ${listNames.length}` : 'Add'}
          prominent
          onClick={submit}
          disabled={!canAdd || saving}
        />
      )}
    >
      <form className="hp-form" onSubmit={submit}>
        <h2 className="hp-group-header hp-group-header-first">Location</h2>
        <div className="hp-group-body">
          <label className="hp-row hp-row-select">
            <span className="hp-row-title">Inside</span>
            <select value={locationId} onChange={e => setLocationId(e.target.value)} aria-label="Location" disabled={uploading}>
              <option value="">Top level</option>
              {options.map(opt => (
                <option key={opt.id} value={opt.id}>{opt.name}</option>
              ))}
            </select>
            <i className="fas fa-chevron-down hp-row-chevron" aria-hidden="true"></i>
          </label>
        </div>

        {photoFirst ? <>{photos}{details}</> : <>{details}{photos}</>}

        {/* Lets Enter submit from the name field. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Sheet>
  );
};

export default NewItemSheet;
