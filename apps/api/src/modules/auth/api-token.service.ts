import { prisma, type ApiToken } from '@nexus/db';
import type { ApiTokenAccess, ApiTokenDTO, CreateApiTokenInput, CreatedApiTokenDTO } from '@nexus/shared';
import { randomToken, safeEqual, sha256 } from '../../lib/crypto';
import { badRequest, notFound } from '../../lib/errors';
import type { Actor } from '../access/actor';
import { writeAudit } from '../admin/audit';

export const API_TOKEN_PREFIX = 'wbp_';
const MAX_ACTIVE_TOKENS = 10;
/** `lastUsedAt` is for humans, so it is not rewritten on every request. */
const LAST_USED_RESOLUTION_MS = 60_000;

const activeWhere = (userId: string) => ({ userId, revokedAt: null, expiresAt: { gt: new Date() } });

const toDTO = (t: ApiToken): ApiTokenDTO => ({
  id: t.id,
  name: t.name,
  access: t.access,
  expiresAt: t.expiresAt.toISOString(),
  lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
  createdAt: t.createdAt.toISOString(),
});

export async function listApiTokens(userId: string): Promise<ApiTokenDTO[]> {
  const tokens = await prisma.apiToken.findMany({ where: activeWhere(userId), orderBy: { createdAt: 'desc' } });
  return tokens.map(toDTO);
}

/** The returned `token` is `wbp_<id>_<secret>` and exists only in this response. */
export async function createApiToken(actor: Actor, input: CreateApiTokenInput, ip: string | null): Promise<CreatedApiTokenDTO> {
  if ((await prisma.apiToken.count({ where: activeWhere(actor.userId) })) >= MAX_ACTIVE_TOKENS) {
    throw badRequest(`Maksimal ${MAX_ACTIVE_TOKENS} token aktif. Cabut salah satu dulu.`);
  }
  const secret = randomToken();
  const record = await prisma.apiToken.create({
    data: {
      userId: actor.userId,
      name: input.name,
      access: input.access,
      tokenHash: sha256(secret),
      expiresAt: new Date(Date.now() + input.expiresInDays * 24 * 3600 * 1000),
    },
  });
  await writeAudit(actor, 'api_token.created', 'ApiToken', record.id, { name: record.name, access: record.access }, ip);
  return { ...toDTO(record), token: `${API_TOKEN_PREFIX}${record.id}_${secret}` };
}

export async function revokeApiToken(actor: Actor, tokenId: string, ip: string | null): Promise<void> {
  const { count } = await prisma.apiToken.updateMany({
    where: { id: tokenId, userId: actor.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) throw notFound('Token');
  await writeAudit(actor, 'api_token.revoked', 'ApiToken', tokenId, {}, ip);
}

export async function revokeUserApiTokens(userId: string): Promise<void> {
  await prisma.apiToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Like `resolveActor`, the user and role are read on every call so changes apply immediately. */
export async function resolveApiToken(
  token: string,
): Promise<{ actor: Actor; tokenId: string; access: ApiTokenAccess } | null> {
  const rest = token.slice(API_TOKEN_PREFIX.length);
  const separator = rest.indexOf('_');
  if (separator <= 0) return null;

  const record = await prisma.apiToken.findUnique({
    where: { id: rest.slice(0, separator) },
    include: {
      user: { select: { deactivatedAt: true, orgMemberships: { select: { orgId: true, role: true }, take: 1 } } },
    },
  });
  if (!record || !safeEqual(sha256(rest.slice(separator + 1)), record.tokenHash)) return null;
  if (record.revokedAt || record.expiresAt < new Date() || record.user.deactivatedAt) return null;
  const membership = record.user.orgMemberships[0];
  if (!membership) return null;

  if (!record.lastUsedAt || Date.now() - record.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS) {
    await prisma.apiToken.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } });
  }

  return {
    tokenId: record.id,
    access: record.access,
    actor: { userId: record.userId, sessionId: `api:${record.id}`, orgId: membership.orgId, orgRole: membership.role },
  };
}
