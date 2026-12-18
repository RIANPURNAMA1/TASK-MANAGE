import { memo, useState } from 'react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { Archive, MoreVertical, Pencil, Plus } from 'lucide-react';
import type { CardSummary, ListDTO } from '@nexus/shared';
import { Menu, MenuItem } from '../../components/ui';
import { useArchiveList, useCreateCard, useRenameList } from './hooks';
import { InlineComposer } from './InlineComposer';
import { SORT_TRANSITION, SortableCard } from './KanbanCard';
import { listDndId } from './useKanbanDnd';

// Phones: a column leaves a sliver of the next one visible, so it is clear the board scrolls.
export const COLUMN_WIDTH = 'w-[min(300px,calc(100vw-4.5rem))] max-md:snap-start';

/** Status dot inferred from common column names; custom columns stay neutral. */
export function columnAccent(name: string): string {
  if (/done|selesai|complete|closed/i.test(name)) return 'bg-success';
  if (/progress|doing|berjalan|dikerjakan|proses/i.test(name)) return 'bg-brand';
  if (/review|qa|test|uji|cek/i.test(name)) return 'bg-warning';
  if (/block|tertahan|hold/i.test(name)) return 'bg-danger';
  if (/to ?do|request|backlog|baru/i.test(name)) return 'bg-danger';
  return 'bg-ink-subtle';
}

interface KanbanColumnProps {
  list: ListDTO;
  cards: CardSummary[];
  canEdit: boolean;
  dndDisabled: boolean;
  onOpenCard: (id: string) => void;
}

export const KanbanColumn = memo(function KanbanColumn({ list, cards, canEdit, dndDisabled, onOpenCard }: KanbanColumnProps) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging, isSorting } = useSortable({
    id: listDndId(list.id),
    data: { type: 'list' },
    disabled: !canEdit,
    transition: SORT_TRANSITION,
  });
  const createCard = useCreateCard(list.projectId);
  const [renaming, setRenaming] = useState(false);
  const [composing, setComposing] = useState(false);

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: isSorting ? transition : undefined }}
      aria-label={`Kolom ${list.name}`}
      className={clsx('flex shrink-0 flex-col', COLUMN_WIDTH, isDragging && 'opacity-40')}
    >
      <header
        {...attributes}
        {...listeners}
        className={clsx(
          'flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 shadow-card',
          canEdit && 'cursor-grab active:cursor-grabbing',
        )}
      >
        <ColumnTitle list={list} editing={renaming} onEditingChange={canEdit ? setRenaming : undefined} />
        <span
          className={clsx(
            'flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums text-white',
            columnAccent(list.name),
          )}
        >
          {cards.length}
        </span>
        {canEdit && (
          <div className="ml-auto" onPointerDown={(e) => e.stopPropagation()}>
            <ColumnMenu list={list} onRename={() => setRenaming(true)} />
          </div>
        )}
      </header>

      <div className="mt-3 flex flex-col gap-3">
        {canEdit && (
          <InlineComposer
            label="Tambah kartu"
            icon={<Plus className="h-4 w-4" />}
            placeholder="Judul kartu…"
            submitLabel="Tambah"
            multiline
            open={composing}
            onOpenChange={setComposing}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-canvas/70 text-[0.8125rem] font-medium text-ink-muted transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand"
            onSubmit={(title) => createCard.mutateAsync({ listId: list.id, title, beforeId: cards[0]?.id ?? null })}
          />
        )}

        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <SortableCard key={card.id} card={card} disabled={dndDisabled} onOpen={onOpenCard} />
          ))}
        </SortableContext>

        {cards.length === 0 && (
          // Also keeps an empty column tall enough to drop cards into.
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-line bg-surface/70 text-caption font-semibold text-ink-subtle">
            Belum ada kartu
          </div>
        )}
      </div>
    </section>
  );
});

function ColumnTitle({
  list,
  editing,
  onEditingChange,
}: {
  list: ListDTO;
  editing: boolean;
  /** Undefined when the viewer cannot rename. */
  onEditingChange?: (editing: boolean) => void;
}) {
  const rename = useRenameList();
  const setEditing = (value: boolean) => onEditingChange?.(value);

  if (!editing) {
    return (
      <h3
        className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold text-ink"
        onDoubleClick={() => setEditing(true)}
        title={list.name}
      >
        {list.name}
      </h3>
    );
  }

  const save = (value: string) => {
    setEditing(false);
    const name = value.trim();
    if (name && name !== list.name) rename.mutate({ id: list.id, name });
  };

  return (
    <input
      autoFocus
      defaultValue={list.name}
      aria-label="Nama kolom"
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => save(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') save(e.currentTarget.value);
        if (e.key === 'Escape') setEditing(false);
      }}
      className="min-w-0 flex-1 rounded-md border border-line-focus bg-surface px-1.5 py-0.5 text-[0.9375rem] font-semibold outline-none"
    />
  );
}

function ColumnMenu({ list, onRename }: { list: ListDTO; onRename: () => void }) {
  const archive = useArchiveList(list.projectId);
  return (
    <Menu
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Menu kolom ${list.name}`}
          className="rounded-lg p-1 text-ink-subtle transition-colors hover:bg-surface hover:text-ink"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
    >
      {(close) => (
        <>
          <MenuItem
            icon={<Pencil />}
            onSelect={() => {
              close();
              onRename();
            }}
          >
            Ubah nama
          </MenuItem>
          <MenuItem
            icon={<Archive />}
            danger
            onSelect={() => {
              close();
              archive.mutate(list);
            }}
          >
            Arsipkan kolom
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
