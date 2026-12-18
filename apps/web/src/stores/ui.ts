import { create } from 'zustand';

interface UiState {
  commandPaletteOpen: boolean;
  quickTaskOpen: boolean;
  /** Mobile navigation drawer (icon rail + project list). Ignored on md+ screens. */
  navDrawerOpen: boolean;
  setNavDrawerOpen: (open: boolean) => void;
  /** Desktop (md+): sidebar hidden by the user. Persisted in localStorage. */
  sidebarHidden: boolean;
  setSidebarHidden: (hidden: boolean) => void;
  /** Preset due day (`yyyy-MM-dd`) when the quick-task form is opened from the calendar. */
  quickTaskDate: string | null;
  setCommandPaletteOpen: (open: boolean) => void;
  setQuickTaskOpen: (open: boolean) => void;
  openQuickTaskOn: (date: string) => void;
}

const HIDDEN_KEY = 'workbase.sidebarHidden';
const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

export const useUiStore = create<UiState>((set) => ({
  commandPaletteOpen: false,
  quickTaskOpen: false,
  navDrawerOpen: false,
  setNavDrawerOpen: (navDrawerOpen) => set({ navDrawerOpen }),
  sidebarHidden: readHidden(),
  setSidebarHidden: (sidebarHidden) => {
    try {
      localStorage.setItem(HIDDEN_KEY, sidebarHidden ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    set({ sidebarHidden });
  },
  quickTaskDate: null,
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setQuickTaskOpen: (quickTaskOpen) => set(quickTaskOpen ? { quickTaskOpen } : { quickTaskOpen, quickTaskDate: null }),
  openQuickTaskOn: (quickTaskDate) => set({ quickTaskOpen: true, quickTaskDate }),
}));
