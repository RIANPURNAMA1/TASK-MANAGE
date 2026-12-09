import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { forbidden, notFound } from '../../lib/errors';
import { actorOf, clientIp, parseQuery } from '../../lib/http';
import { writeAudit } from '../admin/audit';
import { findLocalInstaller, getInstallerStatus, removeUploadedInstaller, saveUploadedInstaller } from './downloads.service';

export const downloadsRouter = Router();

/**
 * Public: the desktop installer is not secret, and a plain <a href> download cannot carry
 * the in-memory access token. Redirects to DESKTOP_DOWNLOAD_URL when set, otherwise serves
 * the Owner's upload or, failing that, the newest local NSIS build.
 */
downloadsRouter.get('/downloads/desktop', async (_req, res) => {
  if (env.DESKTOP_DOWNLOAD_URL) {
    res.redirect(302, env.DESKTOP_DOWNLOAD_URL);
    return;
  }
  const installer = await findLocalInstaller();
  if (!installer) throw notFound('Installer aplikasi desktop');
  res.setHeader('Cache-Control', 'no-cache');
  // `root` matters: without it `send` treats every dot-folder in the absolute path (e.g. the
  // default `.data/desktop-installer`) as a hidden file and fails with 404 → generic 500.
  await new Promise<void>((resolve, reject) => {
    res.download(path.basename(installer.filePath), installer.fileName, { root: path.dirname(installer.filePath) }, (err) =>
      err && !res.headersSent ? reject(notFound('Installer aplikasi desktop')) : resolve(),
    );
  });
});

/**
 * Mounted under /admin (Owner/Admin). Admins may see which installer is offered; only the
 * Owner may replace or remove it, since every user of the server downloads that file.
 */
export const desktopInstallerAdminRouter = Router();

const requireOwner = (role: string) => {
  if (role !== 'OWNER') throw forbidden('Hanya Owner yang bisa mengelola installer aplikasi desktop');
};

desktopInstallerAdminRouter.get('/', async (_req, res) => {
  res.json(await getInstallerStatus());
});

const uploadQuerySchema = z.object({ name: z.string().trim().min(1).max(255) });

/** Raw body (application/octet-stream), file name in `?name=`. */
desktopInstallerAdminRouter.put('/', async (req, res) => {
  const actor = actorOf(req);
  requireOwner(actor.orgRole);
  const { name } = parseQuery(uploadQuerySchema, req);
  const status = await saveUploadedInstaller(req, name);
  await writeAudit(
    actor,
    'desktop_installer.uploaded',
    'desktop_installer',
    status.fileName ?? name,
    { fileName: status.fileName, sizeBytes: status.sizeBytes },
    clientIp(req),
  );
  res.json(status);
});

desktopInstallerAdminRouter.delete('/', async (req, res) => {
  const actor = actorOf(req);
  requireOwner(actor.orgRole);
  const status = await removeUploadedInstaller();
  await writeAudit(actor, 'desktop_installer.removed', 'desktop_installer', '-', {}, clientIp(req));
  res.json(status);
});
