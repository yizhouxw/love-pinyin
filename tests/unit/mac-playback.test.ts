import { afterEach, expect, it, vi } from 'vitest';
import {
  readGuidancePreference,
  saveGuidancePreference,
} from '../../src/platform/guidance-preference';
import {
  readPlaybackPreference,
  savePlaybackPreference,
} from '../../src/platform/playback-preference';
import { readMode, saveMode } from '../../src/platform/device-preferences';
import { readPoemId, rememberPoem } from '../../src/platform/poetry-preference';
import { readScenePreference, saveScenePreference } from '../../src/platform/game-preferences';
import { readWordProgress, saveWordProgress } from '../../src/platform/word-practice-progress';
import { gameCatalog } from '../../src/domain/games';
afterEach(() => vi.unstubAllGlobals());

function launch(defaults: Record<string, string>, accept = true) {
  const postMessage = vi.fn(async ({ key, value }: { key: string; value: string }) => {
    if (accept) defaults[key] = value;
    return accept;
  });
  vi.stubGlobal('window', {
    __LOVE_PINYIN_MAC_APP__: true,
    devicePreferences: { ...defaults },
    webkit: { messageHandlers: { preferences: { postMessage } } },
  });
  for (const name of ['localStorage', 'sessionStorage'])
    vi.stubGlobal(name, { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
  return postMessage;
}
it('restores settings, games and separate word marks across native port changes without persisting guest gaps', async () => {
  const defaults = {};
  launch(defaults);
  const guidance = { enabled: false, familyDefault: true };
  const gap = { seconds: 1.5, familyDefault: 1 };
  saveGuidancePreference(guidance);
  savePlaybackPreference(gap, false);
  savePlaybackPreference({ ...gap, seconds: 2 }, true);
  saveMode('dailyMode', 'spelling');
  rememberPoem(4);
  for (const [i, game] of gameCatalog.games.entries())
    saveScenePreference(game.id, { speed: 'slow', difficulty: 'auto', taskCount: 5 + i });
  await saveWordProgress(['word-01:read'], 'original');
  await saveWordProgress(['word-02:write'], 'household');
  launch(defaults);
  expect(readGuidancePreference()).toEqual(guidance);
  expect(readPlaybackPreference(false)).toEqual(gap);
  expect(readPlaybackPreference(true)).toBeNull();
  expect(readMode('dailyMode')).toBe('spelling');
  expect(readMode('wordMode')).toBe('direct');
  expect(readPoemId()).toBe(4);
  for (const [i, game] of gameCatalog.games.entries())
    expect(readScenePreference(game.id).taskCount).toBe(5 + i);
  expect(readWordProgress('original')).toEqual(['word-01:read']);
  expect(readWordProgress('household')).toEqual(['word-02:write']);
});
it('refuses to replace damaged records', () => {
  const post = launch({ 'words.original': '[42]' });
  expect(() => saveWordProgress(['new'], 'original')).toThrow('INVALID_WORD_PROGRESS');
  expect(post).not.toHaveBeenCalled();
});
it('does not report success or replace the cached marks if the native host refuses', async () => {
  launch({ 'words.original': '["old"]' }, false);
  await expect(saveWordProgress(['next'], 'original')).rejects.toThrow('MAC_STORAGE_FAILED');
  expect(readWordProgress('original')).toEqual(['old']);
});

it('restores the selected reading item across Mac ports and ignores corrupt resume data', async () => {
  const { readPosition, rememberPosition } = await import('../../src/platform/study-position');
  const defaults = { resume: '{"last":"texts","extension":"false"}' };
  launch(defaults);
  expect(readPosition()).toEqual({});
  const place = { last: 'daily-reading', day: 'day-02', section: 'vowels', item: 'third' } as const;
  rememberPosition(place);
  await Promise.resolve();
  launch(defaults);
  expect(readPosition()).toEqual(place);
});
