import type { ApiTokenAccess } from '@nexus/shared';

/**
 * Everything a personal API token may call, relative to `/api/v1`. Deny by default: a new
 * route stays closed to tokens until it is added here on purpose.
 */
const ALLOWED: readonly [method: 'GET' | 'POST' | 'PATCH', path: RegExp][] = [
  ['GET', /^\/projects$/],
  ['GET', /^\/me\/tasks$/],
  ['GET', /^\/projects\/[^/]+\/board$/],
  ['GET', /^\/cards\/[^/]+$/],
  ['GET', /^\/cards\/[^/]+\/comments$/],
  ['POST', /^\/projects\/[^/]+\/cards$/],
  ['PATCH', /^\/cards\/[^/]+$/],
  ['POST', /^\/cards\/[^/]+\/move$/],
  ['POST', /^\/cards\/[^/]+\/checklist$/],
  ['PATCH', /^\/checklist\/[^/]+$/],
  ['POST', /^\/cards\/[^/]+\/comments$/],
];

export function isAllowedForApiToken(method: string, path: string, access: ApiTokenAccess): boolean {
  if (access !== 'READ_WRITE' && method !== 'GET') return false;
  return ALLOWED.some(([allowed, pattern]) => allowed === method && pattern.test(path));
}
