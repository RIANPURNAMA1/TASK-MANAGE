import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createApi } from './client';
import { createServer } from './server';

// stdout carries the protocol; anything human-readable goes to stderr.
const { WORKBASE_URL, WORKBASE_TOKEN } = process.env;
if (!WORKBASE_URL || !WORKBASE_TOKEN) {
  console.error('Set WORKBASE_URL dan WORKBASE_TOKEN (buat token di Pengaturan akun → Token API).');
  process.exit(1);
}

const api = createApi({ url: WORKBASE_URL, token: WORKBASE_TOKEN });
serveStdio(() => createServer(api));
