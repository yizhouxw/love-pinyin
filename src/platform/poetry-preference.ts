import { readDevice, savePreference } from './device-preferences';

export const poemKey = 'lp.last-poem';

export function readPoemId(): number {
  try {
    return Number(readDevice('poem', poemKey));
  } catch {
    return NaN;
  }
}

export function rememberPoem(id: number) {
  savePreference('poem', poemKey, String(id));
}
