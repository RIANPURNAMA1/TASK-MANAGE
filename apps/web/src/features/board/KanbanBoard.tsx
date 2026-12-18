import { useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import clsx from 'clsx';
import type { CardSummary, ListDTO } from '@nexus/shared';
import { useCreateList } from './hooks';
import { InlineComposer } from './InlineComposer';
import { CardTile } from './KanbanCard';
import { COLUMN_WIDTH, KanbanColumn, columnAccent } from './KanbanColumn';
import { listDndId, useKanbanDnd } from './useKanbanDnd';

interface KanbanBoardProps {
  projectId: string;
  lists: ListDTO[];
  cards: CardSummary[];
  canEdit: boolean;
  onOpenCard: (id: string) => void;
}

export function KanbanBoard({ projectId, lists, cards, canEdit, onOpenCard }: KanbanBoardProps) {
  const { containers, collisionDetection, orderedLists, cardById, activeCard, activeList, handlers } = useKanbanDnd(projectId, lists, cards);
  const createList = useCreateList(projectId);

  // Keep each column's card array referentially stable unless its own cards changed, so memoized
  // columns/cards skip re-rendering while another column is being dragged over.
  const cacheRef = useRef(new Map<string, { ids: string[]; map: typeof cardById; cards: CardSummary[] }>());
  const cardsByList = useMemo(() => {
    const next = new Map<string, CardSummary[]>();
    const cache = cacheRef.current;
    for (const list of orderedLists) {
      const ids = containers[list.id] ?? [];
      const hit = cache.get(list.id);
      if (hit && hit.ids === ids && hit.map === cardById) {
        next.set(list.id, hit.cards);
        continue;
      }
      const cards = ids.flatMap((id) => cardById.get(id) ?? []);
      cache.set(list.id, { ids, map: cardById, cards });
      next.set(list.id, cards);
    }
    return next;
  }, [orderedLists, containers, cardById]);

  const sensors = useSensors(
    // A small distance threshold keeps plain clicks working for opening cards.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={{ acceleration: 8, interval: 8, threshold: { x: 0.12, y: 0.15 } }}
      {...handlers}
    >
      <div className="scrollbar-thin flex min-h-full items-start gap-4 overflow-x-auto px-4 sm:px-8 pb-10 pt-1 max-md:snap-x max-md:snap-proximity max-md:scroll-px-4 max-md:gap-3">
        <SortableContext items={orderedLists.map((l) => listDndId(l.id))} strategy={horizontalListSortingStrategy}>
          {orderedLists.map((list) => (
            <KanbanColumn
              key={list.id}
              list={list}
              cards={cardsByList.get(list.id) ?? []}
              canEdit={canEdit}
              dndDisabled={!canEdit}
              onOpenCard={onOpenCard}
            />
          ))}
        </SortableContext>

        {canEdit && (
          <div className={clsx('shrink-0', COLUMN_WIDTH)}>
            <InlineComposer
              label="Tambah kolom"
              placeholder="Nama kolom…"
              submitLabel="Tambah"
              className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-canvas/70 px-3 text-[0.875rem] font-medium text-ink-subtle transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand"
              onSubmit={(name) => createList.mutateAsync(name)}
            />
          </div>
        )}
      </div>

      {createPortal(
        <DragOverlay
          dropAnimation={{
            duration: 220,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {activeCard && (
            <div className="w-[300px] cursor-grabbing">
              <CardTile card={activeCard} overlay />
            </div>
          )}
          {activeList && (
            <div
              className={clsx(
                'flex h-10 cursor-grabbing items-center gap-2.5 rounded-xl border border-line bg-surface px-3 shadow-card-hover',
                COLUMN_WIDTH,
              )}
            >
              <span className={clsx('h-2 w-2 rounded-full', columnAccent(activeList.name))} aria-hidden />
              <span className="text-[0.9375rem] font-semibold text-ink">{activeList.name}</span>
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
