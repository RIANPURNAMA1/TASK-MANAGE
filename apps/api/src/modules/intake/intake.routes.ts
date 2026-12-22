import { timingSafeEqual } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError, unauthenticated } from '../../lib/errors';
import { createLimiter, rateLimit } from '../../lib/rate-limit';
import {
  createIntakeCard,
  intakeCardStatuses,
  intakeEnabled,
  setIntakeCardStatus,
} from './intake.service';

export const intakeRouter = Router();

// Per route, not `router.use`: that would also throttle every other API request passing through.
const limit = rateLimit(createLimiter('intake', 60, 60));

/** Autentikasi server-ke-server: header `x-intake-key` harus sama dengan INTAKE_SECRET. */
const requireIntakeKey: RequestHandler = (req, _res, next) => {
  if (!intakeEnabled()) return next(new AppError(503, 'INTERNAL_ERROR', 'Integrasi intake belum dikonfigurasi'));
  const given = Buffer.from(String(req.header('x-intake-key') ?? ''));
  const expected = Buffer.from(env.INTAKE_SECRET!);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return next(unauthenticated('Kunci intake salah'));
  }
  next();
};

const createSchema = z.object({
  title: z.string().trim().min(1).max(220),
  descriptionHtml: z.string().max(900_000).default(''),
  type: z.enum(['bug', 'perbaikan', 'fitur_baru']),
  priority: z.enum(['rendah', 'sedang', 'tinggi']).default('sedang'),
  sourceUrl: z.string().url().max(500).optional(),
  requester: z.string().trim().max(255).optional(),
});

intakeRouter.post('/intake/cards', limit, requireIntakeKey, async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    res.status(201).json(await createIntakeCard(input));
  } catch (err) {
    next(err);
  }
});

intakeRouter.get('/intake/cards', limit, requireIntakeKey, async (req, res, next) => {
  try {
    const ids = z
      .string()
      .default('')
      .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100))
      .parse(req.query.ids);
    res.json({ cards: ids.length ? await intakeCardStatuses(ids) : [] });
  } catch (err) {
    next(err);
  }
});

const statusSchema = z.object({ status: z.enum(['baru', 'diproses', 'selesai', 'ditolak']) });

intakeRouter.patch('/intake/cards/:id', limit, requireIntakeKey, async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    res.json(await setIntakeCardStatus(String(req.params.id), status));
  } catch (err) {
    next(err);
  }
});
