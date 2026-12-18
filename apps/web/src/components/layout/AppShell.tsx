import { useEffect, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Menu as MenuIcon, PanelLeftOpen, Search, SquarePen } from 'lucide-react';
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
import { AppSidebar } from './AppSidebar';
import { QuickTaskModal } from './QuickTaskModal';

/** Authenticated layout: single sidebar + main canvas. */
export function AppShell() {
  useRealtimeSync();
  useChatRealtime();
  useUnreadBadge();
  useAgentRealtime();
  const { pathname } = useLocation();
  const drawerOpen = useUiStore((s) => s.navDrawerOpen);
  const setDrawerOpen = useUiStore((s) => s.setNavDrawerOpen);
  const sidebarHidden = useUiStore((s) => s.sidebarHidden);
  const setSidebarHidden = useUiStore((s) => s.setSidebarHidden);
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

  // Ctrl/Cmd + B hides or shows the sidebar on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarHidden(!useUiStore.getState().sidebarHidden);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setSidebarHidden]);

  return (
    <div className="h-full overflow-hidden bg-surface">
    <div className="flex h-full flex-col overflow-hidden bg-surface lg:flex-row">
      {/* Mobile top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 lg:hidden">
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
        <div className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] lg:hidden" aria-hidden onClick={() => setDrawerOpen(false)} />
      )}
      {/* Sidebar: off-canvas drawer on mobile, regular column from md up. */}
      <div
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex bg-surface shadow-modal',
          // From lg up it sits above <main> so sidebar popovers (profile, notifications) are never covered.
          // The wrapper reserves the 72px rail; the sidebar inside widens over the content on hover.
          'lg:relative lg:z-30 lg:w-[72px] lg:shrink-0 lg:max-w-none lg:shadow-none',
          // Transform only on mobile while closed. Any transform (even lg:translate-x-0) creates a
          // stacking context, so <main> would paint over the sidebar's popovers and trap `fixed` popovers.
          !drawerOpen && 'max-lg:invisible max-lg:-translate-x-full',
          sidebarHidden && 'lg:hidden',
        )}
      >
        <AppSidebar />
      </div>
      <main className="bg-panel-glow relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-surface">
        {sidebarHidden && (
          <button
            type="button"
            onClick={() => setSidebarHidden(false)}
            aria-label="Tampilkan sidebar (Ctrl+B)"
            title="Tampilkan sidebar (Ctrl+B)"
            className="fixed left-3 top-3 z-30 hidden h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted shadow-card transition-colors hover:bg-canvas-deep hover:text-ink lg:flex"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          </button>
        )}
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
