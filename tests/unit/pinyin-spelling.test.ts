import { audioPlayer } from '../../src/platform/audio/browser-audio-player';
import { playSpelling } from '../../src/platform/audio/spelling-playback';
import { expect, it, vi } from 'vitest';
import { isWholeSyllable, pinyinSyllables, spellingPlan } from '../../src/domain/pinyin-spelling';

it('spells regular syllables and plays whole-recognition syllables intact with their tone', () => {
  const plan = spellingPlan(pinyinSyllables('bái shí YǓ guā jù'), [
    'bai2',
    'shi2',
    'yu3',
    'gua1',
    'ju4',
    'final-ai2',
    'final-a1',
    'final-v4',
  ]);
  expect(plan.map(({ id, position }) => [id, position])).toEqual([
    ['audio-initial-b', 0],
    ['spelling-final-ai2', 0],
    ['spelling-bai2', 0],
    ['spelling-shi2', 1],
    ['spelling-yu3', 2],
    ['audio-initial-g', 3],
    ['audio-final-u', 3],
    ['spelling-final-a1', 3],
    ['spelling-gua1', 3],
    ['audio-initial-j', 4],
    ['spelling-final-v4', 4],
    ['spelling-ju4', 4],
  ]);
  expect(isWholeSyllable('shī')).toBe(true);
  expect(isWholeSyllable('shǒu')).toBe(false);
});

it('reuses the practice sound when available and avoids a wrong-tone clip for neutral syllables', () => {
  expect(spellingPlan(['yǐ'], ['yi3'], ['daily-yi3'])).toEqual([
    { kind: 'daily-audio', id: 'daily-yi3', position: 0 },
  ]);
  expect(spellingPlan(['zi'], ['zi1', 'zi4', 'zi5']).map((x) => x.id)).toEqual(['spelling-zi1']);
  expect(spellingPlan(['se'], ['se1', 'se5']).map((x) => x.id)).toEqual(['spelling-se1']);
  expect(spellingPlan(['zhuō', 'zi'], ['zhuo1', 'zi1', 'zi5']).map((x) => x.id)).toEqual([
    'spelling-zhuo1',
    'spelling-zi5',
  ]);
  expect(spellingPlan(['zhuō', 'zi'], ['zhuo1', 'zi1']).map((x) => x.id)).toEqual([
    'spelling-zhuo1',
  ]);
  expect(spellingPlan(['ba'], ['ba1', 'ba5'], ['daily-ba']).map((x) => x.id)).toEqual([
    'spelling-ba1',
  ]);
  expect(
    spellingPlan(['bà', 'ba'], ['final-a1', 'final-a4'], ['daily-ba4', 'daily-ba']).slice(-1),
  ).toEqual([{ kind: 'daily-audio', id: 'daily-ba', position: 1 }]);
  expect(spellingPlan(['ba'], ['final-a1'], ['daily-ba1']).map(({ id }) => id)).toEqual([
    'audio-initial-b',
    'spelling-final-a1',
    'daily-ba1',
  ]);
});

it('carries the target tone on the final of a three-part syllable and on a nasal final', () => {
  expect(
    spellingPlan(
      ['guǎ', 'hóng', 'wǎn'],
      ['gua3', 'hong2', 'wan3', 'final-a3', 'final-ong2', 'final-an3'],
    ).map(({ id }) => id),
  ).toEqual([
    'audio-initial-g',
    'audio-final-u',
    'spelling-final-a3',
    'spelling-gua3',
    'audio-initial-h',
    'spelling-final-ong2',
    'spelling-hong2',
    'audio-final-u',
    'spelling-final-an3',
    'spelling-wan3',
  ]);
});

it('falls back to the complete syllable when a pack lacks the matching final', () => {
  expect(spellingPlan(['bà'], ['ba4', 'final-a1'])).toEqual([
    { kind: 'daily-audio', id: 'spelling-ba4', position: 0 },
  ]);
});

it('marks only the blended sound in two- and three-part spelling before word playback', async () => {
  const plan = spellingPlan(['nü', 'shí', 'guā'], ['nv1', 'final-v1', 'shi2', 'gua1', 'final-a1']);
  const play = vi.spyOn(audioPlayer, 'playReadingSequence').mockResolvedValue(undefined);
  try {
    await playSpelling(plan, 'word', new AbortController().signal);
    const [clips, , , rhythm] = play.mock.calls[0]!;
    expect(clips.filter((_, i) => rhythm?.blended?.[i]).map(({ id }) => id)).toEqual([
      'spelling-nv1',
      'spelling-gua1',
    ]);
  } finally {
    play.mockRestore();
  }
});
