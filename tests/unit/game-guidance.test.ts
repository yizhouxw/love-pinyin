import { expect, it } from 'vitest';
import curriculum from '../../content/curriculum.json';
import games from '../../content/games.json';
import voice from '../../resources/audio/manifest.json';
import bank from '../../resources/audio/ios-standard/manifest.json';
import { gameGuidance } from '../../src/domain/game-guidance';
import { plainSyllable } from '../../src/domain/pinyin-spelling';
import { pinyinTone } from '../../src/domain/pinyin-presentation';
import type { Scene } from '../../src/domain/scene-game';

const modes = new Set(games.games.flatMap((game) => game.modes));
const tasks = curriculum.exercises.filter(
  (q) =>
    modes.has(q.type) &&
    q.audioRef &&
    q.options?.every((option) => !('pictureId' in option) && !('writing' in option)),
);
const ui = new Set(voice.assets.map((asset) => asset.id));
const standards = new Map(
  curriculum.audioRequirements.map((asset) => [asset.id, asset.transcript]),
);

it('guides each eligible exercise with a sound clue, its actual target, and an action in the current scene', () => {
  expect(tasks.length).toBeGreaterThan(200);
  for (const q of tasks) {
    const actions = new Set();
    for (const game of games.games) {
      const guide = gameGuidance(game.scene as Scene, q);
      expect(guide.text).not.toMatch(/卡片|图|点勾|确认/u);
      expect(guide.clue.at(-1)).toEqual({ kind: 'standard', id: q.audioRef });
      expect(guide.hint).toEqual([...guide.clue, ...guide.action]);
      expect(guide.compare).toHaveLength(0);
      for (const clip of guide.hint.filter((clip) => clip.kind === 'private'))
        expect(ui.has(clip.id)).toBe(true);
      actions.add(guide.action[0]?.id);
      if (q.type === 'tone-choice')
        expect(guide.clue[0]?.id).toBe(`ui-game_tone_${pinyinTone(standards.get(q.audioRef!)!)}`);
    }
    expect(actions.size).toBe(games.games.length);
  }
});

it('compares every distractor using the same sound and tone regardless of shuffled order', () => {
  for (const q of tasks) {
    const question = { ...q, options: [...q.options!].reverse() };
    for (const option of question.options) {
      const { compare } = gameGuidance('boat', question, option.id);
      if (option.id === q.answer?.optionId) {
        expect(compare).toHaveLength(0);
        continue;
      }
      expect(compare[0]?.kind).toBe('private');
      expect(ui.has(compare[0]!.id)).toBe(true);
      expect(ui.has(compare[2]!.id)).toBe(true);
      expect(compare[3]).toEqual({ kind: 'standard', id: q.audioRef });
      const selected = compare[1]!;
      if (selected.kind === 'standard') {
        expect(bank.clips).toHaveProperty(selected.id);
        expect(standards.get(selected.id)).toBe(option.label);
      } else {
        const key = plainSyllable(option.label).replaceAll('ü', 'v') + pinyinTone(option.label);
        expect(selected).toEqual({ kind: 'daily', id: `spelling-${key}` });
        expect(bank.spelling).toHaveProperty(key);
      }
    }
  }
});
