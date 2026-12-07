import { whatsappGroupSchema } from '@nexus/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf, clientIp, param, parseBody } from '../../lib/http';
import { requireOrgAdmin } from '../access/access.service';
import { writeAudit } from '../admin/audit';
import { listWhatsappGroups, logoutWhatsapp, startWhatsapp } from './whatsapp.gateway';
import {
  listWhatsappProjects,
  sendTestMessage,
  setAnnounceGroup,
  setProjectWhatsappGroup,
  whatsappStatus,
} from './whatsapp.service';

/** Mounted under /admin/whatsapp: Owner/Admin only. */
export const whatsappRouter = Router();

whatsappRouter.use((req, _res, next) => {
  requireOrgAdmin(actorOf(req));
  next();
});

whatsappRouter.get('/', async (req, res) => {
  res.json(await whatsappStatus(actorOf(req)));
});

whatsappRouter.post('/connect', async (req, res) => {
  await startWhatsapp();
  res.json(await whatsappStatus(actorOf(req)));
});

whatsappRouter.post('/logout', async (req, res) => {
  const actor = actorOf(req);
  await logoutWhatsapp();
  await writeAudit(actor, 'whatsapp.logged_out', 'Organization', actor.orgId, {}, clientIp(req));
  res.json(await whatsappStatus(actor));
});

whatsappRouter.get('/groups', async (_req, res) => {
  res.json(await listWhatsappGroups());
});

whatsappRouter.put('/announce-group', async (req, res) => {
  const { jid } = parseBody(whatsappGroupSchema, req);
  await setAnnounceGroup(actorOf(req), jid, clientIp(req));
  res.status(204).end();
});

whatsappRouter.get('/projects', async (req, res) => {
  res.json(await listWhatsappProjects(actorOf(req)));
});

whatsappRouter.put('/projects/:id', async (req, res) => {
  const { jid } = parseBody(whatsappGroupSchema, req);
  await setProjectWhatsappGroup(actorOf(req), param(req, 'id'), jid, clientIp(req));
  res.status(204).end();
});

const testSchema = z.object({ jid: z.string().regex(/^[\d-]+@g\.us$/) });

whatsappRouter.post('/test', async (req, res) => {
  const { jid } = parseBody(testSchema, req);
  await sendTestMessage(actorOf(req), jid);
  res.status(204).end();
});
