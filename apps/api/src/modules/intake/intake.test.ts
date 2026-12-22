import { prisma } from '@nexus/db';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';

// `env` is read at import time; override whatever the local .env points at.
const KEY = vi.hoisted(() => {
  process.env.INTAKE_SECRET = 'test-intake-secret';
  process.env.INTAKE_PROJECT_ID = '';
  process.env.INTAKE_ACTOR_EMAIL = '';
  return 'test-intake-secret';
});

const app = createApp();
const tag = `itk${Date.now().toString(36)}`;
const ids = { org: '', user: '', proj: '', ordinary: '' };

const send = (method: 'get' | 'post' | 'patch', path: string) =>
  request(app)[method](`/api/v1${path}`).set('x-intake-key', KEY);

beforeAll(async () => {
  ids.org = (await prisma.organization.create({ data: { name: `Test ${tag}` } })).id;
  ids.user = (await prisma.user.create({ data: { name: 'owner', email: `owner.${tag}@test.local` } })).id;
  const division = await prisma.division.create({ data: { orgId: ids.org, name: `Div ${tag}` } });
  const project = await prisma.project.create({ data: { divisionId: division.id, name: `Intake ${tag}`, createdById: ids.user, intakeTarget: true } });
  ids.proj = project.id;
  const list = await prisma.boardList.create({ data: { projectId: project.id, name: 'Baru', position: 'a0' } });
  ids.ordinary = (await prisma.card.create({ data: { projectId: project.id, listId: list.id, title: 'Kartu biasa', createdById: ids.user, position: 'a0' } })).id;
});

afterAll(async () => {
  await prisma.project.deleteMany({ where: { id: ids.proj } });
  await prisma.organization.deleteMany({ where: { id: ids.org } });
  await prisma.user.deleteMany({ where: { id: ids.user } });
  await prisma.$disconnect();
});

describe('intake API', () => {
  it('rejects a missing or wrong key', async () => {
    expect((await request(app).get('/api/v1/intake/cards')).status).toBe(401);
    expect((await request(app).get('/api/v1/intake/cards').set('x-intake-key', 'wrong')).status).toBe(401);
  });

  it('creates a card, reports it and updates its status', async () => {
    const created = await send('post', '/intake/cards').send({ title: 'Tombol rusak', type: 'bug' });
    expect(created.status).toBe(201);
    const { cardId } = created.body;

    const listed = await send('get', `/intake/cards?ids=${cardId}`);
    expect(listed.body.cards).toHaveLength(1);
    expect((await send('patch', `/intake/cards/${cardId}`).send({ status: 'selesai' })).status).toBe(200);
  });

  it('cannot see or change cards it did not create', async () => {
    const listed = await send('get', `/intake/cards?ids=${ids.ordinary}`);
    expect(listed.body.cards).toEqual([]);
    expect((await send('patch', `/intake/cards/${ids.ordinary}`).send({ status: 'ditolak' })).status).toBe(404);
    const card = await prisma.card.findUniqueOrThrow({ where: { id: ids.ordinary } });
    expect(card.archivedAt).toBeNull();
  });

  it('does not throttle other API routes with the intake limit', async () => {
    let last = 0;
    for (let i = 0; i < 70; i++) last = (await request(app).get('/api/v1/me')).status;
    expect(last).toBe(401);
  });
});
