import { SOCKET_ID_HEADER } from '@nexus/shared';
import type { RequestHandler } from 'express';
import { RateLimiterRes } from 'rate-limiter-flexible';
import { forbidden, unauthenticated } from '../lib/errors';
import { createLimiter, tooManyRequests } from '../lib/rate-limit';
import { isAllowedForApiToken } from '../modules/auth/api-token.policy';
import { API_TOKEN_PREFIX, resolveApiToken } from '../modules/auth/api-token.service';
import { resolveActor } from '../modules/auth/resolve-actor';

function bearerToken(header: string | undefined): string | undefined {
  if (!header?.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim() || undefined;
}

/** Per token, on top of the per-IP limit of the whole API. */
const apiTokenLimiter = createLimiter('api-token', 60, 60);

/**
 * Requires a valid access token or personal API token; populates `req.actor`.
 * API tokens are accepted here only (not by Socket.IO, which uses `resolveActor`) and only
 * on the routes listed in `api-token.policy`.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = bearerToken(req.headers.authorization);

  if (token?.startsWith(API_TOKEN_PREFIX)) {
    const resolved = await resolveApiToken(token);
    if (!resolved) throw unauthenticated('Token API tidak valid, dicabut, atau kedaluwarsa');
    try {
      await apiTokenLimiter.consume(resolved.tokenId);
    } catch (err) {
      if (err instanceof RateLimiterRes) throw tooManyRequests(err.msBeforeNext / 1000);
      throw err;
    }
    // `req.path` is relative to the API router, e.g. `/cards/abc`.
    if (!isAllowedForApiToken(req.method, req.path, resolved.access)) {
      throw forbidden('Token API ini tidak boleh dipakai untuk aksi tersebut');
    }
    req.actor = resolved.actor;
    next();
    return;
  }

  const actor = await resolveActor(token);
  if (!actor) throw unauthenticated();

  req.actor = actor;
  const socketId = req.headers[SOCKET_ID_HEADER];
  if (typeof socketId === 'string' && socketId.length <= 64) req.socketId = socketId;
  next();
};
