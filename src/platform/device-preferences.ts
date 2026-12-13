import type { ReadingMode } from '../domain/pinyin-spelling';
import { isGuest } from './guest';
import { isMacApp } from './mac-app';

type ModeKey = 'dailyMode' | 'wordMode';
type WordKey = 'words.household' | 'words.original';
type Key = ModeKey | WordKey | 'guidance' | 'gap' | 'poem' | `scene.${string}`;
type Host = Window & {
  devicePreferences?: Partial<Record<Key, string>>;
  webkit?: {
    messageHandlers?: {
      preferences?: {
        postMessage(message: { key: Key; value: string }): Promise<boolean>;
      };
    };
  };
};

function host() {
  return window as Host;
}

function guestKey(key: Key) {
  return key === 'gap' ? 'lp.guest.playback-gap' : 'lp.guest.pref.' + key;
}

export function readDevice(key: Key, browserKey: string, guest = isGuest()) {
  if (guest) return sessionStorage.getItem(guestKey(key));
  if (isMacApp()) return host().devicePreferences?.[key] ?? null;
  return localStorage.getItem(browserKey);
}

function writeNative(key: Key, value: string) {
  const store = host().devicePreferences;
  const handler = host().webkit?.messageHandlers?.preferences;
  if (!store || !handler) throw new Error('MAC_STORAGE_UNAVAILABLE');
  return handler.postMessage({ key, value }).then((ok) => {
    if (ok !== true) throw new Error('MAC_STORAGE_FAILED');
    store[key] = value;
  });
}

// Practice marks need an acknowledgement. Optional preferences may remain in this page only.
export function saveMarks(key: WordKey, browserKey: string, value: string) {
  if (isMacApp()) return writeNative(key, value);
  localStorage.setItem(browserKey, value);
}

export function savePreference(
  key: Exclude<Key, WordKey>,
  browserKey: string,
  value: string,
  guest = isGuest(),
) {
  try {
    if (guest) sessionStorage.setItem(guestKey(key), value);
    else if (isMacApp()) void writeNative(key, value).catch(() => undefined);
    else localStorage.setItem(browserKey, value);
  } catch {
    // Browser storage may be disabled.
  }
}

export function readMode(key: ModeKey): ReadingMode {
  return isMacApp() && host().devicePreferences?.[key] === 'spelling' ? 'spelling' : 'direct';
}
export function saveMode(key: ModeKey, mode: ReadingMode) {
  if (isMacApp()) savePreference(key, key, mode);
}
