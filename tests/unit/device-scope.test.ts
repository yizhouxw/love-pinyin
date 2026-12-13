import { afterEach, expect, it, vi } from 'vitest';
import { readMode, saveMode } from '../../src/platform/device-preferences';
import { readSceneDisplay, saveSceneDisplay } from '../../src/platform/game-preferences';
import { leaveGuest, startGuest } from '../../src/platform/guest';

function storage() {
  const entries: Record<string, string> = {};
  return Object.assign(entries as object, {
    getItem: (key: string) => entries[key] ?? null,
    setItem: (key: string, value: string) => {
      entries[key] = value;
    },
    removeItem: (key: string) => {
      delete entries[key];
    },
  });
}
afterEach(() => vi.unstubAllGlobals());
it('keeps household reading modes and game view separate from temporary guest settings', () => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('window', { location: { reload: vi.fn() } });
  saveMode('dailyMode', 'spelling');
  expect(readMode('dailyMode')).toBe('spelling');
  expect(readMode('wordMode')).toBe('direct');
  const scene = { enlarged: true, assist: true };
  saveSceneDisplay('river', scene);
  startGuest();
  expect(readSceneDisplay('river')).toEqual({ enlarged: false, assist: false });
  expect(readMode('dailyMode')).toBe('direct');
  saveMode('wordMode', 'spelling');
  saveSceneDisplay('river', { enlarged: false, assist: true });
  expect(readMode('wordMode')).toBe('spelling');
  leaveGuest();
  expect(Object.keys(sessionStorage).some((key) => key.startsWith('lp.guest.'))).toBe(false);
  expect(JSON.parse(sessionStorage.getItem('love-pinyin.scene-view.river')!)).toEqual(scene);
  expect(localStorage.getItem('love-pinyin.wordMode')).toBeNull();
});
