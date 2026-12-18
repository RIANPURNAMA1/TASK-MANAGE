import { memo, type ReactNode } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { Archive, CheckCircle2, ListChecks, MessageSquare, MoreVertical, Paperclip, RotateCcw, SquareArrowOutUpRight } from 'lucide-react';
import type { CardSummary } from '@nexus/shared';
import { AvatarStack, Menu, MenuItem, MenuSeparator } from '../../components/ui';
import { readableTextOn } from '../../lib/color';
import { useCardMutations } from '../card/hooks';
import { DueMeta, PriorityIcon } from './CardBits';

/**
 * Kanban card: solid label pills, title, description excerpt and subtasks, then a footer
 * with people on the left and activity counters on the right.
 * `placeholder` renders the dashed slot left behind while the card is being dragged.
 */
export const CardTile = memo(function CardTile({
  card,
  placeholder,
  overlay,
  onOpen,
  interactive = false,
  context,
}: {
  card: CardSummary;
  /** Extra line under the title (e.g. project breadcrumb on My Tasks). */
  context?: ReactNode;
  placeholder?: boolean;
  overlay?: boolean;
  onOpen?: (id: string) => void;
  /** Shows the ⋮ menu (not in the drag overlay). */
  interactive?: boolean;
}) {
  const done = Boolean(card.completedAt);

  return (
    <article
      className={clsx(
        'relative rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-200',
        placeholder
          ? 'border-dashed border-line-strong bg-transparent [&>*]:invisible'
          : overlay
            ? 'rotate-[2deg] border-line shadow-[0_20px_40px_-12px_rgba(15,23,42,0.25)]'
            : 'border-line shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-brand-border hover:shadow-[0_8px_24px_-12px_rgba(38,82,160,0.28)]',
      )}
    >
      <div className="px-4 pb-2 pt-3.5">
        {interactive && onOpen && <CardMenu card={card} onOpen={onOpen} />}

        <div className="mb-2.5 flex min-h-[20px] items-center gap-2 pr-7 text-[0.75rem] font-medium text-ink-subtle">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
          {card.dueDate ? <DueMeta dueDate={card.dueDate} completedAt={card.completedAt} /> : <span>Tanpa tenggat</span>}
        </div>

        {card.labels.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-1.5 pr-7">
            {card.labels.map((l) => (
              <span
                key={l.id}
                className="inline-flex h-[22px] max-w-[150px] items-center rounded-full px-2.5 text-[11px] font-bold"
                style={{ backgroundColor: l.color, color: readableTextOn(l.color) }}
              >
                <span className="truncate">{l.name}</span>
              </span>
            ))}
          </div>
        )}

        <h4
          className={clsx(
            'flex items-start gap-1.5 text-[0.875rem] font-semibold leading-snug',
            done ? 'text-ink-subtle' : 'text-ink',
          )}
        >
          {done && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Selesai" />}
          <span className="line-clamp-3 min-w-0 [overflow-wrap:anywhere]">{card.title}</span>
        </h4>

        {context && <div className="mt-1.5 text-caption text-ink-subtle">{context}</div>}

        {card.excerpt && (
          <p className="mt-1.5 line-clamp-3 text-[0.8125rem] leading-relaxed text-ink-subtle [overflow-wrap:anywhere]">
            {card.excerpt}
          </p>
        )}

        {card.checklist.total > 0 && (
          <div className="mt-3 flex items-center gap-2 text-[0.75rem] text-ink-subtle" aria-label={`Subtask ${card.checklist.done} dari ${card.checklist.total} selesai`}>
            <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>Subtask</span>
            <span className="flex min-w-0 flex-1 gap-1" aria-hidden>
              {Array.from({ length: Math.min(card.checklist.total, 10) }, (_, i) => (
                <span
                  key={i}
                  className={clsx(
                    'h-1 min-w-0 flex-1 rounded-full',
                    i < Math.round((card.checklist.done / card.checklist.total) * Math.min(card.checklist.total, 10))
                      ? 'bg-brand'
                      : 'bg-line-strong',
                  )}
                />
              ))}
            </span>
            <span className="tabular-nums">
              {String(card.checklist.done).padStart(2, '0')}/{String(card.checklist.total).padStart(2, '0')}
            </span>
          </div>
        )}
      </div>

      <footer className="flex min-h-[44px] items-center justify-between gap-2 px-4 pb-3.5">
        <div className="flex items-center gap-3 text-[0.75rem] font-medium text-ink-subtle">
          <PriorityIcon priority={card.priority} />
          <span className="inline-flex items-center gap-1 tabular-nums" title={`${card.commentCount} komentar`}>
            <MessageSquare className="h-3.5 w-3.5" aria-hidden />
            {String(card.commentCount).padStart(2, '0')}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums" title={`${card.attachmentCount} lampiran`}>
            <Paperclip className="h-3.5 w-3.5" aria-hidden />
            {String(card.attachmentCount).padStart(2, '0')}
          </span>
        </div>
        {card.assignees.length > 0 ? (
          <AvatarStack users={card.assignees} size="md" max={3} />
        ) : (
          <span className="text-caption font-medium text-ink-subtle">Belum ditugaskan</span>
        )}
      </footer>
    </article>
  );
});

/** ⋮ menu. Its items (and their mutation hooks) only mount while the menu is open. */
function CardMenu({ card, onOpen }: { card: CardSummary; onOpen: (id: string) => void }) {
  return (
    <div
      className="absolute right-2.5 top-3"
      // Keep clicks on the menu from opening the card or starting a drag.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <Menu
        className="w-52"
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={toggle}
            aria-label={`Aksi untuk ${card.title}`}
            className={clsx(
              'rounded-lg p-1 text-ink-subtle transition-colors hover:bg-canvas-deep hover:text-ink',
              open && 'bg-canvas-deep text-ink',
            )}
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        )}
      >
        {(close) => <CardMenuItems card={card} onOpen={onOpen} close={close} />}
      </Menu>
    </div>
  );
}

function CardMenuItems({ card, onOpen, close }: { card: CardSummary; onOpen: (id: string) => void; close: () => void }) {
  const { update, archive } = useCardMutations(card.id);
  const done = Boolean(card.completedAt);
  return (
    <>
      <MenuItem icon={<SquareArrowOutUpRight />} onSelect={() => (close(), onOpen(card.id))}>
        Buka detail
      </MenuItem>
      <MenuItem
        icon={done ? <RotateCcw /> : <CheckCircle2 />}
        onSelect={() => (close(), update.mutate({ completed: !done }))}
      >
        {done ? 'Buka kembali' : 'Tandai selesai'}
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Archive />} danger onSelect={() => (close(), archive.mutate(true))}>
        Arsipkan kartu
      </MenuItem>
    </>
  );
}

/** Settles a displaced card smoothly (default dnd-kit easing feels abrupt on long lists). */
export const SORT_TRANSITION = { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' } as const;

export const SortableCard = memo(function SortableCard({
  card,
  disabled,
  onOpen,
}: {
  card: CardSummary;
  disabled: boolean;
  onOpen: (id: string) => void;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging, isSorting } = useSortable({
    id: card.id,
    data: { type: 'card' },
    disabled,
    transition: SORT_TRANSITION,
  });

  return (
    <div
      ref={setNodeRef}
      // No transition once the drop is done: the layout already holds the final order, and animating the
      // leftover transforms is what made cards in the source column look like they were still moving.
      style={{ transform: CSS.Translate.toString(transform), transition: isSorting ? transition : undefined }}
      {...attributes}
      {...listeners}
      role="button"
      aria-label={`Buka kartu ${card.title}`}
      onClick={() => onOpen(card.id)}
      onKeyDown={(e) => {
        // Enter opens the card; Space (handled by dnd-kit) picks it up for keyboard dragging.
        if (e.key === 'Enter') onOpen(card.id);
        else listeners?.onKeyDown?.(e);
      }}
      className={clsx('rounded-2xl outline-none', disabled ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}
    >
      <CardTile card={card} placeholder={isDragging} onOpen={onOpen} interactive={!disabled} />
    </div>
  );
});

