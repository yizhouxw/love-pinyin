import type { PracticeSource } from '../domain/practice-packs';
import type { ReadingMode } from '../domain/pinyin-spelling';
import { isGuest, guestPrefix } from './guest';
import { isMacApp } from './mac-app';

type ModeKey = 'dailyMode' | 'wordMode';
type WordKey = 'words.household' | 'words.original';
type Key = 'resume' | ModeKey | WordKey | 'guidance' | 'gap' | 'poem' | `scene.${string}`;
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
  return key === 'gap' ? guestPrefix + 'playback-gap' : guestPrefix + 'pref.' + key;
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
  try {
    return readDevice(key, 'love-pinyin.' + key) === 'spelling' ? 'spelling' : 'direct';
  } catch {
    return 'direct';
  }
}
export function saveMode(key: ModeKey, mode: ReadingMode) {
  savePreference(key, 'love-pinyin.' + key, mode);
}

// Zoom and hints belong to the current tab, independent of persistent difficulty.
function sceneViewKey(id: string) {
  return (isGuest() ? guestPrefix + 'pref.scene-view.' : 'love-pinyin.scene-view.') + id;
}
export function readSceneView(id: string) {
  return sessionStorage.getItem(sceneViewKey(id));
}
export function saveSceneView(id: string, value: string) {
  sessionStorage.setItem(sceneViewKey(id), value);
}

const sourceKey = 'love-pinyin-ios-practice-source';
const backupDateKey = 'love-pinyin.ios.last-backup';
export function readPracticeSource(): PracticeSource {
  try {
    return localStorage.getItem(sourceKey) === 'household' ? 'household' : 'original';
  } catch {
    return 'original';
  }
}
export function savePracticeSource(source: PracticeSource) {
  // Reloading after a failed write would silently switch back to the wrong material.
  localStorage.setItem(sourceKey, source);
}
export function readBackupDate() {
  try {
    const date = Date.parse(localStorage.getItem(backupDateKey) ?? '');
    return Number.isFinite(date) ? date : null;
  } catch {
    return null;
  }
}
export function rememberBackup(date: Date) {
  try {
    localStorage.setItem(backupDateKey, date.toISOString());
  } catch {
    /* The exported file is already safe. */
  }
}
