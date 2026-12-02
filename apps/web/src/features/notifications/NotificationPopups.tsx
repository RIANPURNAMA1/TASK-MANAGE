import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { useNotificationPopups, type NotificationPopup } from './popupStore';

const AUTO_CLOSE_MS = 10_000;

/** Banner cards at the top-center of the screen for incoming notifications (all screen sizes). */
export function NotificationPopups() {
  const popups = useNotificationPopups((s) => s.popups);
  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:top-5"
    >
      {popups.map((p) => (
        <PopupCard key={p.id} popup={p} />
      ))}
    </div>
  );
}

function PopupCard({ popup }: { popup: NotificationPopup }) {
  const dismiss = useNotificationPopups((s) => s.dismiss);
  const navigate = useNavigate();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => dismiss(popup.id), AUTO_CLOSE_MS);
    return () => clearTimeout(t);
  }, [paused, popup.id, dismiss]);

  const open = () => {
    if (popup.path) navigate(popup.path);
    dismiss(popup.id);
  };

  return (
    <div
      role="alert"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-brand-border bg-surface p-4 shadow-modal ring-1 ring-brand/10 notif-pop-in"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand">
        <Bell className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{popup.title}</p>
        {popup.body && <p className="mt-0.5 line-clamp-3 text-body text-ink-muted [overflow-wrap:anywhere]">{popup.body}</p>}
        {popup.path && (
          <button
            type="button"
            onClick={open}
            className="mt-2.5 inline-flex h-8 items-center rounded-lg bg-brand px-3 text-[0.8125rem] font-semibold text-white hover:bg-brand-hover"
          >
            Buka
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismiss(popup.id)}
        aria-label="Tutup notifikasi"
        className="-mr-1 -mt-1 rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-deep hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
