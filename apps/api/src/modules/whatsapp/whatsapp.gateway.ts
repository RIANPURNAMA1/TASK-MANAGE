import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from 'baileys';
import QRCode from 'qrcode';
import type { WhatsappGroupDTO, WhatsappState } from '@nexus/shared';
import { env } from '../../config/env';
import { conflict } from '../../lib/errors';
import { logger } from '../../lib/logger';

/**
 * One linked WhatsApp device per deployment (Baileys, unofficial multi-device protocol).
 * Outbound only: incoming messages are never read or acted on (agents talk only inside Workbase).
 *
 * The session (device keys) lives in WHATSAPP_AUTH_DIR. It is created by scanning the QR in
 * Admin organisasi → WhatsApp and reused on every restart until someone logs out.
 */

const log = logger.child({ module: 'whatsapp' });
// Baileys is very chatty at debug level; keep only its warnings.
const baileysLogger = logger.child({ module: 'baileys' }, { level: 'warn' });

let sock: WASocket | null = null;
let state: WhatsappState = env.WHATSAPP_ENABLED ? 'disconnected' : 'disabled';
let qr: string | null = null;
let phone: string | null = null;
/** True after an explicit logout/shutdown: closing the socket must not trigger a reconnect. */
let stopped = true;
let reconnectTimer: NodeJS.Timeout | null = null;

const credsFile = () => path.join(env.WHATSAPP_AUTH_DIR, 'creds.json');

export async function getWhatsappStatus(): Promise<{ state: WhatsappState; qrDataUrl: string | null; phone: string | null }> {
  return {
    state,
    qrDataUrl: state === 'qr' && qr ? await QRCode.toDataURL(qr, { margin: 1, width: 280 }) : null,
    phone,
  };
}

export function isWhatsappConnected(): boolean {
  return state === 'connected' && sock !== null;
}

/** Called at boot: reconnects only when a device was already linked (no QR loop on a fresh install). */
export async function startWhatsappIfPaired(): Promise<void> {
  if (env.WHATSAPP_ENABLED && existsSync(credsFile())) await startWhatsapp();
}

/** Opens the connection. Without a saved session this produces a QR to scan. */
export async function startWhatsapp(): Promise<void> {
  if (!env.WHATSAPP_ENABLED) throw conflict('WhatsApp gateway belum diaktifkan (WHATSAPP_ENABLED=true di .env).');
  if (sock) return;
  stopped = false;
  state = 'connecting';
  if (reconnectTimer) clearTimeout(reconnectTimer);

  const { state: auth, saveCreds } = await useMultiFileAuthState(env.WHATSAPP_AUTH_DIR);
  const latest = await fetchLatestBaileysVersion().catch(() => null);

  const s = makeWASocket({
    auth,
    ...(latest?.version && { version: latest.version }),
    browser: Browsers.ubuntu('Mendunia Workbase'),
    logger: baileysLogger,
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });
  sock = s;

  s.ev.on('creds.update', saveCreds);
  s.ev.on('connection.update', (update) => {
    if (sock !== s) return; // an older socket finishing its close
    if (update.qr) {
      qr = update.qr;
      state = 'qr';
    }
    if (update.connection === 'open') {
      state = 'connected';
      qr = null;
      phone = s.user?.id.split(':')[0]?.split('@')[0] ?? null;
      log.info({ phone }, 'WhatsApp connected');
      void drain();
    }
    if (update.connection === 'close') {
      const code = (update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      const paired = Boolean(s.authState.creds.me);
      sock = null;
      qr = null;
      phone = null;
      state = 'disconnected';
      log.warn({ code }, 'WhatsApp connection closed');

      if (code === DisconnectReason.loggedOut) {
        // Unlinked from the phone: the saved keys are useless now.
        void rm(env.WHATSAPP_AUTH_DIR, { recursive: true, force: true });
        return;
      }
      // Reconnect a linked device (and the restart WhatsApp asks for right after a QR scan),
      // but let an unscanned QR simply expire.
      if (!stopped && (paired || code === DisconnectReason.restartRequired)) {
        reconnectTimer = setTimeout(() => void startWhatsapp().catch((err) => log.error({ err }, 'reconnect failed')), 3_000);
      }
    }
  });
}

/** Unlinks the device and forgets the session. */
export async function logoutWhatsapp(): Promise<void> {
  stopped = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  const s = sock;
  sock = null;
  qr = null;
  phone = null;
  state = env.WHATSAPP_ENABLED ? 'disconnected' : 'disabled';
  if (s) await s.logout().catch(() => s.end(undefined));
  await rm(env.WHATSAPP_AUTH_DIR, { recursive: true, force: true });
}

/** Closes the socket on shutdown, keeping the session for the next start. */
export function closeWhatsapp(): void {
  stopped = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  sock?.end(undefined);
  sock = null;
}

export async function listWhatsappGroups(): Promise<WhatsappGroupDTO[]> {
  if (!sock || state !== 'connected') throw conflict('WhatsApp belum terhubung.');
  const groups = await sock.groupFetchAllParticipating();
  return Object.values(groups)
    .map((g) => ({ jid: g.id, name: g.subject || g.id, size: g.participants.length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

// ─── outgoing queue ───────────────────────────────────────────────────
// Messages go out one by one with a pause in between: bursts are what get numbers banned.

interface Outgoing {
  jid: string;
  text: string;
  at: number;
}

const MAX_QUEUE = 200;
/** Board news older than this is not worth sending after a long disconnect. */
const MAX_AGE_MS = 30 * 60_000;
const queue: Outgoing[] = [];
let draining = false;

export function enqueueWhatsapp(jid: string, text: string): void {
  if (!env.WHATSAPP_ENABLED) return;
  queue.push({ jid, text, at: Date.now() });
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  void drain();
}

/** Sends immediately, bypassing the queue: used by the admin test button. */
export async function sendWhatsappNow(jid: string, text: string): Promise<void> {
  if (!sock || state !== 'connected') throw conflict('WhatsApp belum terhubung.');
  await sock.sendMessage(jid, { text });
}

async function drain(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    while (queue.length > 0 && sock && state === 'connected') {
      const msg = queue.shift()!;
      if (Date.now() - msg.at > MAX_AGE_MS) continue;
      try {
        await sock.sendMessage(msg.jid, { text: msg.text });
      } catch (err) {
        log.warn({ err, jid: msg.jid }, 'WhatsApp send failed');
      }
      await new Promise((r) => setTimeout(r, 1_500 + Math.random() * 1_000));
    }
  } finally {
    draining = false;
  }
}
