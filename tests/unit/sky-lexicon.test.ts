import { expect, it } from 'vitest';
import curriculum from '../../content/curriculum.json';
import reading from '../../content/daily-reading.json';
import hanzi from '../../content/daily-reading-hanzi.json';
import { isles, toneVowels } from '../../content/sky-isles.json';
import { lessons, words, tips } from '../../content/sky-words.json';

const entries = new Map(Object.entries(words));
const characters = new Map(Object.entries(hanzi));
const sources = new Map(
  reading.days.flatMap((day) =>
    day.sections.flatMap((section) =>
      section.items.map((item) => [item.id, item.syllables] as const),
    ),
  ),
);
const letters = curriculum.knowledgeItems
  .filter((item) => item.category === 'orthographic-letter')
  .map((item) => item.symbol);

function base(sound: string) {
  return sound
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0304\u030c]/gu, '')
    .normalize();
}

function tones(sound: string) {
  return [...sound]
    .map((char) => toneVowels.findIndex((row) => row.includes(char)) + 1)
    .filter(Boolean);
}

it('SKY-07 每岛练全四声，前两岛逐个单韵母练全四声', () => {
  expect(lessons).toHaveLength(curriculum.lessons.length);
  expect(lessons).toHaveLength(isles.length);
  lessons.forEach((lesson, i) => {
    expect(lesson.tones).toBe(lesson.tones.normalize());
    for (const cargo of lesson.cargo) expect(cargo).toBe(cargo.normalize());
    const targets = lesson.tones.split(' ');
    expect(
      targets.map((sound) => tones(sound)),
      lesson.focus,
    ).toEqual([[1], [2], [3], [4]]);
    if (i < 2) {
      const vowels = isles[i]?.friends.split(' ') ?? [];
      const practice = [...targets, ...lesson.cargo];
      expect(new Set(practice.map(base))).toEqual(new Set(vowels));
      for (const vowel of vowels) {
        expect(
          practice
            .filter((s) => base(s) === vowel)
            .flatMap(tones)
            .sort(),
          vowel,
        ).toEqual([1, 2, 3, 4]);
      }
    }
  });
});

it('SKY-07 三段各槽可选词条均可追溯，词长从双音节递进至短句', () => {
  const reachable = new Set<string>();
  const lengths = lessons.map(({ groups, focus }, i) => {
    expect(groups).toHaveLength(3);
    for (const group of groups) {
      if (i < 2) expect(group).toHaveLength(0);
      else expect(group.length, focus).toBeGreaterThan(0);
      for (const slot of group) {
        expect(slot.length, focus).toBeGreaterThan(0);
        expect(new Set(slot).size).toBe(slot.length);
      }
    }
    const ids = groups.flat(2);
    if (i >= 2)
      expect(
        ids.some((id) => id.startsWith(reading.days[i]?.id + '-')),
        focus,
      ).toBe(true);
    return ids.map((id) => {
      const word = entries.get(id);
      if (!word) throw new Error(id);
      reachable.add(id);
      return word.pinyin.split(' ').length;
    });
  });
  expect(reachable).toEqual(new Set(entries.keys()));
  expect(new Set(lengths[2])).toEqual(new Set([2]));
  expect(lengths.slice(3, -1).flat()).toContain(3);
  expect(Math.max(...(lengths.at(-1) ?? []))).toBeGreaterThanOrEqual(5);
});

it('SKY-09 天天练词句逐字逐音节同源，补充词另列', () => {
  for (const [id, word] of entries) {
    if (id.startsWith('plus-')) {
      expect(id).toMatch(/^plus-\d+-\d+$/);
      expect(sources.has(id)).toBe(false);
    } else {
      expect(word.hanzi, id).toBe(characters.get(id)?.replace(/。$/u, ''));
      expect(word.pinyin.split(' '), id).toEqual(sources.get(id));
    }
  }
});

it('SKY-08 缺音与字母选项有效，逐音节题不带替换项', () => {
  const targets = new Set<string>();
  const spelling = new Set<string>();
  const rules = new Set<string>();
  for (const [id, word] of entries) {
    const sounds = word.pinyin.split(' ');
    const options = 'alternatives' in word ? word.alternatives : [];
    for (const sound of [...sounds, ...options]) {
      expect(sound, id).toBe(sound.normalize());
      if (letters.includes(sound) && options.includes(sound)) continue;
      expect(base(sound), id).toMatch(/^[a-uw-zü]*[aeiouü][a-uw-zü]*$/u);
      expect(tones(sound).length, id).toBeLessThanOrEqual(1);
    }
    const erhua = sounds.filter((s) => base(s) !== 'er' && s.endsWith('r'));
    expect([...word.hanzi], id).toHaveLength(sounds.length + erhua.length);
    if (erhua.length) expect(word.hanzi, id).toMatch(/儿$/u);
    if (!('index' in word)) {
      expect(options, id).toHaveLength(0);
      sounds.forEach((s) => targets.add(base(s)));
      continue;
    }
    expect(Number.isInteger(word.index), id).toBe(true);
    const answer = sounds[word.index];
    if (!answer) throw new Error(id);
    const rule = 'rule' in word ? word.rule : undefined;
    if (rule) rules.add(rule);
    if (rule === '字母') {
      const initial = answer.charAt(0);
      spelling.add(initial);
      expect([initial, ...options].sort(), id).toEqual([...letters].sort());
      continue;
    }
    targets.add(base(answer));
    expect(options, id).toHaveLength(2);
    expect(new Set([answer, ...options]).size, id).toBe(3);
    for (const option of options) expect(letters, id).not.toContain(option);
    if (rule === '轻声') {
      expect(tones(answer), id).toEqual([]);
      for (const option of options) {
        expect(base(option), id).toBe(base(answer));
        expect(tones(option), id).toHaveLength(1);
      }
    }
    if (rule === '独立音节') expect(base(answer), id).toBe('er');
    if (rule === '儿化') {
      expect(erhua, id).toContain(answer);
      expect(options, id).toContain(answer.slice(0, -1));
      expect(options.map(base), id).toContain('er');
    }
  }
  expect(rules).toEqual(new Set([...Object.keys(tips), '字母']));
  expect(spelling).toEqual(new Set(['y', 'w']));
  const whole = curriculum.knowledgeItems.filter((item) => item.category === 'whole-syllable');
  expect(whole).toHaveLength(16);
  for (const item of whole) expect(targets).toContain(item.symbol);
});
