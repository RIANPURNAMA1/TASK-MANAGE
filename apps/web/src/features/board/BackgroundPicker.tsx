import { useState } from 'react';
import clsx from 'clsx';
import { Check, ImageIcon, Palette, X } from 'lucide-react';
import type { ProjectDTO } from '@nexus/shared';
import { Menu } from '../../components/ui';
import { BACKGROUND_COLORS, BACKGROUND_PRESETS, backgroundStyle, isHttpsUrl } from '../../lib/boardBackground';
import { useUpdateProject } from '../projects/hooks';

/** Trello-style "Ubah background" popover: gradients, solid colors or an image URL. Managers only. */
export function BackgroundPicker({ project }: { project: ProjectDTO }) {
  const update = useUpdateProject(project.id);
  const current = project.background;
  const [url, setUrl] = useState(current?.startsWith('image:') ? current.slice(6) : '');
  const urlValid = url.trim() === '' || isHttpsUrl(url.trim());

  const apply = (background: string | null) => {
    if (background !== current) update.mutate({ background });
  };

  return (
    <Menu
      portal
      className="w-[min(340px,calc(100vw-2rem))] p-3"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label="Ubah background"
          className={clsx(
            'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-2.5 text-[0.875rem] font-medium transition-colors sm:px-3',
            open ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.06)]' : 'text-ink-muted hover:text-ink',
          )}
        >
          <Palette className="h-[18px] w-[18px]" />
          <span className="max-sm:hidden">Background</span>
        </button>
      )}
    >
      {() => (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.875rem] font-semibold text-ink">Background board</p>
            {current && (
              <button
                type="button"
                onClick={() => apply(null)}
                className="inline-flex items-center gap-1 text-caption font-medium text-ink-subtle hover:text-danger-ink"
              >
                <X className="h-3.5 w-3.5" /> Hapus
              </button>
            )}
          </div>

          <section aria-label="Gradien">
            <p className="mb-1.5 text-caption font-semibold uppercase tracking-wide text-ink-subtle">Gradien</p>
            <div className="grid grid-cols-5 gap-2">
              {BACKGROUND_PRESETS.map((p) => {
                const value = `preset:${p.key}`;
                return (
                  <Swatch key={p.key} label={p.label} selected={current === value} style={backgroundStyle(value)} onClick={() => apply(value)} />
                );
              })}
            </div>
          </section>

          <section aria-label="Warna">
            <p className="mb-1.5 text-caption font-semibold uppercase tracking-wide text-ink-subtle">Warna</p>
            <div className="grid grid-cols-8 gap-2">
              {BACKGROUND_COLORS.map((c) => {
                const value = `color:${c}`;
                return <Swatch key={c} label={c} selected={current === value} style={{ backgroundColor: c }} onClick={() => apply(value)} />;
              })}
            </div>
          </section>

          <section aria-label="Gambar">
            <p className="mb-1.5 text-caption font-semibold uppercase tracking-wide text-ink-subtle">Gambar dari URL</p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const value = url.trim();
                if (value && urlValid) apply(`image:${value}`);
              }}
            >
              <div className="relative min-w-0 flex-1">
                <ImageIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://…/gambar.jpg"
                  aria-label="URL gambar"
                  aria-invalid={!urlValid}
                  className={clsx(
                    'h-9 w-full rounded-lg border bg-surface pl-8 pr-2 text-body text-ink outline-none focus:border-line-focus',
                    urlValid ? 'border-line' : 'border-danger',
                  )}
                />
              </div>
              <button
                type="submit"
                disabled={!url.trim() || !urlValid || update.isPending}
                className="h-9 shrink-0 rounded-lg bg-brand px-3 text-body font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
              >
                Terapkan
              </button>
            </form>
            {!urlValid && <p className="mt-1 text-caption text-danger-ink">Gunakan alamat https:// yang valid.</p>}
          </section>
        </div>
      )}
    </Menu>
  );
}

function Swatch({
  label,
  selected,
  style,
  onClick,
}: {
  label: string;
  selected: boolean;
  style: React.CSSProperties | undefined;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-line shadow-card outline-none ring-offset-1 ring-offset-surface transition hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-line-focus"
      style={{ ...style, backgroundAttachment: 'scroll' }}
    >
      {selected && (
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-white">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}
