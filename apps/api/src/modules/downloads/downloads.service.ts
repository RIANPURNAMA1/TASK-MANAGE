import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';

export interface LocalInstaller {
  filePath: string;
  fileName: string;
}

/** Newest Windows NSIS installer (`*-setup.exe`) in DESKTOP_INSTALLER_DIR, or null. */
export async function findLocalInstaller(): Promise<LocalInstaller | null> {
  const dir = env.DESKTOP_INSTALLER_DIR;
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return null;
  }

  let best: (LocalInstaller & { mtime: number }) | null = null;
  for (const fileName of names) {
    if (!fileName.toLowerCase().endsWith('-setup.exe')) continue;
    const filePath = path.join(dir, fileName);
    const info = await stat(filePath).catch(() => null);
    if (!info?.isFile()) continue;
    if (!best || info.mtimeMs > best.mtime) best = { filePath, fileName, mtime: info.mtimeMs };
  }
  return best && { filePath: best.filePath, fileName: best.fileName };
}

export async function isDesktopDownloadAvailable(): Promise<boolean> {
  return Boolean(env.DESKTOP_DOWNLOAD_URL) || (await findLocalInstaller()) !== null;
}
