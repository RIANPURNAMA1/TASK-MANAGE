import { useState, type FormEvent } from 'react';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createApiTokenSchema, type ApiTokenAccess, type ApiTokenDTO } from '@nexus/shared';
import { Button, ConfirmDialog, ErrorState, Field, Input, Modal, Select, Skeleton } from '../../components/ui';
import { formatDateTime, formatRelative } from '../../lib/format';
import { useApiTokenMutations, useApiTokens } from './hooks';
import { SettingsCard } from './SettingsCard';

const ACCESS_LABEL: Record<ApiTokenAccess, string> = { READ: 'Hanya baca', READ_WRITE: 'Baca & tulis' };
const EXPIRY_DAYS = [30, 90, 180, 365];

/** Personal API tokens for external clients such as Claude Code. */
export function ApiTokensSection() {
  const tokens = useApiTokens();
  const { revoke } = useApiTokenMutations();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiTokenDTO | null>(null);

  if (tokens.isPending) return <Skeleton className="h-48 rounded-2xl" />;
  if (tokens.isError) return <ErrorState error={tokens.error} onRetry={() => void tokens.refetch()} />;

  return (
    <>
      <SettingsCard
        title="Token API"
        description="Untuk menghubungkan alat luar, misalnya Claude Code. Token bertindak atas nama Anda, jadi perlakukan seperti kata sandi."
        actions={
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
            Buat token
          </Button>
        }
        bodyClassName=""
      >
        {tokens.data.length === 0 ? (
          <p className="px-4 sm:px-6 py-5 text-[0.8125rem] text-ink-subtle">Belum ada token aktif.</p>
        ) : (
          <ul className="divide-y divide-line-subtle">
            {tokens.data.map((t) => (
              <li key={t.id} className="flex items-center gap-4 px-4 sm:px-6 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas-deep text-ink-muted">
                  <KeyRound className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[0.875rem] font-semibold text-ink">{t.name}</p>
                  <p className="mt-0.5 text-caption text-ink-subtle">
                    {ACCESS_LABEL[t.access]} · {t.lastUsedAt ? `dipakai ${formatRelative(t.lastUsedAt)}` : 'belum pernah dipakai'} ·
                    berlaku sampai {formatDateTime(t.expiresAt)}
                  </p>
                </div>
                <Button variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setRevoking(t)}>
                  Cabut
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>

      {creating && <CreateTokenModal onClose={() => setCreating(false)} />}

      <ConfirmDialog
        open={revoking !== null}
        title="Cabut token?"
        description={`Alat yang memakai "${revoking?.name ?? ''}" akan langsung kehilangan akses.`}
        confirmLabel="Cabut token"
        destructive
        loading={revoke.isPending}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoking && revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) })}
      />
    </>
  );
}

function CreateTokenModal({ onClose }: { onClose: () => void }) {
  const { create } = useApiTokenMutations();
  const [name, setName] = useState('');
  const [access, setAccess] = useState<ApiTokenAccess>('READ');
  const [days, setDays] = useState(90);
  const [error, setError] = useState<string>();
  const [token, setToken] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = createApiTokenSchema.safeParse({ name, access, expiresInDays: days });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Data tidak valid');
    setError(undefined);
    create.mutate(parsed.data, { onSuccess: (res) => setToken(res.token) });
  };

  const copy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      toast.success('Token disalin.');
    } catch {
      toast.error('Gagal menyalin. Pilih teksnya lalu salin manual.');
    }
  };

  return (
    <Modal open onClose={onClose} title="Buat token API">
      {token ? (
        <div className="space-y-4">
          <p className="text-ink-muted">Salin sekarang. Token ini hanya ditampilkan sekali.</p>
          <div className="flex gap-2">
            <Input readOnly value={token} aria-label="Token API" onFocus={(e) => e.target.select()} />
            <Button variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={() => void copy()}>
              Salin
            </Button>
          </div>
          <div className="flex justify-end">
            <Button onClick={onClose}>Selesai</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nama" error={error}>
            {(id) => <Input id={id} value={name} maxLength={100} placeholder="Laptop kantor" onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Akses" hint="Hanya baca tidak bisa mengubah apa pun.">
            {(id) => (
              <Select id={id} value={access} onChange={(e) => setAccess(e.target.value as ApiTokenAccess)}>
                <option value="READ">{ACCESS_LABEL.READ}</option>
                <option value="READ_WRITE">{ACCESS_LABEL.READ_WRITE}</option>
              </Select>
            )}
          </Field>
          <Field label="Masa berlaku">
            {(id) => (
              <Select id={id} value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {EXPIRY_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d} hari
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={create.isPending}>
              Buat token
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
