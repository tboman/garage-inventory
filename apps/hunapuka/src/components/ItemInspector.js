import React, { useEffect, useRef, useState } from 'react';
import PhotoGallery from './PhotoGallery';
import DriveImage from './DriveImage';
import PhotoUpload from './PhotoUpload';
import { Group, IconTile, Switch, tintFor, titleOf, parseTags, subtitleOf } from './ui';
import {
  formatMoney, formatDay, hasValue, quantityOf, totalValueOf, valueInside, warrantyDaysLeft, warrantyText,
  detailFields, changedDetails, cleanDate,
} from '../itemFields';

// One labelled field in the edit form, the way iOS Settings lays them out.
const FieldRow = ({ label, children }) => (
  <label className="hp-row hp-row-labeled">
    <span className="hp-row-title">{label}</span>
    {children}
  </label>
);

// The insurance details, read only: only the ones recorded, plus what the
// things inside are worth.
const DetailsGroup = ({ item, insideValue, onEdit }) => {
  const rows = [];
  const qty = quantityOf(item);
  if (qty > 1) rows.push(['Quantity', String(qty)]);
  if (hasValue(item)) {
    rows.push([qty > 1 ? 'Value Each' : 'Value', formatMoney(item.value)]);
    if (qty > 1) rows.push(['Total Value', formatMoney(totalValueOf(item))]);
  }
  if (cleanDate(item.purchasedOn)) rows.push(['Purchased', formatDay(item.purchasedOn)]);
  if (item.serial) rows.push(['Serial Number', item.serial, 'hp-mono']);
  const warranty = warrantyText(item);
  if (warranty) {
    const days = warrantyDaysLeft(item);
    rows.push(['Warranty', warranty, days < 0 ? 'is-muted' : days <= 60 ? 'is-warn' : '']);
  }
  if (insideValue > 0) rows.push(['Value of What’s Inside', formatMoney(insideValue)]);

  return (
    <Group header="Details" footer={rows.length === 0 ? 'For insurance, and for knowing what you have.' : null}>
      {rows.map(([label, value, cls]) => (
        <div key={label} className="hp-row">
          <span className="hp-row-text"><span className="hp-row-title">{label}</span></span>
          <span className={`hp-row-detail hp-row-value${cls ? ` ${cls}` : ''}`}>{value}</span>
        </div>
      ))}
      <button type="button" className="hp-row is-link" onClick={onEdit}>
        <span className="hp-row-text">
          <span className="hp-row-title hp-row-tint">
            {rows.length === 0 || (rows.length === 1 && insideValue > 0)
              ? 'Add Quantity, Value, Serial Number…'
              : 'Edit Details'}
          </span>
        </span>
      </button>
    </Group>
  );
};

export const pathOf = (item, allItems) => {
  const out = [];
  let id = item ? item.locationId : null;
  while (id != null) {
    // eslint-disable-next-line no-loop-func
    const parent = allItems.find(i => i.id === id);
    if (!parent) break;
    out.unshift(parent);
    id = parent.locationId;
  }
  return out;
};

const sellOnStorageLoot = (item) => {
  const params = new URLSearchParams({
    title: item.name,
    description: item.description || '',
    photos: JSON.stringify(item.photos || []),
    sourceItemId: item.id,
  });
  window.open(`https://storageloot.shop/import?${params.toString()}`, '_blank', 'noopener');
};

/** The edit form's id, so a sheet's bar button can submit it from outside. */
export const ITEM_EDIT_FORM_ID = 'hp-item-edit-form';

/**
 * Everything you can see and do with one item. A pane beside the tree on wide
 * screens, the body of a sheet on phones. `editing` is owned by the caller so
 * the sheet's bar can carry the Edit / Done button the way iOS does.
 */
const ItemInspector = ({
  item,
  allItems,
  editing,
  onEditingChange,
  onSelect,
  updateItem,
  deleteItem,
  addItem,
  onArrange,
  onToggleOutOfDate,
  onLend,
  onMove,
  onLabel,
  onTagSearch,
  onSnap,
  onAddList,
  onSort,
  onSplitPhoto,
  onPhotoAdded,
  onPhotoRemoved,
  onError,
  showEditButton = false,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [valueText, setValueText] = useState('');
  const [purchasedOn, setPurchasedOn] = useState('');
  const [serial, setSerial] = useState('');
  const [warrantyUntil, setWarrantyUntil] = useState('');
  const [lendName, setLendName] = useState('');
  const [adding, setAdding] = useState(false);
  const [childName, setChildName] = useState('');
  const childInputRef = useRef(null);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setDescription(item.description || '');
    setTagsText((item.tags || []).join(', '));
    setQtyText(quantityOf(item) > 1 ? String(item.quantity) : '');
    setValueText(hasValue(item) ? item.value.toFixed(2) : '');
    setPurchasedOn(cleanDate(item.purchasedOn) || '');
    setSerial(item.serial || '');
    setWarrantyUntil(cleanDate(item.warrantyUntil) || '');
  }, [item, editing]);

  useEffect(() => {
    setAdding(false);
    setChildName('');
    setLendName('');
  }, [item && item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (adding && childInputRef.current) childInputRef.current.focus();
  }, [adding]);

  if (!item) {
    return (
      <div className="hp-inspector-empty">
        <i className="fas fa-hand-pointer" aria-hidden="true"></i>
        <p>Select an item to see its photos, contents and actions.</p>
      </div>
    );
  }

  const path = pathOf(item, allItems);
  const children = allItems
    .filter(i => i.locationId === item.id)
    .sort((a, b) => a.order - b.order);
  const childCounts = new Map();
  for (const i of allItems) {
    if (i.locationId != null) childCounts.set(i.locationId, (childCounts.get(i.locationId) || 0) + 1);
  }

  // Saves only what changed; giving a photo item details makes it a real item.
  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const tags = parseTags(tagsText);
    const fields = changedDetails(item, detailFields({ quantity: qtyText, value: valueText, purchasedOn, serial, warrantyUntil }));
    if (trimmed !== item.name) fields.name = trimmed;
    if (description !== (item.description || '')) fields.description = description;
    if (JSON.stringify(tags) !== JSON.stringify(item.tags || [])) fields.tags = tags;
    if (item.draft) fields.draft = false;
    if (Object.keys(fields).length > 0) updateItem(item.id, fields);
    onEditingChange(false);
  };

  const insideValue = children.length > 0 ? valueInside(item.id, allItems) : 0;

  const submitChild = (e) => {
    e.preventDefault();
    const value = childName.trim();
    if (!value) return;
    addItem({ name: value, locationId: item.id, description: '' });
    setChildName('');
    // Stay in add mode: putting several things in one box is the common case.
    if (childInputRef.current) childInputRef.current.focus();
  };

  const unsorted = children.filter(c => c.draft);
  const ownPhotos = item.photos || [];

  const splitAllButFirst = async () => {
    const rest = ownPhotos.slice(1);
    if (!window.confirm(`Make ${rest.length} photo item${rest.length > 1 ? 's' : ''} inside ${item.name}? The first photo stays as its cover.`)) return;
    for (const path of rest) {
      // eslint-disable-next-line no-await-in-loop
      await onSplitPhoto(item.id, path);
    }
  };

  return (
    <div className="hp-inspector">
      <PhotoGallery
        item={item}
        onPhotoRemoved={onPhotoRemoved}
        onError={onError}
        onSplit={(path) => onSplitPhoto(item.id, path)}
      />
      {ownPhotos.length > 1 && !item.draft && !editing && (
        <button type="button" className="hp-inspector-split" onClick={splitAllButFirst}>
          <i className="fas fa-wand-magic-sparkles" aria-hidden="true"></i>
          Make photo items from {ownPhotos.length - 1} of these photos
        </button>
      )}

      {item.draft && !editing && (
        <div className="hp-draft-banner">
          <i className="fas fa-camera" aria-hidden="true"></i>
          <span className="hp-draft-banner-text">
            <strong>Photo item.</strong> Give it a name, notes and tags to make it a real item.
          </span>
          <button type="button" className="hp-btn is-filled" onClick={() => onEditingChange(true)}>Add Details</button>
        </div>
      )}

      <div className="hp-inspector-head">
        {editing ? (
          <form id={ITEM_EDIT_FORM_ID} className="hp-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="hp-group-body">
              <input
                className="hp-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                aria-label="Name"
                autoFocus
              />
              <textarea
                className="hp-field"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes"
                aria-label="Notes"
                rows={3}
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
            <h2 className="hp-group-header">Details</h2>
            <div className="hp-group-body">
              <FieldRow label="Quantity">
                <input className="hp-row-field" inputMode="numeric" placeholder="1" aria-label="Quantity"
                  value={qtyText} onChange={(e) => setQtyText(e.target.value.replace(/[^0-9]/g, ''))} />
              </FieldRow>
              <FieldRow label={Number(qtyText) > 1 ? 'Value Each' : 'Value'}>
                <input className="hp-row-field" inputMode="decimal" placeholder="$0.00" aria-label="Value"
                  value={valueText} onChange={(e) => setValueText(e.target.value)} />
              </FieldRow>
              <FieldRow label="Purchased">
                <input className="hp-row-field" type="date" aria-label="Purchased"
                  value={purchasedOn} onChange={(e) => setPurchasedOn(e.target.value)} />
              </FieldRow>
              <FieldRow label="Serial Number">
                <input className="hp-row-field" placeholder="Optional" aria-label="Serial number" autoCapitalize="characters"
                  value={serial} onChange={(e) => setSerial(e.target.value)} />
              </FieldRow>
              <FieldRow label="Warranty Until">
                <input className="hp-row-field" type="date" aria-label="Warranty until"
                  value={warrantyUntil} onChange={(e) => setWarrantyUntil(e.target.value)} />
              </FieldRow>
            </div>
            <div className="hp-form-actions">
              <button type="button" className="hp-btn" onClick={() => onEditingChange(false)}>Cancel</button>
              <button type="submit" className="hp-btn is-filled" disabled={!name.trim()}>Save</button>
            </div>
          </form>
        ) : (
          <>
            {path.length > 0 && (
              <nav className="hp-inspector-path" aria-label="Location">
                {path.map((p, idx) => (
                  <React.Fragment key={p.id}>
                    {idx > 0 && <i className="fas fa-chevron-right" aria-hidden="true"></i>}
                    <button type="button" onClick={() => onSelect(p.id)}>{titleOf(p)}</button>
                  </React.Fragment>
                ))}
              </nav>
            )}
            <div className="hp-inspector-titlerow">
              <h2 className="hp-inspector-title">{titleOf(item)}</h2>
              {showEditButton && (
                <button type="button" className="hp-btn is-plain" onClick={() => onEditingChange(true)}>Edit</button>
              )}
            </div>
            {item.description
              ? <p className="hp-inspector-desc">{item.description}</p>
              : <button type="button" className="hp-inspector-addnote" onClick={() => onEditingChange(true)}>Add notes</button>}
            {(item.tags || []).length > 0 && (
              <div className="hp-tags">
                {item.tags.map(tag => (
                  <button key={tag} type="button" className="hp-tag" onClick={() => onTagSearch(tag)} title={`Find everything tagged ${tag}`}>
                    #{tag}
                  </button>
                ))}
              </div>
            )}
            <div className="hp-inspector-meta">
              <span>#{item.id}</span>
              {children.length > 0 && <span>{children.length} inside</span>}
              {(item.photos || []).length > 0 && <span>{item.photos.length} photo{item.photos.length > 1 ? 's' : ''}</span>}
            </div>
          </>
        )}
      </div>

      {!editing && (
        <div className="hp-actions">
          <button type="button" className="hp-action" onClick={() => setAdding(a => !a)} aria-pressed={adding}>
            <span className="hp-action-icon"><i className="fas fa-plus" aria-hidden="true"></i></span>
            <span className="hp-action-label">Add Inside</span>
          </button>
          {onAddList && (
            <button type="button" className="hp-action" onClick={() => onAddList(item.id)}>
              <span className="hp-action-icon"><i className="fas fa-list-ul" aria-hidden="true"></i></span>
              <span className="hp-action-label">Add List</span>
            </button>
          )}
          <button type="button" className="hp-action" onClick={() => onSnap(item.id)}>
            <span className="hp-action-icon"><i className="fas fa-camera-retro" aria-hidden="true"></i></span>
            <span className="hp-action-label">Snap Inside</span>
          </button>
          <PhotoUpload item={item} onPhotoAdded={onPhotoAdded} onError={onError} />
          {children.length > 0 && (
            <button type="button" className="hp-action" onClick={() => onArrange(item.id)}>
              <span className="hp-action-icon"><i className="fas fa-table-cells-large" aria-hidden="true"></i></span>
              <span className="hp-action-label">Arrange</span>
            </button>
          )}
          <button type="button" className="hp-action" onClick={() => onMove(item.id)}>
            <span className="hp-action-icon"><i className="fas fa-arrow-right-arrow-left" aria-hidden="true"></i></span>
            <span className="hp-action-label">Move</span>
          </button>
          <button type="button" className="hp-action" onClick={() => onLabel(item.id)}>
            <span className="hp-action-icon"><i className="fas fa-qrcode" aria-hidden="true"></i></span>
            <span className="hp-action-label">Label</span>
          </button>
          <button type="button" className="hp-action" onClick={() => sellOnStorageLoot(item)}>
            <span className="hp-action-icon"><i className="fas fa-tag" aria-hidden="true"></i></span>
            <span className="hp-action-label">Sell</span>
          </button>
        </div>
      )}

      {unsorted.length > 0 && !editing && (
        <Group
          header={`To Sort · ${unsorted.length}`}
          footer="Photo items show their automatic name wherever the photo cannot load."
        >
          <div className="hp-unsorted">
            {unsorted.map(c => (
              <button key={c.id} type="button" className="hp-unsorted-tile" onClick={() => onSort(item.id, c.id)} title={c.name}>
                {c.photos && c.photos[0]
                  ? <DriveImage src={c.photos[0]} alt={c.name} />
                  : <span className="hp-unsorted-icon"><i className="fas fa-image" aria-hidden="true"></i></span>}
                <span className="hp-unsorted-name">{c.name}</span>
              </button>
            ))}
          </div>
          <button type="button" className="hp-row is-link is-centered" onClick={() => onSort(item.id, unsorted[0].id)}>
            <span className="hp-row-title hp-row-tint">Sort {unsorted.length > 1 ? `All ${unsorted.length}` : 'It'}</span>
          </button>
        </Group>
      )}

      {(children.length > 0 || adding) && !editing && (
        <Group header={children.length > 0 ? `Inside ${titleOf(item)}` : null}>
          {adding && (
            <form className="hp-row hp-row-input" onSubmit={submitChild}>
              <IconTile icon="fas fa-plus" tint="green" size="sm" />
              <input
                ref={childInputRef}
                className="hp-row-field"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAdding(false); } }}
                placeholder={`New item in ${item.name}`}
                aria-label={`New item in ${item.name}`}
              />
              <button type="submit" className="hp-btn is-plain" disabled={!childName.trim()}>Add</button>
            </form>
          )}
          {children.map(child => {
            const count = childCounts.get(child.id) || 0;
            return (
              <button key={child.id} type="button" className="hp-row is-link" onClick={() => onSelect(child.id)}>
                <IconTile icon={count > 0 ? 'fas fa-box-open' : 'fas fa-cube'} tint={tintFor(path.length + 1)} size="sm" />
                <span className="hp-row-text">
                  <span className="hp-row-title">{titleOf(child)}</span>
                  {subtitleOf(child) && <span className="hp-row-subtitle">{subtitleOf(child)}</span>}
                </span>
                {count > 0 && <span className="hp-row-detail">{count}</span>}
                <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
              </button>
            );
          })}
        </Group>
      )}

      {!editing && <DetailsGroup item={item} insideValue={insideValue} onEdit={() => onEditingChange(true)} />}

      {!editing && (
        <Group
          header="Lending"
          footer={item.lentTo ? 'Mark it returned when you get it back.' : 'Note who borrowed it, so you remember where it went.'}
        >
          {item.lentTo ? (
            <div className="hp-row">
              <IconTile icon="fas fa-handshake" tint="purple" size="sm" />
              <span className="hp-row-text">
                <span className="hp-row-title">Lent to {item.lentTo}</span>
                {item.lentAt && <span className="hp-row-subtitle">Since {new Date(item.lentAt).toLocaleDateString()}</span>}
              </span>
              <button type="button" className="hp-btn is-plain" onClick={() => onLend(item.id, null)}>Returned</button>
            </div>
          ) : (
            <form
              className="hp-row hp-row-input"
              onSubmit={(e) => {
                e.preventDefault();
                const who = lendName.trim();
                if (!who) return;
                onLend(item.id, who);
                setLendName('');
              }}
            >
              <IconTile icon="fas fa-handshake" tint="purple" size="sm" />
              <input
                className="hp-row-field"
                value={lendName}
                onChange={(e) => setLendName(e.target.value)}
                placeholder="Lend to…"
                aria-label={`Lend ${item.name} to`}
                maxLength={80}
              />
              <button type="submit" className="hp-btn is-plain" disabled={!lendName.trim()}>Lend</button>
            </form>
          )}
        </Group>
      )}

      {!editing && (
        <Group footer="Mark a place out of date when things may have moved and it needs checking. Its name shows (OOD) until you turn this off.">
          <label className="hp-row">
            <IconTile icon="fas fa-clock-rotate-left" tint="orange" size="sm" />
            <span className="hp-row-text"><span className="hp-row-title">Out of Date</span></span>
            <Switch
              checked={item.outOfDate}
              onChange={(value) => onToggleOutOfDate(item.id, value)}
              label={`Mark ${item.name} out of date`}
            />
          </label>
        </Group>
      )}

      {!editing && (
        <Group>
          <button type="button" className="hp-row is-link is-danger" onClick={() => deleteItem(item.id)}>
            <span className="hp-row-text"><span className="hp-row-title">Delete Item</span></span>
          </button>
        </Group>
      )}
    </div>
  );
};

export default ItemInspector;
