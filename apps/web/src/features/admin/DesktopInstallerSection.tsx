import { useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import { Download, MonitorDown, Trash2, Upload } from 'lucide-react';
import type { DesktopInstallerDTO } from '@nexus/shared';
import { platform } from '@nexus/platform';
import { Button, ConfirmDialog, ErrorState, Skeleton } from '../../components/ui';
import { api } from '../../lib/api';
import { API_BASE } from '../../lib/apiBase';
import { toastError } from '../../lib/errors';
import { qk } from '../../lib/queryKeys';
import { useCurrentUser } from '../../stores/auth';
import { ADMIN_SURFACE, StatusPill } from './AdminUi';

/**
 * The Windows installer behind the dashboard's "Unduh app desktop" button. The Owner uploads
 * it here; everyone in the organization (Owner included) can then download it.
 */
export function DesktopInstallerSection() {
  const me = useCurrentUser();
  const isOwner = me.orgRole === 'OWNER';
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const status = useQuery({ queryKey: qk.desktopInstaller, queryFn: api.admin.desktopInstaller.status });

  const applyStatus = (s: DesktopInstallerDTO) => {
    qc.setQueryData(qk.desktopInstaller, s);
    // The dashboard button reads `desktopDownloadAvailable` from /meta.
    void qc.invalidateQueries({ queryKey: qk.meta });
  };

  const upload = useMutation({
    mutationFn: (file: File) => api.admin.desktopInstaller.upload(file),
    onSuccess: (s) => {
      applyStatus(s);
      toast.success('Installer diunggah. Tombol "Unduh app desktop" sekarang tersedia untuk semua pengguna.');
    },
    onError: (e) => toastError(e),
  });
  const remove = useMutation({
    mutationFn: api.admin.desktopInstaller.remove,
    onSuccess: (s) => {
      applyStatus(s);
      setConfirmRemove(false);
      toast.success('Installer dihapus.');
    },
    onError: (e) => toastError(e),
  });

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !status.data) return;
    if (!file.name.toLowerCase().endsWith('.exe')) {
      toast.error('Pilih file installer Windows (.exe).');
      return;
    }
    if (file.size > status.data.maxBytes) {
      toast.error(`Ukuran installer maksimal ${formatBytes(status.data.maxBytes)}.`);
      return;
    }
    upload.mutate(file);
  };

  if (status.isPending) return <Skeleton className="h-56 rounded-2xl" />;
  if (status.isError) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;
  const s = status.data;

  return (
    <section className={clsx(ADMIN_SURFACE, 'p-6')}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[1rem] font-semibold text-ink">
            <MonitorDown className="h-4 w-4 text-brand" aria-hidden /> Installer aplikasi desktop (Windows)
          </h2>
          <p className="mt-1 max-w-xl text-[0.875rem] text-ink-muted">
            File yang diunggah di sini muncul sebagai tombol <span className="font-semibold text-ink">Unduh app desktop</span>{' '}
            di dashboard dan bisa diunduh semua pengguna. Unggah file <code className="font-mono">*-setup.exe</code> hasil{' '}
            <code className="font-mono">npm run desktop:build</code> yang sudah di-build dengan URL API production.
          </p>
        </div>
        <SourceBadge status={s} />
      </div>

      {s.source === 'url' && (
        <p className="mt-5 rounded-xl bg-canvas px-4 py-3 text-[0.875rem] text-ink-muted">
          Server memakai <code className="font-mono">DESKTOP_DOWNLOAD_URL</code> dari <code className="font-mono">.env</code>,
          jadi file yang diunggah di sini tidak dipakai. Kosongkan variabel itu lalu jalankan ulang API untuk memakai unggahan.
        </p>
      )}

      {s.fileName && (
        <dl className="mt-5 grid gap-x-8 gap-y-2 rounded-xl bg-canvas px-4 py-3 text-[0.875rem] sm:grid-cols-[auto_1fr]">
          <dt className="text-ink-muted">File</dt>
          <dd className="break-all font-medium text-ink">{s.fileName}</dd>
          <dt className="text-ink-muted">Ukuran</dt>
          <dd className="text-ink">{s.sizeBytes !== null ? formatBytes(s.sizeBytes) : '-'}</dd>
          <dt className="text-ink-muted">Diperbarui</dt>
          <dd className="text-ink">
            {s.updatedAt ? new Date(s.updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'}
          </dd>
        </dl>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {isOwner ? (
          <>
            <input ref={inputRef} type="file" accept=".exe" className="hidden" onChange={onPick} />
            <Button icon={<Upload className="h-4 w-4" />} loading={upload.isPending} onClick={() => inputRef.current?.click()}>
              {upload.isPending ? 'Mengunggah…' : s.source === 'upload' ? 'Ganti installer' : 'Unggah installer'}
            </Button>
            {s.source === 'upload' && (
              <Button variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmRemove(true)}>
                Hapus
              </Button>
            )}
          </>
        ) : (
          <p className="text-[0.875rem] text-ink-muted">Hanya Owner yang bisa mengunggah atau mengganti installer.</p>
        )}
        {s.source !== 'none' && platform.kind !== 'desktop' && (
          <a
            href={`${API_BASE}/downloads/desktop`}
            download
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[0.875rem] font-medium text-brand hover:bg-brand-subtle"
          >
            <Download className="h-4 w-4" /> Unduh
          </a>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemove}
        title="Hapus installer desktop?"
        description="Tombol Unduh app desktop di dashboard akan hilang sampai installer diunggah lagi."
        confirmLabel="Hapus"
        destructive
        loading={remove.isPending}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => remove.mutate()}
      />
    </section>
  );
}

function SourceBadge({ status }: { status: DesktopInstallerDTO }) {
  switch (status.source) {
    case 'upload':
      return <StatusPill tone="success">Tersedia</StatusPill>;
    case 'url':
      return <StatusPill tone="info">Dari link .env</StatusPill>;
    case 'build':
      return <StatusPill tone="warning">Hasil build lokal</StatusPill>;
    default:
      return <StatusPill tone="neutral">Belum ada installer</StatusPill>;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
