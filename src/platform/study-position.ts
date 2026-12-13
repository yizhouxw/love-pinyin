import { readDevice, savePreference } from './device-preferences';

type Activity = 'listen' | 'write' | 'practice';
export type Position = {
  last?: 'lesson' | 'word-practice' | 'texts' | 'daily-reading' | 'poetry';
  lesson?: string;
  activity?: Activity;
  day?: string;
  section?: string;
  item?: string;
  source?: string;
  book?: string;
  word?: number;
  dictation?: number;
  writing?: boolean;
  extension?: boolean;
};
const key = 'love-pinyin.study-position.v1';
export function readPosition(): Position {
  try {
    const raw = JSON.parse(readDevice('resume', key) ?? '{}');
    if (!raw || !['lesson', 'word-practice', 'texts', 'daily-reading', 'poetry'].includes(raw.last))
      return {};
    for (const name of ['writing', 'extension'])
      if (raw[name] !== undefined && typeof raw[name] !== 'boolean') return {};
    if (raw.activity !== undefined && !['listen', 'write', 'practice'].includes(raw.activity))
      return {};
    for (const name of ['lesson', 'day', 'section', 'item', 'source', 'book'])
      if (raw[name] !== undefined && typeof raw[name] !== 'string') return {};
    for (const name of ['word', 'dictation'])
      if (raw[name] !== undefined && (!Number.isSafeInteger(raw[name]) || raw[name] < 0)) return {};
    return raw as Position;
  } catch {
    return {};
  }
}
export function rememberPosition(change: Position) {
  const value = JSON.stringify({ ...readPosition(), ...change });
  savePreference('resume', key, value);
}
