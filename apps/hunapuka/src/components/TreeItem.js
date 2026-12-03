import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import PhotoUpload from './PhotoUpload';
import { IconTile, tintFor, titleOf, subtitleOf } from './ui';

const ItemTypes = { ITEM: 'item' };

// Items created within this window keep a camera button on the row, so a box
// you just made can be photographed in one tap; older rows stay quiet.
const RECENT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

// Containers shallower than the expand depth open on load, so the shape of the
// inventory is visible without unfolding everything: top-level places and what
// is directly in them open (Garage › Spring cleaning), so a box inside those
// shows but stays shut (Paper bag). When that would show more than
// MAX_THIRD_LEVEL_ROWS rows at the third level, only the top level opens.
const INITIAL_EXPAND_DEPTH = 2;
const MAX_THIRD_LEVEL_ROWS = 30;

/** How many levels open when the inventory loads, from the items at that moment. */
export function initialExpandDepth(items) {
  const roots = new Set(items.filter(i => i.locationId === null).map(i => i.id));
  const second = new Set(items.filter(i => roots.has(i.locationId)).map(i => i.id));
  const third = items.filter(i => second.has(i.locationId)).length;
  return third > MAX_THIRD_LEVEL_ROWS ? 1 : INITIAL_EXPAND_DEPTH;
}

/**
 * One row of the inventory outline. Clicking a row selects it (the inspector
 * follows the selection); the disclosure chevron folds a container. On phones,
 * where the inspector is a sheet, tapping a container folds it and tapping a
 * leaf opens its details, so the outline stays the primary way to move around.
 */
const TreeItem = ({
  item, allItems, depth = 0, moveItem, onSelect, selectedId, rowSelects,
  onPhotoAdded, onError, focusItemId, focusAncestorIds, picking = false, picked, onPick,
  expandDepth = INITIAL_EXPAND_DEPTH,
}) => {
  const children = allItems
    .filter(child => child.locationId === item.id)
    .sort((a, b) => a.order - b.order);
  const photoCount = (item.photos || []).length;
  const hasChildren = children.length > 0;

  const isFocused = focusItemId === item.id;
  const isSelected = selectedId === item.id;
  const isOnFocusPath = focusAncestorIds && focusAncestorIds.has(item.id);
  const isPicked = picking && picked && picked.has(item.id);
  // Items predating the createdAt field have no timestamp — treat them as old.
  const isRecent = item.createdAt != null && Date.now() - item.createdAt < RECENT_WINDOW_MS;

  const [isOpen, setIsOpen] = useState(() => hasChildren && depth < expandDepth);
  const itemRef = useRef(null);

  useEffect(() => {
    if (isOnFocusPath && !isFocused) setIsOpen(true);
  }, [isOnFocusPath, isFocused]);

  useEffect(() => {
    if (isFocused && itemRef.current) {
      // Small delay to let the tree expand first
      const timer = setTimeout(() => {
        itemRef.current && itemRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isFocused]);

  const [{ isDragging }, drag] = useDrag(() => ({
    type: ItemTypes.ITEM,
    item: { id: item.id },
    canDrag: () => !picking,
    end: (draggedItem, monitor) => {
      const dropResult = monitor.getDropResult();
      if (draggedItem && dropResult) {
        moveItem(draggedItem.id, dropResult.targetId);
      }
    },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }), [item.id, moveItem, picking]);

  const [{ isOver }, drop] = useDrop(() => ({
    accept: ItemTypes.ITEM,
    drop: (draggedItem, monitor) => {
      if (draggedItem.id === item.id) return undefined;
      if (monitor.isOver({ shallow: true })) {
        return { targetId: item.id };
      }
      return undefined;
    },
    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
    }),
  }), [item.id]);

  const rowRef = useCallback((node) => {
    drag(drop(node));
    itemRef.current = node;
  }, [drag, drop]);

  const onRowClick = () => {
    if (picking) {
      onPick(item.id);
    } else if (rowSelects) {
      onSelect(item.id);
    } else if (hasChildren) {
      setIsOpen(o => !o);
    } else {
      onSelect(item.id);
    }
  };

  const onKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick();
    } else if (e.key === 'ArrowRight' && hasChildren && !isOpen) {
      setIsOpen(true);
    } else if (e.key === 'ArrowLeft' && isOpen) {
      setIsOpen(false);
    }
  };

  return (
    <li className="hp-tree-node" style={{ '--depth': depth }}>
      <div
        ref={rowRef}
        role="treeitem"
        tabIndex={0}
        aria-selected={picking ? isPicked : isSelected}
        aria-expanded={hasChildren ? isOpen : undefined}
        className={
          'hp-tree-row' +
          (isSelected && !picking ? ' is-selected' : '') +
          (isPicked ? ' is-picked' : '') +
          (isOver ? ' is-over' : '') +
          (isFocused ? ' is-focused' : '') +
          (isDragging ? ' is-dragging' : '')
        }
        onClick={onRowClick}
        onDoubleClick={() => hasChildren && rowSelects && setIsOpen(o => !o)}
        onKeyDown={onKeyDown}
      >
        {picking && (
          <span className={`hp-pick${isPicked ? ' is-on' : ''}`} aria-hidden="true">
            <i className="fas fa-check"></i>
          </span>
        )}
        <span className="hp-tree-indent" aria-hidden="true" />
        {hasChildren ? (
          <button
            type="button"
            className={`hp-disclosure${isOpen ? ' is-open' : ''}`}
            onClick={(e) => { e.stopPropagation(); setIsOpen(o => !o); }}
            aria-label={isOpen ? `Collapse ${item.name}` : `Expand ${item.name}`}
            tabIndex={-1}
          >
            <i className="fas fa-chevron-right" aria-hidden="true"></i>
          </button>
        ) : (
          <span className="hp-disclosure is-empty" aria-hidden="true" />
        )}
        <IconTile icon={item.draft ? 'fas fa-camera' : hasChildren ? 'fas fa-box-open' : 'fas fa-cube'} tint={item.draft ? 'teal' : tintFor(depth)} size="sm" />
        <span className="hp-row-text">
          <span className="hp-row-title">{titleOf(item)}</span>
          {subtitleOf(item) && <span className="hp-row-subtitle">{subtitleOf(item)}</span>}
        </span>
        <span className={`hp-tree-trailing${picking ? ' is-picking' : ''}`}>
          {item.draft && <span className="hp-chip is-teal" title="Photo item, not sorted yet">To sort</span>}
          {item.lentTo && <span className="hp-chip is-purple" title={`Lent to ${item.lentTo}`}>Lent</span>}
          {photoCount > 0 && (
            <span className="hp-row-detail" title={`${photoCount} photo${photoCount > 1 ? 's' : ''}`}>
              <i className="fas fa-camera" aria-hidden="true"></i> {photoCount}
            </span>
          )}
          {hasChildren && <span className="hp-count">{children.length}</span>}
          {isRecent && !picking && <PhotoUpload item={item} onPhotoAdded={onPhotoAdded} onError={onError} variant="quick" />}
          {!picking && <button
            type="button"
            className="hp-rowbtn hp-info"
            onClick={(e) => { e.stopPropagation(); onSelect(item.id); }}
            title="Details"
            aria-label={`Details for ${item.name}`}
            tabIndex={-1}
          >
            <i className="fas fa-circle-info" aria-hidden="true"></i>
          </button>}
        </span>
      </div>

      {isOpen && hasChildren && (
        <ul className="hp-tree-children" role="group">
          {children.map(child => (
            <TreeItem
              key={child.id}
              item={child}
              allItems={allItems}
              depth={depth + 1}
              moveItem={moveItem}
              onSelect={onSelect}
              selectedId={selectedId}
              rowSelects={rowSelects}
              onPhotoAdded={onPhotoAdded}
              onError={onError}
              focusItemId={focusItemId}
              focusAncestorIds={focusAncestorIds}
              picking={picking}
              picked={picked}
              onPick={onPick}
              expandDepth={expandDepth}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export default TreeItem;
