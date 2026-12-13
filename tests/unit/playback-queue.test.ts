import { expect, it, vi } from 'vitest';
import { playQueue } from '../../src/platform/audio/playback-queue';

it('does not announce a waiting interval after a cancelled adapter resolves', async () => {
  const controller = new AbortController();
  const waiting = vi.fn();
  const play = vi.fn(async () => {
    controller.abort();
  });
  await expect(
    playQueue({
      items: ['a', 'b'],
      signal: controller.signal,
      from: 0,
      play,
      waiting,
      gap: () => 2,
    }),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(play).toHaveBeenCalledTimes(1);
  expect(waiting).not.toHaveBeenCalled();
});
it('starts at the selected item and skips the final gap', async () => {
  const played: string[] = [];
  const gap = vi.fn(() => 0);
  await playQueue({
    items: ['a', 'b', 'c'],
    from: 1,
    signal: new AbortController().signal,
    gap,
    play: async (item) => {
      played.push(item);
    },
  });
  expect(played).toEqual(['b', 'c']);
  expect(gap.mock.calls).toEqual([['b']]);
});
