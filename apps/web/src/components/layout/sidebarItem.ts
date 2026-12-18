import clsx from 'clsx';

/** Shared look for every sidebar row: 44px tall on touch screens, 40px from md up; brand tint when active. */
export function sidebarRowClass(active: boolean): string {
  return clsx(
    'sb-gap0 group relative flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[0.9rem] transition-colors lg:h-10',
    '[&_svg]:h-[19px] [&_svg]:w-[19px] [&_svg]:shrink-0 [&_svg]:stroke-[1.75]',
    active
      ? 'border border-white/80 bg-surface/75 font-semibold text-ink shadow-card backdrop-blur-md dark:border-white/10 [&_svg]:text-brand'
      : 'border border-transparent font-medium text-ink-muted hover:bg-surface/50 hover:text-ink',
  );
}
