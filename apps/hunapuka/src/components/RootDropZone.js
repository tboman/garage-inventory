import React from 'react';
import { useDrop } from 'react-dnd';

const ItemTypes = { ITEM: 'item' };

const RootDropZone = ({ children, moveItem }) => {
  const [{ isOverRoot }, dropRoot] = useDrop(() => ({
    accept: ItemTypes.ITEM,
    drop: (draggedItem, monitor) => {
      if (monitor.didDrop()) return undefined;
      return { targetId: null };
    },
    collect: (monitor) => ({
      isOverRoot: monitor.isOver({ shallow: true }),
    }),
  }), [moveItem]);

  return (
    <ul
      ref={dropRoot}
      role="tree"
      aria-label="Inventory"
      className={`hp-tree${isOverRoot ? ' is-over' : ''}`}
    >
      {children}
    </ul>
  );
};

export default RootDropZone;
