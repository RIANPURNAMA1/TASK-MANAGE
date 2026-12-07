import { Router } from 'express';
import { env } from '../../config/env';
import { notFound } from '../../lib/errors';
import { findLocalInstaller } from './downloads.service';

export const downloadsRouter = Router();

/**
 * Public: the desktop installer is not secret, and a plain <a href> download cannot carry
 * the in-memory access token. Redirects to DESKTOP_DOWNLOAD_URL when set, otherwise serves
 * the newest local NSIS build.
 */
downloadsRouter.get('/downloads/desktop', async (_req, res) => {
  if (env.DESKTOP_DOWNLOAD_URL) {
    res.redirect(302, env.DESKTOP_DOWNLOAD_URL);
    return;
  }
  const installer = await findLocalInstaller();
  if (!installer) throw notFound('Installer aplikasi desktop');
  res.download(installer.filePath, installer.fileName);
});
