import { prisma } from '@nexus/db';
import type { WhatsappProjectDTO, WhatsappStatusDTO } from '@nexus/shared';
import { notFound } from '../../lib/errors';
import type { Actor } from '../access/actor';
import { requireOrgAdmin } from '../access/access.service';
import { writeAudit } from '../admin/audit';
import { getWhatsappStatus, sendWhatsappNow } from './whatsapp.gateway';

/** Owner/Admin settings for the WhatsApp gateway: which group each project reports to. */

export async function whatsappStatus(actor: Actor): Promise<WhatsappStatusDTO> {
  requireOrgAdmin(actor);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: actor.orgId }, select: { waAnnounceGroupJid: true } });
  return { ...(await getWhatsappStatus()), announceGroupJid: org.waAnnounceGroupJid };
}

export async function listWhatsappProjects(actor: Actor): Promise<WhatsappProjectDTO[]> {
  requireOrgAdmin(actor);
  const rows = await prisma.project.findMany({
    where: { archivedAt: null, division: { orgId: actor.orgId } },
    select: { id: true, name: true, waGroupJid: true, division: { select: { name: true } } },
    orderBy: [{ division: { name: 'asc' } }, { name: 'asc' }],
  });
  return rows.map((p) => ({ id: p.id, name: p.name, divisionName: p.division.name, waGroupJid: p.waGroupJid }));
}

export async function setProjectWhatsappGroup(actor: Actor, projectId: string, jid: string | null, ip: string | null): Promise<void> {
  requireOrgAdmin(actor);
  const project = await prisma.project.findFirst({ where: { id: projectId, division: { orgId: actor.orgId } }, select: { id: true } });
  if (!project) throw notFound('Project');
  await prisma.project.update({ where: { id: projectId }, data: { waGroupJid: jid } });
  await writeAudit(actor, 'whatsapp.project_group_set', 'Project', projectId, { jid }, ip);
}

export async function setAnnounceGroup(actor: Actor, jid: string | null, ip: string | null): Promise<void> {
  requireOrgAdmin(actor);
  await prisma.organization.update({ where: { id: actor.orgId }, data: { waAnnounceGroupJid: jid } });
  await writeAudit(actor, 'whatsapp.announce_group_set', 'Organization', actor.orgId, { jid }, ip);
}

export async function sendTestMessage(actor: Actor, jid: string): Promise<void> {
  requireOrgAdmin(actor);
  await sendWhatsappNow(jid, '✅ Tes dari Mendunia Workbase: grup ini akan menerima notifikasi aktivitas board.');
}
