import { create } from 'zustand';

export interface NotificationPopup {
  id: string;
  title: string;
  body?: string;
  /** Route opened by the "Buka" button. */
  path?: string | null;
}

interface PopupState {
  popups: NotificationPopup[];
  push: (popup: NotificationPopup) => void;
  dismiss: (id: string) => void;
}

const MAX_VISIBLE = 3;

export const useNotificationPopups = create<PopupState>((set) => ({
  popups: [],
  push: (popup) =>
    set((s) =>
      s.popups.some((p) => p.id === popup.id) ? s : { popups: [popup, ...s.popups].slice(0, MAX_VISIBLE) },
    ),
  dismiss: (id) => set((s) => ({ popups: s.popups.filter((p) => p.id !== id) })),
}));
