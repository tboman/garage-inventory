import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, BarButton, titleOf, parseTags } from './ui';

const indentedOptions = (items, parentId = null, indent = 0) => {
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
 * New item form, opened from the + button. `defaultLocationId` is whatever is
 * selected, so adding into the box you are looking at needs no picking.
 */
const NewItemSheet = ({ open, onClose, items, defaultLocationId, onAdd }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [locationId, setLocationId] = useState('');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setTagsText('');
    setLocationId(defaultLocationId || '');
    // Wait for the sheet to mount before focusing, or iOS will not raise the keyboard.
    const t = setTimeout(() => nameRef.current && nameRef.current.focus(), 50);
    return () => clearTimeout(t);
  }, [open, defaultLocationId]);

  const options = useMemo(() => (open ? indentedOptions(items) : []), [open, items]);

  const submit = async (e) => {
    if (e) e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onAdd({ name: trimmed, locationId: locationId || null, description: description.trim(), tags: parseTags(tagsText) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New Item"
      leading={<BarButton label="Cancel" onClick={onClose} />}
      trailing={<BarButton label="Add" prominent onClick={submit} disabled={!name.trim() || saving} />}
    >
      <form className="hp-form" onSubmit={submit}>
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
            rows={3}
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

        <h2 className="hp-group-header">Location</h2>
        <div className="hp-group-body">
          <label className="hp-row hp-row-select">
            <span className="hp-row-title">Inside</span>
            <select value={locationId} onChange={e => setLocationId(e.target.value)} aria-label="Location">
              <option value="">Top level</option>
              {options.map(opt => (
                <option key={opt.id} value={opt.id}>{opt.name}</option>
              ))}
            </select>
            <i className="fas fa-chevron-down hp-row-chevron" aria-hidden="true"></i>
          </label>
        </div>
        <p className="hp-group-footer">New items go to the top of their location. You can drag them anywhere in the outline later.</p>
        {/* Lets Enter submit from the name field. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Sheet>
  );
};

export default NewItemSheet;
