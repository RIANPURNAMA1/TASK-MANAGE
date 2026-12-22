import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

/** Empty strings in .env mean "not configured". */
const optional = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const list = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().url(),
    /** Optional. Without Redis the API runs jobs in-process and keeps real-time state in memory (single instance). */
    REDIS_URL: optional,
    WEB_URL: z.string().url(),
    CORS_ORIGINS: list,

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET must be at least 32 characters'),
    MIN_DESKTOP_VERSION: z.string().default('0.0.0'),
    /** Optional public URL of the desktop installer (e.g. a release asset). Wins over DESKTOP_INSTALLER_DIR. */
    DESKTOP_DOWNLOAD_URL: optional,
    /** Folder holding the Windows NSIS installer; the newest *-setup.exe is served at /downloads/desktop. */
    DESKTOP_INSTALLER_DIR: z
      .string()
      .default(path.join(repoRoot, 'apps', 'desktop', 'src-tauri', 'target', 'release', 'bundle', 'nsis')),
    /**
     * Where the installer uploaded by the Owner (Admin → Aplikasi desktop) is kept. Must survive
     * redeploys, like STORAGE_LOCAL_DIR. Takes precedence over DESKTOP_INSTALLER_DIR.
     */
    DESKTOP_UPLOAD_DIR: z.string().default(path.join(repoRoot, '.data', 'desktop-installer')),

    /**
     * WhatsApp gateway (Baileys, unofficial). Enable on exactly ONE API process: two processes
     * sharing one linked device kick each other off. Session files hold the device keys — keep
     * WHATSAPP_AUTH_DIR private (it lives under the git-ignored .data folder by default).
     */
    WHATSAPP_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    WHATSAPP_AUTH_DIR: z.string().default(path.join(repoRoot, '.data', 'whatsapp-auth')),

    GOOGLE_CLIENT_ID: z.string().default(''),
    GOOGLE_CLIENT_SECRET: z.string().default(''),
    GOOGLE_REDIRECT_URI: z.string().default(''),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().default(path.join(repoRoot, '.data', 'uploads')),
    S3_ENDPOINT: optional,
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: optional,
    S3_ACCESS_KEY_ID: optional,
    S3_SECRET_ACCESS_KEY: optional,
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),

    /** `true` = akun baru dari link undangan harus verifikasi email dulu. Bawaan `false`: langsung bisa login. */
    REQUIRE_EMAIL_VERIFICATION: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),

    SMTP_HOST: optional,
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
    MAIL_FROM: z.string().default('Mendunia Workbase <no-reply@nexustask.local>'),
    TZ_DEFAULT: z.string().default('Asia/Jakarta'),
    DAILY_DIGEST_HOUR: z.coerce.number().int().min(0).max(23).default(8),

    // Intake: kartu kiriman sistem lain (server-ke-server). INTAKE_SECRET kosong = nonaktif.
    INTAKE_SECRET: optional,
    INTAKE_PROJECT_ID: optional,
    INTAKE_ACTOR_EMAIL: optional,

    // Workbase Agent. A provider is offered only when its key is set; leave blank to disable it.
    AGENT_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    ANTHROPIC_API_KEY: optional,
    OPENAI_API_KEY: optional,
    GEMINI_API_KEY: optional,
    GROQ_API_KEY: optional,
    /** `brave` or `tavily`; needs the matching key below. */
    AGENT_SEARCH_PROVIDER: optional,
    BRAVE_API_KEY: optional,
    TAVILY_API_KEY: optional,
    /** 32 bytes as 64 hex chars or base64; encrypts MCP connector tokens at rest. */
    AGENT_ENCRYPTION_KEY: optional,
    /** Exact prices per model, e.g. {"gpt-4o-mini":{"input":0.15,"output":0.6}} (USD per 1M tokens). */
    AGENT_PRICING_JSON: optional,
    AGENT_MAX_RUN_COST_USD: z.coerce.number().positive().default(0.5),
    AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(40).default(12),
  })
  .refine(
    (e) => e.STORAGE_DRIVER !== 's3' || (e.S3_ENDPOINT && e.S3_BUCKET && e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY),
    { message: 'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY' },
  );

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast at boot with a readable message rather than at first use.
  console.error('Invalid environment configuration:', parsed.error.flatten());
  process.exit(1);
}

export const env = parsed.data;

export const config = {
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  redisEnabled: Boolean(env.REDIS_URL),
  requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
  googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI),
  accessTokenTtlSeconds: 15 * 60,
  refreshTokenTtlDays: 30,
  refreshGraceSeconds: 20,
  apiPrefix: '/api/v1',
} as const;

/**
 * Origins the Tauri webview serves the bundled app from (PRD §4): `tauri://localhost` on
 * macOS/Linux, `http(s)://tauri.localhost` on Windows. Always allowed next to CORS_ORIGINS.
 */
export const DESKTOP_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'] as const;
export const allowedOrigins: string[] = [...env.CORS_ORIGINS, ...DESKTOP_ORIGINS];
