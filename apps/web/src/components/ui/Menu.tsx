import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';

interface MenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  /** `below` (default) drops down; `side-start`/`side-end` open to the right, aligned top/bottom (icon rail). */
  placement?: 'below' | 'side-start' | 'side-end';
  /** Render the panel in a portal on <body> (escapes sticky/overflow/stacking contexts), anchored under the trigger. */
  portal?: boolean;
  className?: string;
}

const PLACEMENT = {
  below: { left: 'left-0 top-full mt-1.5', right: 'right-0 top-full mt-1.5' },
  'side-start': { left: 'left-full top-0 ml-3 max-md:fixed max-md:inset-x-3 max-md:bottom-auto max-md:left-3 max-md:top-16 max-md:ml-0 max-md:w-auto', right: 'left-full top-0 ml-3 max-md:fixed max-md:inset-x-3 max-md:bottom-auto max-md:left-3 max-md:top-16 max-md:ml-0 max-md:w-auto' },
  'side-end': { left: 'left-full bottom-0 ml-3 max-md:fixed max-md:inset-x-3 max-md:bottom-auto max-md:left-3 max-md:top-16 max-md:ml-0 max-md:w-auto', right: 'left-full bottom-0 ml-3 max-md:fixed max-md:inset-x-3 max-md:bottom-auto max-md:left-3 max-md:top-16 max-md:ml-0 max-md:w-auto' },
} as const;

/** Click-to-open popover menu. Closes on outside click and Escape. */
export function Menu({ trigger, children, align = 'right', placement = 'below', portal, className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (!open || !portal) return;
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect();
      if (!r) return;
      setPos(
        align === 'right'
          ? { top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) }
          : { top: r.bottom + 6, left: Math.max(8, r.left) },
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, portal, align]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open &&
        (portal ? (
          createPortal(
            <div
              ref={panelRef}
              role="menu"
              style={pos}
              className={clsx(
                'fixed z-[80] max-h-[calc(100vh-5rem)] min-w-[180px] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-card-hover',
                className,
              )}
            >
              {children(close)}
            </div>,
            document.body,
          )
        ) : (
          <div
            role="menu"
            className={clsx(
              'absolute z-40 min-w-[180px] rounded-xl border border-line bg-surface p-1 shadow-card-hover',
              PLACEMENT[placement][align],
              className,
            )}
          >
            {children(close)}
          </div>
        ))}
    </div>
  );
}

export function MenuItem({
  onSelect,
  icon,
  children,
  danger,
  disabled,
}: {
  onSelect: () => void;
  icon?: ReactNode;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className={clsx(
        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-body font-medium disabled:opacity-50',
        danger ? 'text-danger-ink hover:bg-danger-soft' : 'text-ink hover:bg-canvas-deep',
      )}
    >
      {icon && <span className="text-ink-subtle [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
      {children}
    </button>
  );
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-line-subtle" />;
}
