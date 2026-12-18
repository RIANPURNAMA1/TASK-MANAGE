import { useMemo, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  CircleCheck,
  Folder,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Sun,
  UsersRound,
  PanelLeftClose,
  X,
} from 'lucide-react';
import { ORG_ROLE_LABEL, isOrgAdmin, type ProjectDTO } from '@nexus/shared';
import { useLogout } from '../../features/auth/hooks';
import { useChannelsQuery, useChatUnreadTotal } from '../../features/chat/hooks';
import { useProjectsQuery } from '../../features/projects/hooks';
import { useAgentUi } from '../../features/agent/store';
import { useCurrentUser } from '../../stores/auth';
import { useThemeStore } from '../../stores/theme';
import { useUiStore } from '../../stores/ui';
import { Avatar, Menu, MenuItem, MenuSeparator, Skeleton } from '../ui';
import { NotificationBell } from './NotificationBell';
import { ProjectGlyph } from './ProjectGlyph';
import { sidebarRowClass } from './sidebarItem';
import logoMark from '../../assets/logo-mark.png';

interface NavEntry {
  label: string;
  to: string;
  icon: ReactNode;
  /** Other path prefixes that also mark this entry active. */
  match?: string[];
  badge?: number;
}

function CountPill({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <span
      className="sb-pill flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white"
      aria-label={`${count} ${label}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function NavRow({ entry }: { entry: NavEntry }) {
  const { pathname } = useLocation();
  return (
    <NavLink
      to={entry.to}
      className={({ isActive }) => sidebarRowClass(isActive || Boolean(entry.match?.some((p) => pathname.startsWith(p))))}
    >
      {entry.icon}
      <span className="sb-shrink min-w-0 flex-1 truncate">{entry.label}</span>
      <CountPill count={entry.badge ?? 0} label="pesan belum dibaca" />
    </NavLink>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return <p className="sb-heading px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-subtle">{children}</p>;
}

function SectionHeading({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="sb-heading flex min-h-9 w-full items-center gap-1.5 px-3 pt-3 text-caption font-bold uppercase tracking-[0.08em] text-ink-subtle hover:text-ink"
    >
      <ChevronDown className={clsx('h-3.5 w-3.5 shrink-0 transition-transform', !open && '-rotate-90')} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function ProjectRow({ project, unread }: { project: ProjectDTO; unread: number }) {
  return (
    <NavLink to={`/projects/${project.id}`} className={({ isActive }) => sidebarRowClass(isActive)}>
      <ProjectGlyph color={project.color} />
      <span className="sb-shrink min-w-0 flex-1 truncate">{project.name}</span>
      <CountPill count={unread} label="pesan belum dibaca" />
    </NavLink>
  );
}

/**
 * The single app sidebar: brand, search + quick task, module navigation, projects grouped by
 * division, and the account footer. On mobile it is rendered inside the off-canvas drawer.
 */
export function AppSidebar() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const chatUnread = useChatUnreadTotal();
  const projects = useProjectsQuery();
  const channels = useChannelsQuery();
  const openPalette = useUiStore((s) => s.setCommandPaletteOpen);
  const openQuickTask = useUiStore((s) => s.setQuickTaskOpen);
  const setDrawerOpen = useUiStore((s) => s.setNavDrawerOpen);
  const setSidebarHidden = useUiStore((s) => s.setSidebarHidden);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const unreadByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of channels.data ?? []) if (c.project) map.set(c.project.id, c.unreadCount);
    return map;
  }, [channels.data]);

  const groups = useMemo(() => {
    const byDivision = new Map<string, { name: string; projects: ProjectDTO[] }>();
    for (const p of projects.data ?? []) {
      const group = byDivision.get(p.divisionId) ?? { name: p.divisionName, projects: [] };
      group.projects.push(p);
      byDivision.set(p.divisionId, group);
    }
    return [...byDivision.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name));
  }, [projects.data]);

  const toggle = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));

  const mainEntries: NavEntry[] = [
    { label: 'Dashboard', to: '/dashboard', icon: <LayoutGrid /> },
    { label: 'Chat Tim', to: '/chat', icon: <MessageCircle />, badge: chatUnread },
    { label: 'Board Proyek', to: '/projects', icon: <Folder />, match: ['/projects'] },
    { label: 'Tugas Saya', to: '/my-tasks', icon: <CircleCheck /> },
    { label: 'Kalender', to: '/calendar', icon: <CalendarDays /> },
  ];

  return (
    <aside
      aria-label="Navigasi utama"
      className="sb relative flex h-full max-lg:w-[min(288px,calc(100vw-3rem))] shrink-0 flex-col border-r border-white/50 dark:border-white/10 lg:absolute lg:inset-y-0 lg:left-0 lg:z-10"
    >
      {/* Glass backdrop: soft gradient blobs, frosted by a blur layer. Kept in its own clipped layer so popovers can still overflow the sidebar. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand/[0.12] via-surface to-info/[0.12] dark:from-brand/25 dark:via-canvas-deep dark:to-info/20" />
        <div className="absolute -left-16 -top-20 h-64 w-64 rounded-full bg-brand/35 blur-3xl dark:bg-brand/40" />
        <div className="absolute -right-20 top-1/3 h-56 w-56 rounded-full bg-info/25 blur-3xl dark:bg-info/25" />
        <div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-[#8b5cf6]/25 blur-3xl dark:bg-[#8b5cf6]/25" />
        <div className="absolute inset-0 bg-surface/50 backdrop-blur-2xl dark:bg-canvas/50" />
        <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-white/70 to-transparent dark:via-white/15" />
      </div>

      {/* Brand */}
      <div className="sb-row flex items-center gap-2.5 px-4 pb-2 pt-4">
        <NavLink to="/dashboard" className="sb-row flex min-w-0 flex-1 items-center gap-2.5" title={user.organization.name}>
          <img src={logoMark} alt="" className="h-9 w-9 min-w-9 shrink-0 select-none" draggable={false} />
          <span className="sb-shrink min-w-0">
            <span className="block truncate text-h3 font-bold leading-tight text-ink">Mendunia Workbase</span>
            <span className="block truncate text-caption text-ink-subtle">{user.organization.name}</span>
          </span>
        </NavLink>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Tutup menu navigasi"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface/60 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setSidebarHidden(true)}
          aria-label="Sembunyikan sidebar (Ctrl+B)"
          title="Sembunyikan sidebar (Ctrl+B)"
          className="sb-shrink hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-subtle transition-colors hover:bg-surface/60 hover:text-ink lg:flex"
        >
          <PanelLeftClose className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Search + quick task */}
      <div className="sb-row flex items-center gap-2 px-4 pb-2 pt-1">
        <button
          type="button"
          onClick={() => openPalette(true)}
          className="sb-gap0 flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/70 bg-surface/60 px-3 text-ink-subtle shadow-card backdrop-blur-md transition-colors hover:bg-surface/80 dark:border-white/10"
        >
          <Search className="h-[18px] w-[18px] shrink-0" />
          <span className="sb-shrink flex-1 truncate text-left text-[0.875rem]">Cari…</span>
          <kbd className="sb-shrink hidden rounded-md border border-line bg-surface px-1.5 font-sans text-[11px] font-medium lg:block">Ctrl K</kbd>
        </button>
        <button
          type="button"
          onClick={() => openQuickTask(true)}
          aria-label="Buat tugas baru"
          title="Buat tugas baru"
          className="sb-shrink flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-info text-white shadow-[0_8px_20px_-6px_rgba(38,82,160,0.65)] ring-1 ring-white/30 transition hover:brightness-110 [&_svg]:h-5 [&_svg]:w-5"
        >
          <SquarePen />
        </button>
      </div>

      {/* Scrollable navigation */}
      <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <GroupLabel>Menu</GroupLabel>
        <div className="space-y-0.5">
          {mainEntries.map((entry) => (
            <NavRow key={entry.to} entry={entry} />
          ))}
          <NotificationBell />
          <NavRow entry={{ label: 'Divisi & Proyek', to: '/divisions', icon: <UsersRound /> }} />
        </div>

        <GroupLabel>Proyek</GroupLabel>

        {projects.isPending && (
          <div className="space-y-2 px-3 pt-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        )}

        {groups.map(([divisionId, group]) => (
          <div key={divisionId}>
            <SectionHeading label={group.name} open={!collapsed[divisionId]} onToggle={() => toggle(divisionId)} />
            {!collapsed[divisionId] && (
              <div className="space-y-0.5 pt-1">
                {group.projects.map((p) => (
                  <ProjectRow key={p.id} project={p} unread={unreadByProject.get(p.id) ?? 0} />
                ))}
              </div>
            )}
          </div>
        ))}

        {projects.data?.length === 0 && (
          <p className="px-3 pt-4 text-body text-ink-subtle">Belum ada proyek yang bisa Anda akses.</p>
        )}

        {user.orgRole !== 'GUEST' && (
          <button
            type="button"
            onClick={() => navigate('/divisions')}
            className="sb-gap0 mt-3 flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[0.875rem] font-medium text-ink-subtle transition-colors hover:bg-surface/60 hover:text-ink"
          >
            <Plus className="h-[19px] w-[19px] shrink-0" /> <span className="sb-shrink min-w-0 flex-1 truncate text-left">Proyek Baru</span>
          </button>
        )}
      </nav>

      {/* Settings block */}
      <div className="space-y-0.5 px-3 pb-2">
        <GroupLabel>Pengaturan</GroupLabel>
        {isOrgAdmin(user.orgRole) && <NavRow entry={{ label: 'Admin organisasi', to: '/admin', icon: <ShieldCheck /> }} />}
        <NavRow entry={{ label: 'Pengaturan', to: '/settings', icon: <Settings /> }} />
      </div>

      {/* Account footer */}
      <div className="sb-row flex items-center gap-1 border-t border-white/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <ProfileMenu />
        <AgentToggle />
        <ThemeToggle />
      </div>
    </aside>
  );
}

const iconButton =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors [&_svg]:h-5 [&_svg]:w-5 [&_svg]:stroke-[1.75]';

/** Opens the Personal Agent chat drawer (Ctrl/Cmd + J works from anywhere). */
function AgentToggle() {
  const open = useAgentUi((s) => s.open);
  const toggle = useAgentUi((s) => s.toggle);
  return (
    <>
      <button
        type="button"
        title="Asisten AI (Ctrl+J)"
        onClick={toggle}
        aria-label="Asisten AI"
        aria-pressed={open}
        className={clsx('sb-shrink', iconButton, open ? 'bg-brand-subtle text-brand' : 'text-ink-subtle hover:bg-surface/60 hover:text-ink')}
      >
        <Sparkles />
      </button>
    </>
  );
}

/** One-click light/dark switch. "Ikuti sistem" lives in Pengaturan → Tampilan. */
function ThemeToggle() {
  const resolved = useThemeStore((s) => s.resolved);
  const setMode = useThemeStore((s) => s.setMode);
  const dark = resolved === 'dark';
  const label = dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
  return (
    <>
      <button
        type="button"
        title={label}
        onClick={() => setMode(dark ? 'light' : 'dark')}
        aria-label={label}
        className={clsx('sb-shrink', iconButton, 'text-ink-subtle hover:bg-surface/60 hover:text-ink')}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
    </>
  );
}

function ProfileMenu() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const logout = useLogout();

  return (
    <div className="min-w-0 flex-1">
      <Menu
        placement="side-end"
        className="md:w-64"
        trigger={({ toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-label="Menu profil"
            className="sb-gap0 flex h-11 w-full items-center gap-2.5 rounded-xl px-1.5 text-left transition-colors hover:bg-surface/60"
          >
            <Avatar user={user} size="md" />
            <span className="sb-shrink min-w-0 flex-1">
              <span className="block truncate text-[0.875rem] font-semibold leading-tight text-ink">{user.name}</span>
              <span className="block truncate text-caption text-ink-subtle">{ORG_ROLE_LABEL[user.orgRole]}</span>
            </span>
            <ChevronsUpDown className="sb-shrink h-4 w-4 shrink-0 text-ink-subtle" />
          </button>
        )}
      >
        {(close) => (
          <>
            <div className="px-2.5 py-2">
              <p className="truncate font-bold text-ink">{user.name}</p>
              <p className="truncate text-caption text-ink-subtle">{user.email}</p>
              <p className="mt-1 text-caption font-semibold text-brand">
                {ORG_ROLE_LABEL[user.orgRole]} · {user.organization.name}
              </p>
            </div>
            <MenuSeparator />
            <MenuItem icon={<Settings />} onSelect={() => (close(), navigate('/settings'))}>
              Pengaturan akun
            </MenuItem>
            {isOrgAdmin(user.orgRole) && (
              <MenuItem icon={<ShieldCheck />} onSelect={() => (close(), navigate('/admin'))}>
                Admin organisasi
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={<LogOut />} danger onSelect={() => (close(), logout.mutate())}>
              Keluar
            </MenuItem>
          </>
        )}
      </Menu>
    </div>
  );
}
