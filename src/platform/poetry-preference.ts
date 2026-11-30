import { isGuest } from './guest';
import { isMacApp } from './mac-app';

export const poemKey = 'lp.last-poem';

export function readPoemId(): number {
  try {
    // The Mac launcher uses a fresh loopback port on every launch.
    if (isMacApp()) {
      const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(poemKey + '='));
      return Number(cookie?.slice(poemKey.length + 1));
    }
    return Number((isGuest() ? sessionStorage : localStorage).getItem(poemKey));
  } catch {
    return NaN;
  }
}

export function rememberPoem(id: number) {
  try {
    if (isMacApp()) {
      document.cookie = `${poemKey}=${id}; Path=/; Max-Age=34560000; SameSite=Strict`;
    } else {
      (isGuest() ? sessionStorage : localStorage).setItem(poemKey, String(id));
    }
  } catch {
    // Selecting a poem still works when browser storage is unavailable.
  }
}
