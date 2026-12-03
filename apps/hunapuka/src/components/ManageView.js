import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TreeItem, { initialExpandDepth } from './TreeItem';
import RootDropZone from './RootDropZone';
import SearchResults from './SearchResults';
import PlacementEditor from './PlacementEditor';
import ItemInspector, { ITEM_EDIT_FORM_ID } from './ItemInspector';
import NewItemSheet from './NewItemSheet';
import MoveSheet from './MoveSheet';
import LabelSheet from './LabelSheet';
import SortSheet from './SortSheet';
import BlankLabelsSheet from './BlankLabelsSheet';
import LinkLabelSheet from './LinkLabelSheet';
import BulkTagSheet from './BulkTagSheet';
import { NavBar, BarButton, SearchField, Sheet, matchesQuery } from './ui';

/**
 * Your own inventory as an editable outline. On wide screens the selected
 * item's inspector sits in a pane beside it; on narrower ones it opens as a
 * sheet. Arranging a container's contents on its photo replaces the outline.
 */
const ManageView = ({
  items,
  banners,
  inspectorPane,
  focusItemId,
  onFocusItem,
  moveItem,
  updateItem,
  setOutOfDate,
  setLentTo,
  addPhotoItems,
  splitPhoto,
  deleteItem,
  addItem,
  addItems,
  updateMany,
  moveMany,
  deleteMany,
  pendingLabel,
  onLabelDone,
  placeItem,
  unplaceItem,
  onPhotoAdded,
  onPhotoRemoved,
  onError,
}) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(focusItemId);
  // Opening a label's link (?id=) on a phone shows that item straight away.
  const [sheetOpen, setSheetOpen] = useState(() => !!focusItemId && !inspectorPane && items.some(i => i.id === focusItemId));
  // A sheet that acts on one item: { kind: 'move' | 'label' | 'snap' | 'list' | 'sort', id, startId }.
  const [tool, setTool] = useState(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [printingBlanks, setPrintingBlanks] = useState(false);
  // Select mode: rows pick instead of open, and a bar acts on what is picked.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  // Which bulk sheet is open: 'tag' | 'move' | 'delete'.
  const [bulk, setBulk] = useState(null);
  // null when not arranging; { id } where id is a container id or null for root.
  const [arranging, setArranging] = useState(null);
  // Fixed when the inventory opens, so adding things never folds or unfolds the tree.
  const [expandDepth] = useState(() => initialExpandDepth(items));

  const selectedItem = selectedId != null ? items.find(i => i.id === selectedId) || null : null;

  const select = useCallback((id) => {
    setSelectedId(id);
    setEditing(false);
    if (!inspectorPane) setSheetOpen(true);
  }, [inspectorPane]);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setEditing(false);
  }, []);

  // The sheet bar's Save saves and closes the sheet; the form's own Save goes
  // back to the details. The form is submitted synchronously, so the flag is
  // only up while that one save runs.
  const closeAfterSave = useRef(false);
  const saveAndClose = () => {
    const form = document.getElementById(ITEM_EDIT_FORM_ID);
    if (!form) return;
    closeAfterSave.current = true;
    try {
      if (form.requestSubmit) form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    } finally {
      closeAfterSave.current = false;
    }
  };
  const changeEditing = (next) => {
    if (!next && closeAfterSave.current) closeSheet();
    else setEditing(next);
  };

  // A pane needs no sheet; going from wide to narrow should not pop one open.
  useEffect(() => { if (inspectorPane) setSheetOpen(false); }, [inspectorPane]);

  // "/" jumps to search, "n" starts a new item — only when not typing somewhere.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('.hp-sheet')) return;
      if (e.key === '/') {
        const input = document.querySelector('.hp-manage-search input');
        if (input) { e.preventDefault(); input.focus(); }
      } else if (e.key === 'n') {
        e.preventDefault();
        setCreating(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const focusAncestorIds = useMemo(() => {
    const ids = new Set();
    let id = focusItemId;
    while (id != null) {
      // eslint-disable-next-line no-loop-func
      const item = items.find(i => i.id === id);
      if (!item) break;
      ids.add(item.id);
      id = item.locationId;
    }
    return ids;
  }, [focusItemId, items]);

  const togglePick = useCallback((id) => {
    setPicked(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const startPicking = () => {
    closeSheet();
    setPicked(new Set());
    setPicking(true);
  };

  const stopPicking = useCallback(() => {
    setPicking(false);
    setPicked(new Set());
    setBulk(null);
  }, []);

  // Escape leaves Select mode, unless a sheet is open to take it.
  useEffect(() => {
    if (!picking) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('.hp-sheet')) stopPicking();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking, stopPicking]);

  // Things picked that still exist (a delete or a reload can remove some).
  const pickedItems = items.filter(i => picked.has(i.id));
  const pickedIds = pickedItems.map(i => i.id);
  const insidePicked = (() => {
    if (bulk !== 'delete') return 0;
    const seen = new Set(pickedIds);
    let n = 0;
    const stack = [...pickedIds];
    while (stack.length) {
      const id = stack.pop();
      for (const i of items) {
        if (i.locationId === id && !seen.has(i.id)) {
          seen.add(i.id);
          n += 1;
          stack.push(i.id);
        }
      }
    }
    return n;
  })();

  const rootItems = items
    .filter(item => item.locationId === null)
    .sort((a, b) => a.order - b.order);

  const q = query.trim();
  const results = q ? items.filter(item => matchesQuery(item, q)) : [];

  // Tool sheets replace the details sheet on phones (two stacked sheets would
  // fight over Escape and the back gesture) and hand back to it when done.
  const openTool = (kind, id, startId = null) => {
    setEditing(false);
    if (!inspectorPane) setSheetOpen(false);
    setTool({ kind, id, startId });
  };

  const closeTool = () => {
    setTool(null);
    if (!inspectorPane) setSheetOpen(true);
  };

  const toolItem = tool ? items.find(i => i.id === tool.id) || null : null;

  const reveal = (item) => {
    setQuery('');
    onFocusItem(item.id);
    select(item.id);
  };

  const show = (id) => {
    onFocusItem(id);
    setSelectedId(id);
    setEditing(false);
    if (!inspectorPane) setSheetOpen(true);
  };

  const handleAdd = async (fields) => {
    const created = await addItem(fields);
    setCreating(false);
    if (created) show(created.id);
  };

  // A list lands in one place, so show that place with the new things in it.
  const handleAddList = async (names, locationId, options) => {
    const created = await addItems(names, locationId, options);
    if (created.length === 0) return;
    setCreating(false);
    show(locationId || created[0].id);
  };

  // A scanned blank label, stuck on a new box (with what is in it) ...
  const createForLabel = async ({ name, locationId, contents }) => {
    const box = await addItem({ name, locationId, description: '', labelCodes: [pendingLabel] });
    if (!box) return;
    if (contents.length > 0) await addItems(contents, box.id);
    onLabelDone();
    show(box.id);
  };

  // ... or on something already here.
  const linkLabel = async (id) => {
    const target = items.find(i => i.id === id);
    if (!target) return;
    await updateItem(id, { labelCodes: [...(target.labelCodes || []), pendingLabel] });
    onLabelDone();
    show(id);
  };

  const inspector = (
    <ItemInspector
      item={selectedItem}
      allItems={items}
      editing={editing}
      onEditingChange={changeEditing}
      onSelect={(id) => { setSelectedId(id); setEditing(false); onFocusItem(id); }}
      updateItem={updateItem}
      deleteItem={deleteItem}
      addItem={addItem}
      onArrange={(id) => { closeSheet(); setArranging({ id }); }}
      onToggleOutOfDate={setOutOfDate}
      onLend={setLentTo}
      onMove={(id) => openTool('move', id)}
      onLabel={(id) => openTool('label', id)}
      onTagSearch={(tag) => { closeSheet(); setQuery(`#${tag}`); }}
      onSnap={(id) => openTool('snap', id)}
      onAddList={(id) => openTool('list', id)}
      onSort={(id, startId) => openTool('sort', id, startId)}
      onSplitPhoto={splitPhoto}
      onPhotoAdded={onPhotoAdded}
      onPhotoRemoved={onPhotoRemoved}
      onError={onError}
      showEditButton={inspectorPane}
    />
  );

  if (arranging) {
    return (
      <PlacementEditor
        banners={banners}
        container={arranging.id ? items.find(i => i.id === arranging.id) || null : null}
        allItems={items}
        onPlace={placeItem}
        onUnplace={unplaceItem}
        onNavigate={(id) => setArranging({ id })}
        onClose={() => setArranging(null)}
      />
    );
  }

  const n = pickedItems.length;

  return (
    <>
      <NavBar
        title={picking ? (n > 0 ? `${n} Selected` : 'Select Items') : 'Inventory'}
        leading={picking && q && results.length > 0 ? (
          <BarButton
            label={results.every(r => picked.has(r.id)) ? 'Deselect All' : 'Select All'}
            onClick={() => setPicked(prev => {
              const all = results.every(r => prev.has(r.id));
              const next = new Set(prev);
              for (const r of results) { if (all) next.delete(r.id); else next.add(r.id); }
              return next;
            })}
          />
        ) : null}
        trailing={picking ? (
          <BarButton label="Done" prominent onClick={stopPicking} />
        ) : (
          <>
            <BarButton label="Select" onClick={startPicking} disabled={items.length === 0} />
            <BarButton
              icon="fas fa-qrcode"
              title="Print blank labels"
              onClick={() => setPrintingBlanks(true)}
            />
            <BarButton
              icon="fas fa-table-cells-large"
              title="Arrange the top level on a canvas"
              onClick={() => setArranging({ id: null })}
            />
            <BarButton icon="fas fa-plus" title="New item (N)" onClick={() => setCreating(true)} />
          </>
        )}
      >
        <div className="hp-manage-search">
          <SearchField value={query} onChange={setQuery} placeholder={`Search ${items.length} items`} />
        </div>
      </NavBar>

      {banners}

      <div className={`hp-manage${inspectorPane ? ' has-pane' : ''}`}>
        <div className="hp-manage-main">
          {q ? (
            <SearchResults
              results={results}
              allItems={items}
              onSelect={reveal}
              picking={picking}
              picked={picked}
              onPick={togglePick}
            />
          ) : rootItems.length === 0 ? (
            <div className="hp-empty">
              <i className="fas fa-box-open" aria-hidden="true"></i>
              <p className="hp-empty-title">No Items Yet</p>
              <p>Start with a place — a garage, a shelf, a closet — then put things inside it.</p>
              <button type="button" className="hp-btn is-filled" onClick={() => setCreating(true)}>
                <i className="fas fa-plus" aria-hidden="true"></i> New Item
              </button>
            </div>
          ) : (
            <RootDropZone moveItem={moveItem}>
              {rootItems.map(item => (
                <TreeItem
                  key={item.id}
                  item={item}
                  allItems={items}
                  depth={0}
                  moveItem={moveItem}
                  onSelect={select}
                  selectedId={inspectorPane || sheetOpen ? selectedId : null}
                  rowSelects={inspectorPane}
                  onPhotoAdded={onPhotoAdded}
                  onError={onError}
                  focusItemId={focusItemId}
                  focusAncestorIds={focusAncestorIds}
                  picking={picking}
                  picked={picked}
                  onPick={togglePick}
                  expandDepth={expandDepth}
                />
              ))}
            </RootDropZone>
          )}
          {picking && (
            <div className="hp-pickbar" role="toolbar" aria-label="Act on selected items">
              <button type="button" className="hp-pickbar-btn" disabled={n === 0} onClick={() => setBulk('tag')}>
                <i className="fas fa-hashtag" aria-hidden="true"></i><span>Tag</span>
              </button>
              <button type="button" className="hp-pickbar-btn" disabled={n === 0} onClick={() => setBulk('move')}>
                <i className="fas fa-arrow-right-arrow-left" aria-hidden="true"></i><span>Move</span>
              </button>
              <button type="button" className="hp-pickbar-btn is-danger" disabled={n === 0} onClick={() => setBulk('delete')}>
                <i className="fas fa-trash" aria-hidden="true"></i><span>Delete</span>
              </button>
            </div>
          )}
          {!q && rootItems.length > 0 && !picking && (
            <p className="hp-hint">
              Drag a row onto another to put it inside; drag it to empty space to move it to the top level.
            </p>
          )}
        </div>

        {inspectorPane && <aside className="hp-pane" aria-label="Item details">{inspector}</aside>}
      </div>

      {!inspectorPane && (
        <Sheet
          open={sheetOpen && !!selectedItem}
          onClose={closeSheet}
          title={editing ? 'Edit Item' : 'Details'}
          leading={editing
            ? <BarButton label="Cancel" onClick={() => setEditing(false)} />
            : <BarButton label="Edit" onClick={() => setEditing(true)} />}
          trailing={editing
            ? <BarButton label="Save" prominent onClick={saveAndClose} />
            : <BarButton label="Done" prominent onClick={closeSheet} />}
          size="lg"
        >
          {inspector}
        </Sheet>
      )}

      <MoveSheet
        open={tool?.kind === 'move' && !!toolItem}
        item={toolItem}
        items={items}
        onMove={(id, target) => { moveItem(id, target); onFocusItem(id); }}
        onClose={closeTool}
      />

      <LabelSheet
        open={tool?.kind === 'label' && !!toolItem}
        item={toolItem}
        items={items}
        onClose={closeTool}
        onRemoveLabel={(code) => toolItem && updateItem(toolItem.id, {
          labelCodes: (toolItem.labelCodes || []).filter(c => c !== code),
        })}
        onPrintBlanks={() => { setTool(null); setPrintingBlanks(true); }}
      />

      <BlankLabelsSheet open={printingBlanks} onClose={() => setPrintingBlanks(false)} />

      <BulkTagSheet
        open={bulk === 'tag' && n > 0}
        items={pickedItems}
        onApply={async (updates) => { setBulk(null); await updateMany(updates); }}
        onClose={() => setBulk(null)}
      />

      <MoveSheet
        open={bulk === 'move' && n > 0}
        item={null}
        movingIds={pickedIds}
        items={items}
        onMoveMany={(ids, target) => { moveMany(ids, target); setBulk(null); }}
        onClose={() => setBulk(null)}
      />

      <Sheet
        open={bulk === 'delete' && n > 0}
        onClose={() => setBulk(null)}
        title={`Delete ${n} Item${n === 1 ? '' : 's'}?`}
        leading={<BarButton label="Cancel" onClick={() => setBulk(null)} />}
      >
        <div className="hp-group">
          <p className="hp-confirm-text">
            {insidePicked > 0
              ? `This also deletes the ${insidePicked} thing${insidePicked === 1 ? '' : 's'} inside them, and their photos in your Google Drive. It can’t be undone.`
              : 'Their photos in your Google Drive are deleted too. It can’t be undone.'}
          </p>
          <div className="hp-group-body">
            <button
              type="button"
              className="hp-row is-link is-danger is-centered"
              onClick={async () => { const ids = pickedIds; stopPicking(); await deleteMany(ids); }}
            >
              <span className="hp-row-title">
                Delete {n + insidePicked} Item{n + insidePicked === 1 ? '' : 's'}
              </span>
            </button>
          </div>
        </div>
      </Sheet>

      <LinkLabelSheet
        open={!!pendingLabel}
        code={pendingLabel}
        items={items}
        onCreate={createForLabel}
        onLink={linkLabel}
        onClose={onLabelDone}
      />

      <SortSheet
        open={tool?.kind === 'sort' && !!toolItem}
        items={items}
        locationId={tool?.id}
        startId={tool?.startId}
        updateItem={updateItem}
        deleteItem={deleteItem}
        onClose={closeTool}
      />

      {/* Snap Inside: photo-first, straight into that item. */}
      <NewItemSheet
        open={tool?.kind === 'snap' && !!toolItem}
        onClose={closeTool}
        items={items}
        defaultLocationId={tool?.id}
        onAdd={async (fields) => { await addItem(fields); closeTool(); }}
        onAddList={async (names, locationId, options) => {
          const created = await addItems(names, locationId, options);
          if (created.length > 0) closeTool();
        }}
        onAddPhotos={addPhotoItems}
        photoFirst
      />

      {/* Add List: the + button's list, straight into that item. */}
      <NewItemSheet
        open={tool?.kind === 'list' && !!toolItem}
        onClose={closeTool}
        items={items}
        defaultLocationId={tool?.id}
        onAdd={async (fields) => {
          const created = await addItem(fields);
          closeTool();
          if (created && fields.locationId !== tool?.id) show(created.id);
        }}
        onAddList={async (names, locationId, options) => {
          const created = await addItems(names, locationId, options);
          if (created.length === 0) return;
          closeTool();
          if (locationId !== tool?.id) show(locationId || created[0].id);
        }}
        onAddPhotos={addPhotoItems}
        startAsList
      />

      {/* The + button: photo-first on phones, the way a camera app would be. */}
      <NewItemSheet
        open={creating}
        onClose={() => setCreating(false)}
        items={items}
        defaultLocationId={inspectorPane && selectedItem ? selectedItem.id : null}
        onAdd={handleAdd}
        onAddList={handleAddList}
        onAddPhotos={addPhotoItems}
        photoFirst={!inspectorPane}
      />
    </>
  );
};

export default ManageView;
