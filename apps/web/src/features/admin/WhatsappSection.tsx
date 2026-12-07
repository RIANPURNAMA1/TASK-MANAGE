import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import { LogOut, QrCode, RefreshCw, Send, Smartphone } from 'lucide-react';
import type { WhatsappGroupDTO, WhatsappStatusDTO } from '@nexus/shared';
import { Button, ConfirmDialog, ErrorState, Select, Skeleton } from '../../components/ui';
import { api } from '../../lib/api';
import { toastError } from '../../lib/errors';
import { qk } from '../../lib/queryKeys';
import { ADMIN_SURFACE, StatusPill } from './AdminUi';

/**
 * WhatsApp gateway (Baileys): link a bot number by QR, then choose which group each
 * project reports its board activity to.
 */
export function WhatsappSection() {
  const status = useQuery({
    queryKey: qk.whatsappStatus,
    queryFn: api.admin.whatsapp.status,
    // Poll fast while pairing so the QR and the "connected" state show up promptly.
    refetchInterval: (q) => (q.state.data?.state === 'qr' || q.state.data?.state === 'connecting' ? 2_000 : 15_000),
  });

  if (status.isPending) return <Skeleton className="h-72 rounded-2xl" />;
  if (status.isError) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;

  return (
    <div className="space-y-5">
      <ConnectionPanel status={status.data} />
      {status.data.state === 'connected' && <GroupMapping status={status.data} />}
    </div>
  );
}

function ConnectionPanel({ status }: { status: WhatsappStatusDTO }) {
  const qc = useQueryClient();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const setStatus = (s: WhatsappStatusDTO) => qc.setQueryData(qk.whatsappStatus, s);
  const connect = useMutation({ mutationFn: api.admin.whatsapp.connect, onSuccess: setStatus, onError: (e) => toastError(e) });
  const logout = useMutation({
    mutationFn: api.admin.whatsapp.logout,
    onSuccess: (s) => {
      setStatus(s);
      setConfirmLogout(false);
      toast.success('Nomor WhatsApp diputus.');
    },
    onError: (e) => toastError(e),
  });

  return (
    <section className={clsx(ADMIN_SURFACE, 'p-6')}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[1rem] font-semibold text-ink">
            <Smartphone className="h-4 w-4 text-brand" aria-hidden /> Nomor bot WhatsApp
          </h2>
          <p className="mt-1 max-w-xl text-[0.875rem] text-ink-muted">
            Aktivitas board (proyek baru, kartu baru, kartu pindah kolom, assign, deadline) dikirim ke grup WhatsApp
            proyeknya. Pakai nomor khusus bot: gateway ini tidak resmi dan nomor bisa diblokir WhatsApp.
          </p>
        </div>
        <StateBadge status={status} />
      </div>

      <div className="mt-5">
        {status.state === 'disabled' ? (
          <p className="rounded-xl bg-canvas px-4 py-3 text-[0.875rem] text-ink-muted">
            Gateway belum aktif di server. Set <code className="font-mono">WHATSAPP_ENABLED=true</code> di{' '}
            <code className="font-mono">.env</code> lalu jalankan ulang API.
          </p>
        ) : status.state === 'connected' ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[0.875rem] text-ink">
              Terhubung sebagai <span className="font-semibold">+{status.phone ?? '?'}</span>
            </p>
            <Button variant="secondary" size="sm" icon={<LogOut className="h-4 w-4" />} onClick={() => setConfirmLogout(true)}>
              Putuskan nomor
            </Button>
          </div>
        ) : status.state === 'qr' && status.qrDataUrl ? (
          <div className="flex flex-wrap items-center gap-6">
            <img
              src={status.qrDataUrl}
              alt="QR untuk menautkan WhatsApp"
              className="h-56 w-56 rounded-xl bg-white p-2 ring-1 ring-line"
            />
            <ol className="list-decimal space-y-1.5 pl-5 text-[0.875rem] text-ink-muted">
              <li>Buka WhatsApp di HP nomor bot.</li>
              <li>
                Ketuk <span className="font-semibold text-ink">Perangkat tertaut</span> →{' '}
                <span className="font-semibold text-ink">Tautkan perangkat</span>.
              </li>
              <li>Scan QR ini. QR diperbarui otomatis.</li>
            </ol>
          </div>
        ) : (
          <Button
            icon={<QrCode className="h-4 w-4" />}
            loading={connect.isPending || status.state === 'connecting'}
            onClick={() => connect.mutate()}
          >
            {status.state === 'connecting' ? 'Menghubungkan…' : 'Hubungkan WhatsApp'}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Putuskan nomor WhatsApp?"
        description="Notifikasi ke grup berhenti sampai nomor ditautkan lagi dengan scan QR. Pemetaan grup per proyek tetap tersimpan."
        confirmLabel="Putuskan"
        destructive
        loading={logout.isPending}
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => logout.mutate()}
      />
    </section>
  );
}

function StateBadge({ status }: { status: WhatsappStatusDTO }) {
  switch (status.state) {
    case 'connected':
      return <StatusPill tone="success">Terhubung</StatusPill>;
    case 'qr':
      return <StatusPill tone="warning">Menunggu scan QR</StatusPill>;
    case 'connecting':
      return <StatusPill tone="info">Menghubungkan</StatusPill>;
    case 'disabled':
      return <StatusPill tone="neutral">Nonaktif di server</StatusPill>;
    default:
      return <StatusPill tone="danger">Tidak terhubung</StatusPill>;
  }
}

function GroupMapping({ status }: { status: WhatsappStatusDTO }) {
  const qc = useQueryClient();
  const groups = useQuery({ queryKey: qk.whatsappGroups, queryFn: api.admin.whatsapp.groups });
  const projects = useQuery({ queryKey: qk.whatsappProjects, queryFn: api.admin.whatsapp.projects });

  const setProjectGroup = useMutation({
    mutationFn: ({ projectId, jid }: { projectId: string; jid: string | null }) => api.admin.whatsapp.setProjectGroup(projectId, jid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.whatsappProjects });
      toast.success('Grup proyek disimpan.');
    },
    onError: (e) => toastError(e),
  });
  const setAnnounce = useMutation({
    mutationFn: (jid: string | null) => api.admin.whatsapp.setAnnounceGroup(jid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.whatsappStatus });
      toast.success('Grup pengumuman proyek baru disimpan.');
    },
    onError: (e) => toastError(e),
  });
  const test = useMutation({
    mutationFn: (jid: string) => api.admin.whatsapp.test(jid),
    onSuccess: () => toast.success('Pesan tes terkirim.'),
    onError: (e) => toastError(e),
  });

  if (groups.isPending || projects.isPending) return <Skeleton className="h-60 rounded-2xl" />;
  if (groups.isError) return <ErrorState error={groups.error} onRetry={() => void groups.refetch()} />;
  if (projects.isError) return <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />;

  return (
    <section className={clsx(ADMIN_SURFACE, 'overflow-hidden')}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-5">
        <div>
          <h2 className="text-[1rem] font-semibold text-ink">Grup per proyek</h2>
          <p className="mt-1 text-[0.875rem] text-ink-muted">
            Hanya grup yang diikuti nomor bot yang muncul. Tambahkan nomor bot ke grup WhatsApp dulu, lalu muat ulang.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className={clsx('h-4 w-4', groups.isFetching && 'animate-spin')} />}
          onClick={() => void groups.refetch()}
        >
          Muat ulang grup
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-line-subtle bg-canvas/60 px-6 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-[0.875rem] font-semibold text-ink">Pengumuman proyek baru</p>
          <p className="text-caption text-ink-subtle">Proyek baru belum punya grup, jadi kabarnya dikirim ke grup ini.</p>
        </div>
        <GroupSelect
          label="Grup pengumuman proyek baru"
          groups={groups.data}
          value={status.announceGroupJid}
          onChange={(jid) => setAnnounce.mutate(jid)}
        />
        <TestButton jid={status.announceGroupJid} onTest={(jid) => test.mutate(jid)} pending={test.isPending} />
      </div>

      {projects.data.length === 0 ? (
        <p className="px-6 py-10 text-center text-[0.875rem] text-ink-subtle">Belum ada proyek aktif.</p>
      ) : (
        <ul>
          {projects.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-line-subtle px-6 py-3.5 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.875rem] font-semibold text-ink">{p.name}</p>
                <p className="truncate text-caption text-ink-subtle">{p.divisionName}</p>
              </div>
              <GroupSelect
                label={`Grup WhatsApp untuk ${p.name}`}
                groups={groups.data}
                value={p.waGroupJid}
                onChange={(jid) => setProjectGroup.mutate({ projectId: p.id, jid })}
              />
              <TestButton jid={p.waGroupJid} onTest={(jid) => test.mutate(jid)} pending={test.isPending} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GroupSelect({
  label,
  groups,
  value,
  onChange,
}: {
  label: string;
  groups: WhatsappGroupDTO[];
  value: string | null;
  onChange: (jid: string | null) => void;
}) {
  const known = value === null || groups.some((g) => g.jid === value);
  return (
    <Select aria-label={label} className="h-9 w-full rounded-xl sm:w-64" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Tidak dikirim</option>
      {!known && <option value={value!}>(grup tidak ditemukan, bot sudah keluar?)</option>}
      {groups.map((g) => (
        <option key={g.jid} value={g.jid}>
          {g.name} · {g.size} anggota
        </option>
      ))}
    </Select>
  );
}

function TestButton({ jid, onTest, pending }: { jid: string | null; onTest: (jid: string) => void; pending: boolean }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Kirim pesan tes"
      title="Kirim pesan tes ke grup ini"
      disabled={!jid || pending}
      icon={<Send className="h-4 w-4" />}
      onClick={() => jid && onTest(jid)}
    />
  );
}
