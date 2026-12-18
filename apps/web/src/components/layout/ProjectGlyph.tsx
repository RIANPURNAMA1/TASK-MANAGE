import clsx from 'clsx';

/** Outline square in the project's color — the project's "glyph" across the app. */
export function ProjectGlyph({ color, className }: { color: string; className?: string }) {
  return (
    <span
      className={clsx('inline-block shrink-0 rounded-[4px] border-2', className ?? 'h-3.5 w-3.5')}
      style={{ borderColor: color }}
      aria-hidden
    />
  );
}
