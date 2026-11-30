import React, { useCallback, useEffect, useMemo, useState } from 'react';
import TreeItem from './TreeItem';
import RootDropZone from './RootDropZone';
import SearchResults from './SearchResults';
import PlacementEditor from './PlacementEditor';
import ItemInspector from './ItemInspector';
import NewItemSheet from './NewItemSheet';
import { NavBar, BarButton, SearchField, Sheet } from './ui';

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
  deleteItem,
  addItem,
  placeItem,
  unplaceItem,
  onPhotoAdded,
  onPhotoRemoved,
  onError,
}) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(focusItemId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  // null when not arranging; { id } where id is a container id or null for root.
  const [arranging, setArranging] = useState(null);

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

  const rootItems = items
    .filter(item => item.locationId === null)
    .sort((a, b) => a.order - b.order);

  const q = query.trim().toLowerCase();
  const results = q
    ? items.filter(item =>
        item.name.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        String(item.id).includes(q))
    : [];

  const reveal = (item) => {
    setQuery('');
    onFocusItem(item.id);
    select(item.id);
  };

  const handleAdd = async (fields) => {
    const created = await addItem(fields);
    setCreating(false);
    if (created) {
      onFocusItem(created.id);
      setSelectedId(created.id);
      if (!inspectorPane) setSheetOpen(true);
    }
  };

  const inspector = (
    <ItemInspector
      item={selectedItem}
      allItems={items}
      editing={editing}
      onEditingChange={setEditing}
      onSelect={(id) => { setSelectedId(id); setEditing(false); onFocusItem(id); }}
      updateItem={updateItem}
      deleteItem={deleteItem}
      addItem={addItem}
      onArrange={(id) => { closeSheet(); setArranging({ id }); }}
      onToggleOutOfDate={setOutOfDate}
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

  return (
    <>
      <NavBar
        title="Inventory"
        trailing={
          <>
            <BarButton
              icon="fas fa-table-cells-large"
              title="Arrange the top level on a canvas"
              onClick={() => setArranging({ id: null })}
            />
            <BarButton icon="fas fa-plus" title="New item (N)" onClick={() => setCreating(true)} />
          </>
        }
      >
        <div className="hp-manage-search">
          <SearchField value={query} onChange={setQuery} placeholder={`Search ${items.length} items`} />
        </div>
      </NavBar>

      {banners}

      <div className={`hp-manage${inspectorPane ? ' has-pane' : ''}`}>
        <div className="hp-manage-main">
          {q ? (
            <SearchResults results={results} allItems={items} onSelect={reveal} />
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
                />
              ))}
            </RootDropZone>
          )}
          {!q && rootItems.length > 0 && (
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
          leading={!editing && <BarButton label="Edit" onClick={() => setEditing(true)} />}
          trailing={<BarButton label="Done" prominent onClick={closeSheet} />}
          size="lg"
        >
          {inspector}
        </Sheet>
      )}

      <NewItemSheet
        open={creating}
        onClose={() => setCreating(false)}
        items={items}
        defaultLocationId={inspectorPane && selectedItem ? selectedItem.id : null}
        onAdd={handleAdd}
      />
    </>
  );
};

export default ManageView;
