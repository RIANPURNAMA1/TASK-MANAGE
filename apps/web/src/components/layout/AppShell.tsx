import { useEffect, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Menu as MenuIcon, Search, SquarePen } from 'lucide-react';
import { useUiStore } from '../../stores/ui';
import logoMark from '../../assets/logo-mark.png';
import { AgentPanel, AgentShortcut } from '../../features/agent/AgentPanel';
import { useAgentRealtime } from '../../features/agent/hooks';
import { CardModal } from '../../features/card/CardModal';
import { DesktopBridge } from '../../features/desktop/DesktopBridge';
import { useChatRealtime } from '../../features/chat/useChatRealtime';
import { useUnreadBadge } from '../../features/notifications/hooks';
import { useRealtimeSync } from '../../lib/useRealtimeSync';
import { NotificationPopups } from '../../features/notifications/NotificationPopups';
import { CommandPalette } from './CommandPalette';
import { AppRail } from './AppRail';
import { ProjectSidebar } from './ProjectSidebar';
import { QuickTaskModal } from './QuickTaskModal';

/** Sections whose pages carry their own sub-navigation, so the project sidebar is hidden. */
const OWN_SUBNAV = ['/chat', '/divisions', '/settings', '/admin'];

/** Authenticated layout: icon rail + project sidebar + main canvas. */
export function AppShell() {
  useRealtimeSync();
  useChatRealtime();
  useUnreadBadge();
  useAgentRealtime();
  const { pathname } = useLocation();
  const showProjects = !OWN_SUBNAV.some((prefix) => pathname.startsWith(prefix));
  const drawerOpen = useUiStore((s) => s.navDrawerOpen);
  const setDrawerOpen = useUiStore((s) => s.setNavDrawerOpen);
  const openPalette = useUiStore((s) => s.setCommandPaletteOpen);
  const openQuickTask = useUiStore((s) => s.setQuickTaskOpen);

  // Close the mobile drawer after navigating, and on Escape.
  useEffect(() => setDrawerOpen(false), [pathname, setDrawerOpen]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen, setDrawerOpen]);

  return (
    <div className="flex h-full flex-col overflow-hidden md:flex-row">
      {/* Mobile top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 md:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Buka menu navigasi"
          aria-expanded={drawerOpen}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-canvas-deep"
        >
          <MenuIcon className="h-6 w-6" />
        </button>
        <img src={logoMark} alt="" className="h-8 w-8 select-none" draggable={false} />
        <span className="min-w-0 flex-1 truncate px-1 text-h3 font-semibold text-ink">Mendunia Workbase</span>
        <button
          type="button"
          onClick={() => openPalette(true)}
          aria-label="Cari"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-canvas-deep"
        >
          <Search className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openQuickTask(true)}
          aria-label="Buat tugas baru"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white hover:bg-brand-hover"
        >
          <SquarePen className="h-5 w-5" />
        </button>
      </header>

      {/* Backdrop for the mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] md:hidden" aria-hidden onClick={() => setDrawerOpen(false)} />
      )}
      {/* Rail + project list: off-canvas drawer on mobile, regular columns from md up. */}
      <div
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex max-w-[calc(100vw-2.5rem)] bg-surface shadow-modal',
          'md:static md:z-auto md:max-w-none md:shadow-none',
          // Transform only on mobile while closed. Any transform (even md:translate-x-0) creates a
          // stacking context, so <main> would paint over the rail's tooltips and trap `fixed` popovers.
          !drawerOpen && 'max-md:invisible max-md:-translate-x-full',
        )}
      >
        <AppRail />
        {showProjects && <ProjectSidebar />}
      </div>
      <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-paper">
        <Outlet />
      </main>
      <AgentPanel />
      <AgentShortcut />
      <CardModal />
      <DesktopBridge />
      <NotificationPopups />
      <CommandPalette />
      <QuickTaskModal />
    </div>
  );
}

/** Optional left sub-navigation column (240–280px) used by section pages. */
export function SubNavLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="max-h-[40%] shrink-0 overflow-y-auto border-b border-line bg-surface md:max-h-none md:w-subnav md:border-b-0 md:border-r">
        {nav}
      </aside>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
