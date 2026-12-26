import data from '../../content/sky-words.json';
import { plainSyllable } from '../domain/pinyin-spelling';
import type { Task, Run, Score } from './course';

type Entry = {
  hanzi: string;
  pinyin: string;
  index?: number;
  rule?: string;
  alternatives?: string[];
};
export type Phrase = {
  hanzi: string;
  focus: string;
  mode: 'chain' | 'gap' | 'letter';
  tip?: string;
};
export const lessons = data.lessons;
const words: Record<string, Entry> = data.words;
const tips: Record<string, string> = data.tips;
const extra: Record<string, string> = data.spelling;
const byText = new Map(Object.entries(words).map(([id, entry]) => [entry.pinyin, id]));
export const wordHanzi = (text: string) => words[byText.get(text) ?? '']?.hanzi;
export function extendedClip(text: string) {
  const id = byText.get(text);
  if (id) return 'voice/ui-sky-word-' + id;
  if (Object.hasOwn(extra, text)) return 'daily-audio/spelling-' + extra[text];
  throw new Error('Missing teaching clip ' + text);
}

export function shuffled<T>(values: T[], seed: number) {
  const a = [...values];
  let n = (seed + 7) | 0;
  for (let i = a.length - 1; i > 0; i--) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    const j = (n >>> 0) % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

type Position = { id: string; index: number; island: number };
const positions = new Map<string, Position>();
const pools = lessons.map(({ groups }, island) => {
  const bins = new Set<string>();
  for (const id of groups.flat(2)) {
    const entry = words[id]!;
    entry.pinyin.split(' ').forEach((part, index) => {
      bins.add(part);
      if (entry.index !== undefined && index !== entry.index) return;
      const mode = entry.rule === '字母' ? 'letter' : 'phrase';
      positions.set([mode, entry.pinyin, index].join('/'), { id, index, island });
    });
  }
  return [...bins];
});
export function validPosition(key: string, before = lessons.length) {
  const position = positions.get(key);
  return position !== undefined && position.island < before;
}
export function revisit(history: Record<string, Score>, level: number) {
  const island = Math.floor(level / 3);
  return Object.keys(history)
    .filter((key) => validPosition(key, island) && history[key]!.streak === 0)
    .sort((x, y) => history[x]!.last - history[y]!.last)[0];
}

// For word building, prefer another sound from this word and a similar sound
// from the same lesson. Gap exercises instead have curated listening contrasts.
function distractors(parts: string[], target: string, island: number, seed: number) {
  const local = shuffled(pools[island]!, seed);
  const base = plainSyllable(target);
  const close = local.filter((s) => plainSyllable(s) === base || s[0] === target[0]);
  const other = shuffled(
    parts.filter((p) => p !== target),
    seed,
  );
  return [...new Set([...close, ...other, ...local])].filter((s) => s !== target).slice(0, 2);
}

export function phraseTasks(run: Run) {
  const island = Math.floor(run.level / 3);
  const result: Task[] = [];
  function add(id: string, missed?: Position) {
    const entry = words[id]!;
    const parts = entry.pinyin.split(' ');
    const letter = entry.rule === '字母';
    const slot = missed?.index ?? entry.index;
    parts.forEach((part, index) => {
      if (slot !== undefined && index !== slot) return;
      const target = letter ? part[0]! : part;
      const seed = run.seed + result.length * 131;
      const options =
        entry.alternatives ?? distractors(parts, target, missed?.island ?? island, seed);
      const focus =
        entry.rule ??
        (missed
          ? '旧词复习'
          : parts.length > 3
            ? '短句接力'
            : slot === undefined
              ? '拼读词语'
              : '听词补音');
      result.push({
        kind: 'phrase',
        word: entry.pinyin,
        target,
        parts,
        index,
        dots: false,
        key: [letter ? 'letter' : 'phrase', entry.pinyin, index].join('/'),
        choices: shuffled([target, ...options], seed + 23),
        phrase: {
          hanzi: entry.hanzi,
          focus,
          mode: letter ? 'letter' : slot === undefined ? 'chain' : 'gap',
          tip: tips[focus],
        },
      });
    });
  }
  for (const group of lessons[island]!.groups[run.level % 3]!) {
    add(group[(run.round ?? 0) % group.length]!);
  }
  if (run.retry) {
    const missed = positions.get(run.retry)!;
    add(missed.id, missed);
  }
  return result;
}
