import { isAndroidApp } from './android-app';
import { androidProgress } from './android-progress';
import { isGuest } from './guest';
import { readDevice, saveMarks } from './device-preferences';
const markKey = (source: string) => (source === 'household' ? 'words.household' : 'words.original');
const key = 'love-pinyin-word-practice-v1';
const guest = new Map<string, string[]>();
function storageKey(contentId: string) {
  return contentId === 'household' ? key : `${key}:${contentId}`;
}
export function readWordProgress(contentId: string): string[] {
  if (isAndroidApp()) return androidProgress<string[]>(`word:${contentId}`) ?? [];
  if (isGuest()) return guest.get(contentId) ?? [];
  const value: unknown = JSON.parse(readDevice(markKey(contentId), storageKey(contentId)) ?? '[]');
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
    throw new Error('INVALID_WORD_PROGRESS');
  return value as string[];
}
export function saveWordProgress(value: string[], contentId: string) {
  const merged = [...new Set([...readWordProgress(contentId), ...value])];
  if (isAndroidApp()) androidProgress(`word:${contentId}`, merged);
  else if (isGuest()) guest.set(contentId, merged);
  else return saveMarks(markKey(contentId), storageKey(contentId), JSON.stringify(merged));
}
