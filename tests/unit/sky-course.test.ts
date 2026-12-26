import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import curriculum from '../../content/curriculum.json';
import words from '../../content/sky-words.json';
import narration from '../../resources/audio/manifest.json';
import bank from '../../resources/audio/ios-standard/manifest.json';
import { pinyinTone } from '../../src/domain/pinyin-presentation';
import { plainSyllable } from '../../src/domain/pinyin-spelling';
import {
  advance,
  blank,
  decodeSave,
  isles,
  itinerary,
  lastLevel,
  marks,
  record,
  sound,
  startFlight,
  type Logbook,
} from '../../src/sky/course';

const resume = (book: Logbook) => decodeSave(JSON.stringify(book));
function current(book: Logbook) {
  const run = book.run!;
  return itinerary(run)[run.step]!;
}
function correct(book: Logbook) {
  const task = current(book);
  return advance(task.kind === 'learn' ? book : record(book, task, task.target));
}
function finish(book: Logbook) {
  const length = itinerary(book.run!).length;
  for (let i = book.run!.step; i < length; i++) book = correct(book);
  expect(book.run).toBeUndefined();
  return book;
}
function firstRecall() {
  let book = startFlight(blank(), 0);
  for (const friend of isles[0]!.friends) {
    const task = current(book);
    expect(task.kind).toBe('learn');
    expect(task.target).toBe(friend);
    expect(record(book, task, task.target)).toEqual(book);
    book = advance(book);
  }
  expect(book.history).toEqual({});
  expect(current(book).kind).toBe('hear');
  return book;
}

it('teaches the curriculum in order, then tests recall, tone and each part of the delivery', () => {
  expect(isles).toHaveLength(14);
  expect(lastLevel).toBe(41);
  let book = blank();
  const known = new Set<string>();
  for (const [index, island] of isles.entries()) {
    const lesson = curriculum.lessons[index]!;
    const symbols = curriculum.knowledgeItems
      .filter(
        (k) =>
          lesson.knowledgeIds.includes(k.id) &&
          ['final', 'initial', 'whole-syllable'].includes(k.category),
      )
      .map((k) => k.symbol);
    expect(island.title).toBe(lesson.title);
    expect(island.friends).toEqual(symbols);
    for (let stage = 0; stage < 3; stage++) {
      const level = index * 3 + stage;
      book = startFlight(book, level);
      const all = itinerary(book.run!);
      const tasks = all.filter((t) => t.kind !== 'phrase');
      const wordList = all.filter((t) => t.kind === 'phrase');
      expect(wordList.length > 0).toBe(index >= 2);
      expect(new Set(wordList.map((t) => t.word)).size).toBe(island.groups[stage]!.length);
      if (index > 0) {
        const review = tasks.pop()!;
        expect(review.kind).toBe('hear');
        expect(known.has(review.word)).toBe(true);
      }
      expect(tasks.length).toBeGreaterThan(1);
      if (stage === 0) {
        expect(tasks.slice(0, symbols.length).map((t) => [t.kind, t.word])).toEqual(
          symbols.map((s) => ['learn', s]),
        );
        const recalls = tasks.slice(symbols.length);
        expect(recalls.every((t) => t.kind === 'hear')).toBe(true);
        expect(recalls.map((t) => t.word).sort()).toEqual([...symbols].sort());
      } else if (stage === 1) {
        expect(tasks.map((t) => t.word).sort()).toEqual([...island.tones].sort());
        for (const task of tasks) {
          expect(task.kind).toBe('tone');
          expect(task.choices).toEqual(marks);
          expect(marks.indexOf(task.target) + 1).toBe(pinyinTone(task.word));
        }
      } else {
        expect(tasks.map((t) => [t.kind, t.word, t.target, t.index])).toEqual(
          island.cargo.flatMap((entry) => {
            const [word, ...parts] = entry.split(' ');
            return parts.length
              ? parts.map((p, i) => ['join', word, p, i])
              : [['whole', word, word, 0]];
          }),
        );
        for (const t of tasks.filter((t) => t.kind === 'join')) {
          expect(t.parts.join('').replace(/^([jqx])ü/u, '$1u')).toBe(plainSyllable(t.word));
          expect(t.dots).toBe(/^[jqx]ü/u.test(t.parts.join('')));
        }
      }
      book = resume(finish(book));
      expect(book.medals).toEqual(Array(level + 1).fill(3));
    }
    symbols.forEach((s) => known.add(s));
  }
  expect(Buffer.byteLength(JSON.stringify(book))).toBeLessThan(256 * 1024);
});

it('offers distinct alternatives and resolves each spoken target and distractor to bundled standard audio', () => {
  const clips = new Map(Object.entries(bank.clips));
  const labels = new Set<string>();
  let book = blank();
  for (let level = 0; level <= lastLevel; level++) {
    book = startFlight(book, level);
    for (const t of itinerary(book.run!)) {
      expect(t.choices, t.key).toContain(t.target);
      expect(new Set(t.choices).size, t.key).toBe(t.choices.length);
      expect(t.choices.length, t.key).toBeGreaterThan(1);
      labels.add(t.word);
      if (t.kind !== 'tone' && t.kind !== 'phrase') t.choices.forEach((s) => labels.add(s));
    }
    book = finish(book);
  }
  for (const label of labels) {
    expect(label).toBe(label.normalize('NFC'));
    const path = sound(label);
    if (path.startsWith('voice/')) {
      expect(narration.assets.some((a) => a.id === path.slice(6))).toBe(true);
      continue;
    }
    if (path.startsWith('daily-audio/spelling-')) {
      const clip = new Map(Object.entries(bank.spelling)).get(
        path.slice('daily-audio/spelling-'.length),
      )!;
      const bytes = readFileSync('resources/audio/ios-standard/' + clip.file);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(clip.sha256);
      continue;
    }
    expect(path).toMatch(/^audio\/original-audio-/u);
    const id = path.slice('audio/original-'.length);
    expect(curriculum.audioRequirements.find((a) => a.id === id)?.transcript).toBe(label);
    const clip = clips.get(id)!;
    expect(clip, id).toBeDefined();
    const bytes = readFileSync('resources/audio/ios-standard/' + clip.file);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(clip.sha256);
  }
  expect(() => sound('不存在')).toThrow();
});

it.each(['hint', 'mistake', 'solo'])(
  'preserves the %s first attempt through a cold start and correction',
  (mode) => {
    const initial = firstRecall();
    const task = current(initial);
    const choice =
      mode === 'solo'
        ? task.target
        : mode === 'hint'
          ? null
          : task.choices.find((s) => s !== task.target)!;
    const solo = Number(mode === 'solo');
    const saved = resume(record(initial, task, choice));
    expect(initial.history).toEqual({});
    expect(saved.history[task.key]).toEqual({
      tries: 1,
      solo,
      streak: solo,
      last: 1,
      confusion: solo ? '' : (choice ?? '提示'),
    });
    expect(saved.run).toMatchObject({ assisted: !solo, attempted: true, independent: solo });
    expect(startFlight(saved, 0)).toEqual(saved);
    expect(current(saved)).toEqual(task);
    if (!solo) expect(() => advance(saved)).toThrow();
    const corrected = resume(record(saved, task, task.target));
    expect(corrected.history).toEqual(saved.history);
    expect(corrected.run!.independent).toBe(solo);
    const next = advance(corrected);
    expect(next.run).toMatchObject({ attempted: false, assisted: false, independent: solo });
    const completed = finish(next);
    expect(completed.medals).toEqual([solo ? 3 : 2]);
    const perfect = finish(startFlight(completed, 0));
    expect(perfect.medals).toEqual([3]);
    expect(perfect.history[task.key]).toMatchObject({ tries: 2, solo: solo + 1, streak: solo + 1 });
  },
);

it('revisits a missed sound on the next island and keeps the best medal on replay', () => {
  const book = firstRecall();
  const task = current(book);
  const wrong = task.choices.find((s) => s !== task.target)!;
  let completed = finish(resume(record(book, task, wrong)));
  for (const level of [1, 2]) completed = finish(startFlight(completed, level));
  const next = startFlight(completed, 3);
  expect(next.run!.review).toBe(task.word);
  expect(itinerary(resume(next).run!).at(-1)?.key).toBe(task.key);
  const reviewed = finish(next);
  expect(reviewed.history[task.key]).toMatchObject({ tries: 2, solo: 1, streak: 1 });
  const replay = startFlight(reviewed, 3);
  const tasks = itinerary(replay.run!);
  let retry = replay;
  for (const t of tasks) {
    if (t.kind !== 'learn') retry = record(retry, t, null);
    retry = correct(retry);
  }
  expect(retry.medals).toEqual(reviewed.medals);
});

it('rejects skipped, stale and out-of-pool answers without changing the flight', () => {
  const book = firstRecall();
  const task = current(book);
  const other = current(correct(book));
  const snapshot = resume(book);
  expect(() => advance(book)).toThrow();
  expect(() => record(book, other, other.target)).toThrow();
  expect(() => record(book, task, 'xxx')).toThrow();
  expect(book).toEqual(snapshot);
});

it('rejects locked levels, malformed saves and impossible progress', () => {
  expect(decodeSave('')).toEqual(blank());
  for (const level of [-1, 0.5, 1, NaN, Infinity, lastLevel + 1])
    expect(() => startFlight(blank(), level)).toThrow();
  for (const raw of ['{', 'null', '[]', '{}']) expect(() => decodeSave(raw)).toThrow();
  const book = startFlight(blank(), 0);
  const run = book.run!;
  for (const patch of [
    { version: 2 },
    { flights: -1 },
    { medals: [0] },
    { medals: [4] },
    { medals: Array(lastLevel + 2).fill(1) },
    { history: [] },
    { history: { 'hear/a': { tries: 1, solo: 2, streak: 0, last: 1, confusion: '' } } },
    { history: { 'hear/xxx': { tries: 1, solo: 0, streak: 0, last: 1, confusion: '提示' } } },
    ...[
      { step: -1 },
      { step: itinerary(run).length },
      { review: 'a' },
      { seed: -1 },
      { level: 1 },
      { assisted: true },
      { independent: 1 },
    ].map((change) => ({ run: { ...run, ...change } })),
  ])
    expect(
      () => decodeSave(JSON.stringify({ ...book, ...patch })),
      JSON.stringify(patch),
    ).toThrow();
});

it('keeps attempts and positions on unfinished routes across map detours and reboots', () => {
  const completed = finish(firstRecall());
  const tones = startFlight(completed, 1);
  const assisted = record(tones, current(tones), null);
  const back = advance(startFlight(assisted, 0));
  const restored = startFlight(resume(back), 1);
  expect(restored.run).toEqual(assisted.run);
  expect(restored.flights).toBe(back.flights);
  expect(restored.parked).toEqual([back.run]);
  const completedTones = finish(restored);
  const again = startFlight(resume(completedTones), 0);
  expect(again.run).toEqual(back.run);
  expect(again.parked).toEqual([]);
  for (const parked of [[again.run], [null], [{ ...tones.run, step: 200 }], {}]) {
    expect(() => decodeSave(JSON.stringify({ ...again, parked }))).toThrow();
  }
});

it('cycles every word slot only on completion, with playable full-word audio and checkpointed choices', () => {
  let book = blank();
  const heard = new Set<string>();
  const bankById = new Map(narration.assets.map((a) => [a.id, a]));
  const rounds = Math.max(...words.lessons.flatMap((l) => l.groups.flat().map((g) => g.length)));
  for (let round = 0; round < rounds; round++) {
    for (let level = 0; level <= lastLevel; level++) {
      book = startFlight(book, level);
      expect(book.run?.round).toBe(round);
      const tasks = itinerary(book.run!);
      expect(itinerary(resume(book).run!)).toEqual(tasks);
      for (const t of tasks.filter((t) => t.phrase)) {
        const id = sound(t.word).slice('voice/'.length);
        const clip = bankById.get(id)!;
        expect(clip.textSha256).toBe(createHash('sha256').update(t.phrase!.hanzi).digest('hex'));
        expect(new Set(t.choices).size).toBe(t.choices.length);
        expect(t.choices.length).toBeGreaterThanOrEqual(2);
        expect(t.choices).toContain(t.target);
        if (t.phrase!.tip) expect(bankById.has('ui-' + t.phrase!.tip)).toBe(true);
        heard.add(id.slice('ui-sky-word-'.length));
      }
      book = finish(book);
    }
    book = resume(book);
    expect(Buffer.byteLength(JSON.stringify(book))).toBeLessThan(256 * 1024);
  }
  expect(heard).toEqual(new Set(Object.keys(words.words)));
});
it('revisits a missed syllable in its original word without changing a parked route', () => {
  const begin = startFlight({ ...blank(), medals: Array(9).fill(2) }, 8);
  let b = begin;
  while (!current(b).phrase || current(b).index !== 1) b = correct(b);
  const missed = current(b);
  b = finish(record(b, missed, null));
  const next = startFlight(resume(b), 9);
  expect(next.run!.retry).toBe(missed.key);
  const review = itinerary(next.run!).at(-2)!;
  expect(review).toMatchObject({ key: missed.key, target: missed.target, phrase: { mode: 'gap' } });
  expect(finish(next).history[missed.key]!.streak).toBe(1);
  expect(() => resume({ ...next, run: { ...next.run!, retry: 'phrase/missing/0' } })).toThrow();
});
it('keeps pre-update questions, scores and ring counts until the old flight ends', () => {
  let old = startFlight({ ...blank(), medals: Array(9).fill(2) }, 8);
  delete old.run!.round;
  expect(itinerary(old.run!).every((t) => !t.phrase)).toBe(true);
  while (old.run!.step < itinerary(old.run!).length - 1) old = correct(old);
  old = record(old, current(old), current(old).target);
  old.run!.ring = 2;
  const loaded = resume(old);
  expect(loaded.run).toEqual(old.run);
  const next = startFlight(advance(loaded), 8);
  expect(next.run!.round).toBe(0);
  expect(itinerary(next.run!).some((t) => t.phrase)).toBe(true);
});

it('opens a parent-selected route without awarding stars for skipped work or losing an earlier flight', () => {
  const earlier = firstRecall();
  const book = resume({ ...earlier, unlocked: 36, nextLevel: 36 });
  expect(() => startFlight(book, 37)).toThrow();
  const current = startFlight(book, 36);
  expect(current.parked).toEqual([earlier.run]);
  const passed = resume(finish(current));
  expect(passed.medals.filter(Boolean)).toEqual([3]);
  expect(passed.medals[36]).toBe(3);
  expect(passed.nextLevel).toBe(37);
  expect(startFlight(passed, 37).run?.level).toBe(37);
  const returned = startFlight(resume({ ...passed, nextLevel: 0 }), 0);
  expect(returned.run).toEqual(earlier.run);
  expect(resume(finish(returned)).medals.filter(Boolean)).toEqual([3, 3]);
  for (const change of [{ unlocked: 42 }, { nextLevel: 38 }, { unlocked: 0 }, { nextLevel: 1.5 }])
    expect(() => resume({ ...passed, ...change })).toThrow();
});

it('keeps old tone attempts valid while new tone flights vary the order', () => {
  const book = startFlight({ ...blank(), medals: Array(8).fill(1) }, 7);
  delete book.run!.round;
  const old = itinerary(book.run!);
  expect(old.slice(0, 4).map((t) => t.word)).toEqual(['pā', 'mǐ', 'fǔ', 'bā']);
  const missed = record(advance(record(book, old[0]!, old[0]!.target)), old[1]!, null);
  expect(current(resume(missed)).word).toBe('mǐ');
  const orders = new Set(
    Array.from({ length: 6 }, (_, seed) =>
      itinerary({ ...book.run!, round: 0, seed })
        .slice(0, 4)
        .map((t) => t.target)
        .join(''),
    ),
  );
  expect(orders.size).toBeGreaterThan(1);
});
