import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';
import { apiBase, createApi } from './client';
import { htmlToText, textToHtml, toId } from './format';
import { createServer } from './server';

const card = (id: string, listId: string, position: string) => ({
  id, listId, position, projectId: 'p1', title: id, priority: 'NONE', dueDate: null, completedAt: null,
  assignees: [], labels: [], checklist: { done: 0, total: 0 },
});

/** A fake Workbase that records what the tools send. */
async function setup() {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1', '');
    calls.push({ method: init.method!, path, body: init.body ? JSON.parse(init.body as string) : undefined });
    const json = path.endsWith('/board')
      ? {
          project: { id: 'p1', name: 'P' },
          lists: [{ id: 'l1', name: 'To Do' }, { id: 'l2', name: 'Done' }],
          cards: [card('c1', 'l1', 'a0'), card('c3', 'l2', 'a1'), card('c2', 'l2', 'a0')],
        }
      : card('c1', 'l1', 'a0');
    return new Response(JSON.stringify(json), { status: 200 });
  }) as typeof fetch;

  const server = createServer(createApi({ url: 'http://localhost:4000', token: 't', fetch: fakeFetch }));
  const client = new Client({ name: 'test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  return { client, calls };
}

describe('tools', () => {
  it('offers no delete tool and marks reads as read-only', async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).filter((n) => /delete|archive|remove/.test(n))).toEqual([]);
    expect(tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort()).toEqual(
      ['get_board', 'get_card', 'list_my_tasks', 'list_projects'],
    );
  });

  it('moves a card to the bottom of a list found by name', async () => {
    const { client, calls } = await setup();
    const res = await client.callTool({ name: 'move_card', arguments: { card: 'c1', list: 'done' } });
    expect(res.isError).toBeFalsy();
    expect(calls.at(-1)).toEqual({ method: 'POST', path: '/cards/c1/move', body: { listId: 'l2', prevId: 'c3', nextId: null } });
  });

  it('refuses ids that would change the API path', async () => {
    const { client, calls } = await setup();
    const res = await client.callTool({ name: 'get_card', arguments: { card: '../admin/users' } });
    expect(res.isError).toBe(true);
    expect(calls).toEqual([]);
  });
});

describe('helpers', () => {
  it('reads ids from Workbase links', () => {
    expect(toId('https://workbase.mendunia.id/projects/abc123', 'project')).toBe('abc123');
    expect(toId('https://workbase.mendunia.id/projects/abc?card=def', 'card')).toBe('def');
  });

  it('escapes written text and reads it back', () => {
    const text = 'a <script> & "b"\nbaris\n\nparagraf';
    expect(textToHtml(text)).not.toContain('<script>');
    expect(htmlToText(textToHtml(text))).toBe('a <script> & "b"\nbaris\nparagraf');
  });

  it('only sends the token over https or to localhost', () => {
    expect(() => apiBase('http://workbase.mendunia.id')).toThrow();
    expect(apiBase('https://workbase.mendunia.id/')).toBe('https://workbase.mendunia.id/api/v1');
  });
});
