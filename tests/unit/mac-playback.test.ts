import { afterEach, expect, it, vi } from 'vitest';
import {
  readGuidancePreference,
  saveGuidancePreference,
} from '../../src/platform/guidance-preference';
import {
  readPlaybackPreference,
  savePlaybackPreference,
} from '../../src/platform/playback-preference';
import { readMacPlayback, saveMacPlayback } from '../../src/platform/mac-app';

afterEach(() => vi.unstubAllGlobals());

it('restores Mac playback choices on a fresh origin without persisting guest gaps', () => {
  const defaults: Record<string, string> = {};
  const postMessage = ({ key, value }: { key: string; value: string }) => {
    defaults[key] = value;
  };
  function launch() {
    vi.stubGlobal('window', {
      __LOVE_PINYIN_MAC_APP__: true,
      macPlayback: { ...defaults },
      webkit: { messageHandlers: { playback: { postMessage } } },
    });
    for (const name of ['localStorage', 'sessionStorage'])
      vi.stubGlobal(name, { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
  }
  launch();
  const guidance = { enabled: false, familyDefault: true };
  const gap = { seconds: 1.5, familyDefault: 1 };
  saveGuidancePreference(guidance);
  savePlaybackPreference(gap, false);
  savePlaybackPreference({ ...gap, seconds: 2 }, true);
  saveMacPlayback('dailyMode', 'spelling');
  launch();
  expect(readGuidancePreference()).toEqual(guidance);
  expect(readPlaybackPreference(false)).toEqual(gap);
  expect(readPlaybackPreference(true)).toBeNull();
  expect(readMacPlayback('dailyMode')).toBe('spelling');
  expect(readMacPlayback('wordMode')).toBeUndefined();
});
