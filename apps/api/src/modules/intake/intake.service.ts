import { prisma } from '@nexus/db';
import { positionAfter, sortByPosition } from '@nexus/shared';
import { env } from '../../config/env';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { sanitizeRichText } from '../../lib/sanitize';
import { transactional } from '../../lib/transaction';
import { recordActivity } from '../activity/activity.service';
import { lastCardPosition, publishCard } from '../board/cards.service';

export type IntakeType = 'bug' | 'perbaikan' | 'fitur_baru';
export type IntakePriority = 'rendah' | 'sedang' | 'tinggi';

export interface IntakeInput {
  title: string;
  descriptionHtml: string;
  type: IntakeType;
  priority: IntakePriority;
  /** Tautan balik ke sistem asal; ditaruh di awal deskripsi kartu. */
  sourceUrl?: string;
  requester?: string;
}

const TYPE_META: Record<IntakeType, { prefix: string; label: string; color: string }> = {
  bug: { prefix: 'Bug', label: 'Bug', color: '#E5484D' },
  perbaikan: { prefix: 'Perbaikan', label: 'Perbaikan', color: '#F5A524' },
  fitur_baru: { prefix: 'Fitur baru', label: 'Fitur baru', color: '#0070F3' },
};

const PRIORITY = { rendah: 'LOW', sedang: 'MEDIUM', tinggi: 'HIGH' } as const;

export const intakeEnabled = () => Boolean(env.INTAKE_SECRET);

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Kunci intake hanya berlaku untuk kartu yang dibuat lewat intake, bukan kartu lain. */
const createdByIntake = {
  activities: { some: { action: 'card.created', diff: { path: '$.source', equals: 'intake' } } },
};

/** Membuat kartu di project intake (kolom pertama). Otorisasi sudah dijamin kunci rahasia. */
export async function createIntakeCard(input: IntakeInput) {
  // Tujuan diatur di Task Manager (Pengaturan project → "Terima permintaan klien"); cadangan: INTAKE_PROJECT_ID.
  const project =
    (await prisma.project.findFirst({ where: { intakeTarget: true, archivedAt: null } })) ??
    (env.INTAKE_PROJECT_ID
      ? await prisma.project.findFirst({ where: { id: env.INTAKE_PROJECT_ID, archivedAt: null } })
      : null);
  if (!project) {
    throw new AppError(
      409,
      'CONFLICT',
      'Belum ada project penerima. Aktifkan "Terima permintaan klien" di Pengaturan project Task Manager.',
    );
  }
  const projectId = project.id;

  const actor = env.INTAKE_ACTOR_EMAIL
    ? await prisma.user.findFirst({ where: { email: env.INTAKE_ACTOR_EMAIL.toLowerCase() }, select: { id: true } })
    : { id: project.createdById };
  if (!actor) throw new AppError(503, 'INTERNAL_ERROR', 'Akun INTAKE_ACTOR_EMAIL tidak ditemukan');

  const meta = TYPE_META[input.type];
  const header =
    `<p><strong>${esc(meta.label)}</strong> · prioritas ${esc(input.priority)}` +
    (input.requester ? ` · diajukan oleh ${esc(input.requester)}` : '') +
    (input.sourceUrl
      ? ` · <a href="${esc(input.sourceUrl)}" target="_blank" rel="noopener noreferrer">Buka di sistem asal</a>`
      : '') +
    '</p>';

  return transactional(async (tx, afterCommit) => {
    const lists = await tx.boardList.findMany({ where: { projectId, archivedAt: null } });
    const list = sortByPosition(lists)[0];
    if (!list) throw badRequest('Project intake belum punya kolom');

    const label = await tx.label.upsert({
      where: { projectId_name: { projectId, name: meta.label } },
      create: { projectId, name: meta.label, color: meta.color },
      update: {},
    });

    const card = await tx.card.create({
      data: {
        projectId,
        listId: list.id,
        title: `[${meta.prefix}] ${input.title}`.slice(0, 255),
        description: sanitizeRichText(header + input.descriptionHtml),
        priority: PRIORITY[input.priority],
        createdById: actor.id,
        position: positionAfter(await lastCardPosition(tx, list.id)),
        labels: { create: { labelId: label.id } },
      },
    });
    await recordActivity(tx, {
      projectId, cardId: card.id, actorId: actor.id, entityType: 'card', entityId: card.id,
      action: 'card.created', diff: { title: card.title, source: 'intake' },
    });
    await publishCard(tx, afterCommit, card.id, undefined);
    return { cardId: card.id, projectId, listName: list.name };
  });
}

/** Status kartu (kolom & selesai/arsip) agar sistem asal bisa menyinkronkan statusnya. */
export async function intakeCardStatuses(ids: string[]) {
  const cards = await prisma.card.findMany({
    where: { id: { in: ids }, ...createdByIntake },
    select: {
      id: true, listId: true, projectId: true, completedAt: true, archivedAt: true,
      list: { select: { name: true } },
    },
  });
  const lists = await prisma.boardList.findMany({
    where: { projectId: { in: [...new Set(cards.map((c) => c.projectId))] }, archivedAt: null },
  });
  // Kolom pertama tiap project (penanda status "baru").
  const firstList = new Map<string, string>();
  for (const pid of new Set(cards.map((c) => c.projectId))) {
    const first = sortByPosition(lists.filter((l) => l.projectId === pid))[0];
    if (first) firstList.set(pid, first.id);
  }
  return cards.map((c) => ({
    id: c.id,
    list: c.list.name,
    first: c.listId === firstList.get(c.projectId),
    completed: c.completedAt !== null,
    archived: c.archivedAt !== null,
    completedAt: c.completedAt?.toISOString() ?? null,
  }));
}

export type IntakeStatus = 'baru' | 'diproses' | 'selesai' | 'ditolak';

const LIST_PROSES = /proses|doing|progress|review|kerja|develop|test/i;
const LIST_SELESAI = /selesai|done|rilis|release/i;

/**
 * Menyamakan kartu dengan status dari sistem asal: memindah ke kolom yang cocok (bila ada),
 * menandai selesai, atau mengarsipkan (ditolak). Kolom dicocokkan lewat nama.
 */
export async function setIntakeCardStatus(cardId: string, status: IntakeStatus) {
  const found = await prisma.card.findFirst({
    where: { id: cardId, ...createdByIntake },
    select: { projectId: true, project: { select: { createdById: true } } },
  });
  if (!found) throw notFound('Kartu');
  const projectId = found.projectId;
  const actorId = env.INTAKE_ACTOR_EMAIL
    ? (await prisma.user.findFirst({ where: { email: env.INTAKE_ACTOR_EMAIL.toLowerCase() }, select: { id: true } }))?.id
    : found.project.createdById;
  if (!actorId) throw new AppError(503, 'INTERNAL_ERROR', 'Pembuat kartu intake tidak ditemukan');

  return transactional(async (tx, afterCommit) => {
    const card = await tx.card.findFirst({ where: { id: cardId, projectId } });
    if (!card) throw notFound('Kartu');

    const lists = sortByPosition(await tx.boardList.findMany({ where: { projectId, archivedAt: null } }));
    const target =
      status === 'baru'
        ? lists[0]
        : status === 'diproses'
          ? lists.find((l) => LIST_PROSES.test(l.name))
          : status === 'selesai'
            ? lists.find((l) => LIST_SELESAI.test(l.name))
            : undefined;

    const berubah =
      status === 'selesai'
        ? { completedAt: card.completedAt ?? new Date(), archivedAt: null }
        : status === 'ditolak'
          ? { archivedAt: card.archivedAt ?? new Date() }
          : { completedAt: null, archivedAt: null };

    await tx.card.update({
      where: { id: card.id },
      data: {
        ...berubah,
        ...(target && target.id !== card.listId
          ? { listId: target.id, position: positionAfter(await lastCardPosition(tx, target.id)) }
          : {}),
      },
    });
    await recordActivity(tx, {
      projectId, cardId: card.id, actorId, entityType: 'card', entityId: card.id,
      action: status === 'selesai' ? 'card.completed' : status === 'baru' ? 'card.reopened' : 'card.updated',
      diff: { status, source: 'intake' },
    });
    await publishCard(tx, afterCommit, card.id, undefined);
    return { cardId: card.id, status };
  });
}
