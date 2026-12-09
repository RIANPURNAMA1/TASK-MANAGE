import { randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { DesktopInstallerDTO } from '@nexus/shared';
import { env } from '../../config/env';
import { AppError, badRequest } from '../../lib/errors';

/** Installers are a few MB today; 100 MB matches the Nginx client_max_body_size (110m). */
export const MAX_INSTALLER_BYTES = 100 * 1024 * 1024;

export interface LocalInstaller {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  mtime: Date;
}

/** Newest Windows installer (`*.exe`) in a folder, or null when there is none / the folder is missing. */
async function newestInstallerIn(dir: string): Promise<LocalInstaller | null> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return null;
  }

  let best: LocalInstaller | null = null;
  for (const fileName of names) {
    if (!fileName.toLowerCase().endsWith('.exe')) continue;
    const filePath = path.join(dir, fileName);
    const info = await stat(filePath).catch(() => null);
    if (!info?.isFile()) continue;
    if (!best || info.mtimeMs > best.mtime.getTime()) best = { filePath, fileName, sizeBytes: info.size, mtime: info.mtime };
  }
  return best;
}

/** The Owner's upload wins; DESKTOP_INSTALLER_DIR (e.g. a local `npm run desktop:build`) is the fallback. */
export async function findLocalInstaller(): Promise<(LocalInstaller & { source: 'upload' | 'build' }) | null> {
  const uploaded = await newestInstallerIn(env.DESKTOP_UPLOAD_DIR);
  if (uploaded) return { ...uploaded, source: 'upload' };
  const built = await newestInstallerIn(env.DESKTOP_INSTALLER_DIR);
  return built && { ...built, source: 'build' };
}

export async function isDesktopDownloadAvailable(): Promise<boolean> {
  return Boolean(env.DESKTOP_DOWNLOAD_URL) || (await findLocalInstaller()) !== null;
}

export async function getInstallerStatus(): Promise<DesktopInstallerDTO> {
  const base = { maxBytes: MAX_INSTALLER_BYTES };
  if (env.DESKTOP_DOWNLOAD_URL) return { ...base, source: 'url', fileName: null, sizeBytes: null, updatedAt: null };
  const local = await findLocalInstaller();
  if (!local) return { ...base, source: 'none', fileName: null, sizeBytes: null, updatedAt: null };
  return {
    ...base,
    source: local.source,
    fileName: local.fileName,
    sizeBytes: local.sizeBytes,
    updatedAt: local.mtime.toISOString(),
  };
}

/** Keeps the original name readable but safe as a file name and in Content-Disposition. */
function safeInstallerName(raw: string): string {
  const base = (raw.split(/[\\/]/).pop() ?? '').normalize('NFKC');
  const cleaned = base
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '') // no hidden files / leading dots
    .trim()
    .slice(-120);
  if (!cleaned.toLowerCase().endsWith('.exe') || cleaned.length <= 4) {
    throw badRequest('File harus installer Windows (.exe)');
  }
  return cleaned;
}

/**
 * Streams an uploaded installer to a temp file, checks it is a Windows executable, then
 * replaces the previous upload. Only one uploaded installer is kept.
 */
export async function saveUploadedInstaller(body: Readable, rawName: string): Promise<DesktopInstallerDTO> {
  const fileName = safeInstallerName(rawName);
  const dir = path.resolve(env.DESKTOP_UPLOAD_DIR);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.upload-${randomBytes(8).toString('hex')}.tmp`);

  let received = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      received += chunk.length;
      if (received > MAX_INSTALLER_BYTES) done(new AppError(413, 'VALIDATION_ERROR', 'Ukuran installer maksimal 100 MB'));
      else done(null, chunk);
    },
  });

  try {
    await pipeline(body, limit, createWriteStream(tmp));
    if (received === 0) throw badRequest('File installer kosong');

    // Every Windows PE file starts with "MZ".
    const handle = await open(tmp, 'r');
    const magic = Buffer.alloc(2);
    try {
      await handle.read(magic, 0, 2, 0);
    } finally {
      await handle.close();
    }
    if (magic.toString('latin1') !== 'MZ') throw badRequest('File bukan installer Windows (.exe) yang valid');

    await removeInstallersIn(dir);
    await rename(tmp, path.join(dir, fileName));
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
  return getInstallerStatus();
}

/** Deletes the Owner's upload; the download falls back to DESKTOP_INSTALLER_DIR (or disappears). */
export async function removeUploadedInstaller(): Promise<DesktopInstallerDTO> {
  await removeInstallersIn(path.resolve(env.DESKTOP_UPLOAD_DIR));
  return getInstallerStatus();
}

async function removeInstallersIn(dir: string): Promise<void> {
  const names = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(
    names.filter((n) => n.toLowerCase().endsWith('.exe')).map((n) => rm(path.join(dir, n), { force: true })),
  );
}
