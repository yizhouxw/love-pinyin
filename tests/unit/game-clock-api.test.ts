import { afterEach, expect, it, vi } from 'vitest';
import { householdApi } from '../../src/platform/api-client';

vi.mock('../../src/platform/product', () => ({ playPinyin: true }));
afterEach(() => vi.unstubAllGlobals());

it('orders heartbeat and pause at dispatch even when the heartbeat is still in flight', async () => {
  vi.stubGlobal('document', { cookie: '' });
  let finish!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({}))
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', send);
  await householdApi('/sessions', { method: 'POST' });
  const heartbeat = householdApi('/games/heartbeat', { method: 'POST' });
  await householdApi('/games/pause', { method: 'POST' });
  finish(Response.json({}));
  await heartbeat;
  const headers = send.mock.calls.map(([, options]) => new Headers(options?.headers));
  const pages = headers.map((h) => h.get('X-LP-Game-Page'));
  expect(pages[0]).toMatch(/^[0-9a-f]{32}$/);
  expect(new Set(pages).size).toBe(1);
  expect(headers.map((h) => h.get('X-LP-Game-Sequence'))).toEqual([null, '1', '2']);
});
