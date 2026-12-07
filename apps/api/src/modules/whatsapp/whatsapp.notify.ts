import { prisma } from '@nexus/db';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { enqueueWhatsapp } from './whatsapp.gateway';

/**
 * Turns activity-log entries into WhatsApp group messages.
 *
 * `recordActivity` runs inside the change's transaction, so it only hands over the new row id;
 * the row is read back shortly after. A rolled-back change never shows up and is never sent.
 */

const WATCHED = new Set(['project.created', 'card.created', 'card.moved', 'card.assignees_changed', 'card.updated']);
const READ_ATTEMPTS = 3;
const READ_DELAY_MS = 1_500;

const log = logger.child({ module: 'whatsapp' });

export function queueActivityForWhatsapp(activityId: string, action: string, diff: Record<string, unknown> | undefined): void {
  if (!env.WHATSAPP_ENABLED || !WATCHED.has(action)) return;
  // Of all card edits only the deadline is announced.
  if (action === 'card.updated' && !(diff && 'dueDate' in diff)) return;
  scheduleRead(activityId, 1);
}

function scheduleRead(activityId: string, attempt: number) {
  setTimeout(() => {
    void dispatch(activityId, attempt).catch((err) => log.error({ err, activityId }, 'WhatsApp dispatch failed'));
  }, READ_DELAY_MS).unref();
}

async function dispatch(activityId: string, attempt: number): Promise<void> {
  const row = await prisma.activityLog.findUnique({
    where: { id: activityId },
    select: {
      action: true,
      diff: true,
      actor: { select: { name: true } },
      card: { select: { id: true, title: true, list: { select: { name: true } } } },
      project: {
        select: {
          id: true,
          name: true,
          waGroupJid: true,
          division: { select: { name: true, organization: { select: { waAnnounceGroupJid: true } } } },
        },
      },
    },
  });
  if (!row) {
    // Transaction not committed yet (or rolled back): look again a couple of times.
    if (attempt < READ_ATTEMPTS) scheduleRead(activityId, attempt + 1);
    return;
  }

  const { project, card, actor } = row;
  const jid =
    row.action === 'project.created'
      ? (project.waGroupJid ?? project.division.organization.waAnnounceGroupJid)
      : project.waGroupJid;
  if (!jid) return;

  const diff = (row.diff ?? {}) as Record<string, unknown>;
  const projectUrl = `${env.WEB_URL}/projects/${project.id}`;
  const cardUrl = card ? `${projectUrl}?card=${card.id}` : projectUrl;
  const title = card ? clip(card.title) : '';
  const by = `oleh ${actor.name}`;

  let text: string | null = null;
  switch (row.action) {
    case 'project.created':
      text = `🆕 *Proyek baru: ${clip(project.name)}*\nDivisi: ${project.division.name}\nDibuat ${by}\n${projectUrl}`;
      break;
    case 'card.created':
      text = `📝 *Kartu baru* di ${clip(project.name)}\n*${title}*\nKolom: ${card?.list.name ?? '-'}\nDibuat ${by}\n${cardUrl}`;
      break;
    case 'card.moved': {
      const list = diff.list as { from?: string; to?: string } | undefined;
      text = `🔀 *${title}*\n${list?.from ?? '?'} ➜ *${list?.to ?? '?'}*\nProyek: ${clip(project.name)} · ${by}\n${cardUrl}`;
      break;
    }
    case 'card.assignees_changed': {
      const added = (diff.added as string[] | undefined) ?? [];
      const removed = (diff.removed as string[] | undefined) ?? [];
      const names = await namesOf([...added, ...removed]);
      const lines = [`👤 *${title}*`];
      if (added.length) lines.push(`Ditugaskan ke: ${added.map((id) => names.get(id) ?? '?').join(', ')}`);
      if (removed.length) lines.push(`Dilepas dari: ${removed.map((id) => names.get(id) ?? '?').join(', ')}`);
      lines.push(`Proyek: ${clip(project.name)} · ${by}`, cardUrl);
      text = lines.join('\n');
      break;
    }
    case 'card.updated': {
      const due = diff.dueDate as { from?: string | null; to?: string | null } | undefined;
      if (!due) return;
      text = `⏰ *${title}*\nDeadline: ${formatDate(due.from) ?? '—'} ➜ *${formatDate(due.to) ?? 'dihapus'}*\nProyek: ${clip(project.name)} · ${by}\n${cardUrl}`;
      break;
    }
  }
  if (text) enqueueWhatsapp(jid, text);
}

async function namesOf(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return new Map(users.map((u) => [u.id, u.name]));
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${dateFormat.format(d)} WIB`;
}

/** Keeps user-written titles short and on one line. */
function clip(value: string, max = 120): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
