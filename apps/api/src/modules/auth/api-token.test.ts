import { prisma } from '@nexus/db';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import type { Actor } from '../access/actor';
import { isAllowedForApiToken } from './api-token.policy';
import { createApiToken, revokeApiToken } from './api-token.service';
import { createSession, revokeUserSessions } from './session.service';
import { signAccessToken } from './token.service';

/** Personal API tokens against a real database in an isolated organization. */
const app = createApp();
const tag = `pat${Date.now().toString(36)}`;
const ids = { org: '', member: '', outsider: '', div: '', proj: '', list: '', card: '' };

const actor = (userId: string): Actor => ({ userId, sessionId: 'test', orgId: ids.org, orgRole: 'MEMBER' });
const issue = (userId: string, access: 'READ' | 'READ_WRITE' = 'READ') =>
  createApiToken(actor(userId), { name: 'test', access, expiresInDays: 1 }, null);
const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token: string) =>
  request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
  const org = await prisma.organization.create({ data: { name: `Test ${tag}` } });
  ids.org = org.id;
  const mk = async (name: string) =>
    (await prisma.user.create({ data: { name, email: `${name}.${tag}@test.local`, emailVerifiedAt: new Date(), orgMemberships: { create: { orgId: org.id, role: 'MEMBER' } } } })).id;
  ids.member = await mk('member');
  ids.outsider = await mk('outsider');
  ids.div = (await prisma.division.create({ data: { orgId: org.id, name: `Div ${tag}`, members: { create: [{ userId: ids.member }] } } })).id;
  ids.proj = (await prisma.project.create({ data: { divisionId: ids.div, name: `Proj ${tag}`, isPrivate: true, createdById: ids.member, members: { create: [{ userId: ids.member, role: 'ADMIN' }] } } })).id;
  ids.list = (await prisma.boardList.create({ data: { projectId: ids.proj, name: 'To Do', position: 'a0' } })).id;
  ids.card = (await prisma.card.create({ data: { projectId: ids.proj, listId: ids.list, title: 'Kartu', createdById: ids.member, position: 'a0' } })).id;
});

afterAll(async () => {
  const users = [ids.member, ids.outsider];
  await prisma.auditLog.deleteMany({ where: { orgId: ids.org } });
  await prisma.project.deleteMany({ where: { id: ids.proj } });
  await prisma.organization.deleteMany({ where: { id: ids.org } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

describe('API token access', () => {
  it('reads with a READ token but cannot write', async () => {
    const { token } = await issue(ids.member);
    expect((await call('get', `/projects/${ids.proj}/board`, token)).status).toBe(200);
    expect((await call('patch', `/cards/${ids.card}`, token).send({ title: 'x' })).status).toBe(403);
  });

  it('writes with a READ_WRITE token, as the owner', async () => {
    const { token } = await issue(ids.member, 'READ_WRITE');
    const res = await call('post', `/projects/${ids.proj}/cards`, token).send({ listId: ids.list, title: 'Dari token' });
    expect(res.status).toBe(201);
    const card = await prisma.card.findFirstOrThrow({ where: { projectId: ids.proj, title: 'Dari token' } });
    expect(card.createdById).toBe(ids.member);
  });

  it('never exceeds what its owner may see', async () => {
    const { token } = await issue(ids.outsider, 'READ_WRITE');
    expect([403, 404]).toContain((await call('get', `/projects/${ids.proj}/board`, token)).status);
    expect([403, 404]).toContain((await call('patch', `/cards/${ids.card}`, token).send({ title: 'x' })).status);
  });

  it.each([
    ['get', '/me'],
    ['get', '/me/api-tokens'],
    ['post', '/me/api-tokens'],
    ['post', '/me/password'],
    ['get', '/auth/sessions'],
    ['delete', '/auth/sessions'],
    ['get', '/admin/users'],
    ['get', '/chat/channels'],
    ['delete', '/checklist/x'],
  ] as const)('%s %s is closed to tokens', async (method, path) => {
    const { token, id } = await issue(ids.member, 'READ_WRITE');
    expect((await call(method, path, token)).status).toBe(403);
    await revokeApiToken(actor(ids.member), id, null);
  });

  it('matches routes exactly', () => {
    expect(isAllowedForApiToken('GET', '/projects/a/board/extra', 'READ')).toBe(false);
    expect(isAllowedForApiToken('HEAD', '/projects', 'READ')).toBe(false);
    expect(isAllowedForApiToken('DELETE', '/cards/a', 'READ_WRITE')).toBe(false);
  });
});

describe('API token lifecycle', () => {
  it('rejects a wrong secret, a revoked token and an expired token', async () => {
    const created = await issue(ids.member);
    expect((await call('get', '/projects', `${created.token}x`)).status).toBe(401);
    await prisma.apiToken.update({ where: { id: created.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('get', '/projects', created.token)).status).toBe(401);

    const other = await issue(ids.member);
    await revokeApiToken(actor(ids.member), other.id, null);
    expect((await call('get', '/projects', other.token)).status).toBe(401);
  });

  it('cannot revoke someone else’s token', async () => {
    const { id } = await issue(ids.member);
    await expect(revokeApiToken(actor(ids.outsider), id, null)).rejects.toMatchObject({ status: 404 });
  });

  it('stops working when the user is deactivated or signs out everywhere', async () => {
    const { token } = await issue(ids.outsider);
    await prisma.user.update({ where: { id: ids.outsider }, data: { deactivatedAt: new Date() } });
    expect((await call('get', '/projects', token)).status).toBe(401);
    await prisma.user.update({ where: { id: ids.outsider }, data: { deactivatedAt: null } });
    expect((await call('get', '/projects', token)).status).toBe(200);
    await revokeUserSessions(ids.outsider);
    expect((await call('get', '/projects', token)).status).toBe(401);
  });

  it('is managed through a normal login session, storing only a hash', async () => {
    const session = await createSession(ids.member, { deviceType: 'WEB', deviceName: 'test', ipAddress: null });
    const jwt = await signAccessToken({ userId: ids.member, sessionId: session.sessionId });

    const created = await call('post', '/me/api-tokens', jwt).send({ name: 'Laptop' });
    expect(created.status).toBe(201);
    expect(created.body.access).toBe('READ');
    const stored = await prisma.apiToken.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(created.body.token).not.toContain(stored.tokenHash);

    const listed = await call('get', '/me/api-tokens', jwt);
    expect(JSON.stringify(listed.body)).not.toContain(created.body.token);
    expect((await call('delete', `/me/api-tokens/${created.body.id}`, jwt)).status).toBe(204);
  });
});
