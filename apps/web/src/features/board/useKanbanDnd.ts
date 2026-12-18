import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCenter,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import type { CardSummary, ListDTO } from '@nexus/shared';
import { useMoveCard, useMoveList } from './hooks';

/** Columns share the sortable id-space with cards, so they get a prefix. */
const LIST_PREFIX = 'list:';
export const listDndId = (id: string) => `${LIST_PREFIX}${id}`;
const isListDndId = (id: UniqueIdentifier) => String(id).startsWith(LIST_PREFIX);
const fromListDndId = (id: UniqueIdentifier) => String(id).slice(LIST_PREFIX.length);

type Containers = Record<string, string[]>;

function buildContainers(lists: ListDTO[], cards: CardSummary[]): Containers {
  const result: Containers = Object.fromEntries(lists.map((l) => [l.id, [] as string[]]));
  for (const card of cards) result[card.listId]?.push(card.id);
  return result;
}

function findContainer(id: UniqueIdentifier, state: Containers): string | undefined {
  if (isListDndId(id)) return fromListDndId(id);
  return Object.keys(state).find((listId) => state[listId]?.includes(String(id)));
}

/**
 * Two-step collision for cards, like Trello:
 *  1. the column is the one under the pointer (falling back to the nearest column);
 *  2. inside it, the target is the card whose CENTER is closest to the dragged card's center.
 * Cards therefore swap as soon as the dragged card passes a neighbour's midpoint, instead of only
 * once the pointer touches the neighbour (which felt late and abrupt, especially for tall cards).
 */
function pickCollision(args: Parameters<CollisionDetection>[0], containers: Containers) {
  if (isListDndId(args.active.id)) {
    return closestCorners({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => isListDndId(c.id)),
    });
  }
  const columns = args.droppableContainers.filter((c) => isListDndId(c.id));
  const column =
    pointerWithin({ ...args, droppableContainers: columns })[0] ?? closestCorners({ ...args, droppableContainers: columns })[0];
  if (!column) return [];

  const ids = new Set(containers[fromListDndId(column.id)] ?? []);
  const cards = args.droppableContainers.filter((c) => ids.has(String(c.id)));
  if (cards.length === 0) return [column];
  const nearest = closestCenter({ ...args, droppableContainers: cards })[0];
  return nearest ? [nearest] : [column];
}

/**
 * Multi-container drag & drop for the board. While dragging, card placement lives in
 * local state; on drop the change is committed through optimistic mutations.
 *
 * @param lists sorted visible lists
 * @param cards sorted visible (filtered) cards
 */
export function useKanbanDnd(projectId: string, lists: ListDTO[], cards: CardSummary[]) {
  const derived = useMemo(() => buildContainers(lists, cards), [lists, cards]);
  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const [dragState, setDragState] = useState<Containers | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const moveCard = useMoveCard(projectId);
  const moveList = useMoveList(projectId);

  // After a drop the optimistic cache update reaches React a tick later than our own state reset.
  // Clearing the local drag state immediately would flash the card back into its old column (and
  // leave the source column animating). So we keep showing the dropped layout until fresh data arrives.
  const [listOrder, setListOrder] = useState<string[] | null>(null);
  const awaitingSync = useRef(false);
  const settle = () => {
    awaitingSync.current = false;
    setDragState(null);
    setListOrder(null);
  };
  useEffect(() => {
    if (awaitingSync.current) settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derived, lists]);
  useEffect(() => {
    if (dragState === null && listOrder === null) return;
    if (activeId) return;
    // Safety net: never keep a stale layout if no update arrives (e.g. request rejected silently).
    const t = window.setTimeout(settle, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragState, listOrder, activeId]);

  const containers = dragState ?? derived;
  const containersRef = useRef(containers);
  containersRef.current = containers;
  const collisionDetection = useCallback<CollisionDetection>((args) => pickCollision(args, containersRef.current), []);
  const orderedLists = useMemo(() => {
    if (!listOrder) return lists;
    const byId = new Map(lists.map((l) => [l.id, l]));
    return listOrder.flatMap((id) => byId.get(id) ?? []);
  }, [lists, listOrder]);

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    if (!isListDndId(active.id)) setDragState(derived);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || isListDndId(active.id)) return;
    setDragState((prev) => {
      const state = prev ?? derived;
      const from = findContainer(active.id, state);
      const to = findContainer(over.id, state);
      if (!from || !to || from === to) return prev;
      const target = [...(state[to] ?? [])];
      const overIndex = isListDndId(over.id) ? -1 : target.indexOf(String(over.id));
      // Enter after the hovered card when the dragged card's center is below that card's center.
      const translated = active.rect.current.translated;
      const below = Boolean(translated) && overIndex >= 0 && translated!.top + translated!.height / 2 > over.rect.top + over.rect.height / 2;
      target.splice(overIndex < 0 ? target.length : overIndex + (below ? 1 : 0), 0, String(active.id));
      return {
        ...state,
        [from]: (state[from] ?? []).filter((id) => id !== String(active.id)),
        [to]: target,
      };
    });
  };

  const commitList = (activeListId: string, overId: UniqueIdentifier) => {
    const overListId = isListDndId(overId) ? fromListDndId(overId) : cardById.get(String(overId))?.listId;
    const from = lists.findIndex((l) => l.id === activeListId);
    const to = lists.findIndex((l) => l.id === overListId);
    if (from < 0 || to < 0 || from === to) return false;
    const ordered = arrayMove(lists, from, to);
    setListOrder(ordered.map((l) => l.id));
    const prev = ordered[to - 1] ?? null;
    const next = ordered[to + 1] ?? null;
    moveList({
      list: lists[from]!,
      prevId: prev?.id ?? null,
      nextId: next?.id ?? null,
      prevPosition: prev?.position ?? null,
      nextPosition: next?.position ?? null,
    });
    return true;
  };

  const commitCard = (cardId: string, overId: UniqueIdentifier) => {
    const state = dragState ?? derived;
    const listId = findContainer(cardId, state);
    const card = cardById.get(cardId);
    if (!listId || !card) return false;

    let ids = state[listId] ?? [];
    const overIndex = ids.indexOf(String(overId));
    if (overIndex >= 0 && String(overId) !== cardId) ids = arrayMove(ids, ids.indexOf(cardId), overIndex);

    const index = ids.indexOf(cardId);
    const prev = cardById.get(ids[index - 1] ?? '') ?? null;
    const next = cardById.get(ids[index + 1] ?? '') ?? null;

    const original = derived[card.listId] ?? [];
    const originalIndex = original.indexOf(cardId);
    const unchanged =
      card.listId === listId &&
      (original[originalIndex - 1] ?? null) === (prev?.id ?? null) &&
      (original[originalIndex + 1] ?? null) === (next?.id ?? null);
    if (unchanged) return false;

    moveCard({
      card: { ...card, listId },
      prevId: prev?.id ?? null,
      nextId: next?.id ?? null,
      prevPosition: prev?.position ?? null,
      nextPosition: next?.position ?? null,
    });
    return true;
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    const committed = over
      ? isListDndId(active.id)
        ? commitList(fromListDndId(active.id), over.id)
        : commitCard(String(active.id), over.id)
      : false;
    if (committed) {
      // Keep the dropped layout on screen until the updated board data arrives (see above).
      awaitingSync.current = true;
    } else {
      setDragState(null);
    }
  };

  const onDragCancel = () => {
    setActiveId(null);
    settle();
  };

  const activeCard = activeId && !isListDndId(activeId) ? (cardById.get(activeId) ?? null) : null;
  const activeList = activeId && isListDndId(activeId) ? (lists.find((l) => l.id === fromListDndId(activeId)) ?? null) : null;

  return {
    containers,
    collisionDetection,
    orderedLists,
    cardById,
    activeCard,
    activeList,
    handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel },
  };
}
