import { expect, it } from 'vitest';
import { gameReview } from '../../src/domain/game-review';
import type { Session, Exercise } from '../../src/domain/learning-api';

const missed = { correct: false, correctOptionId: '2' };
const exercise: Exercise = {
  id: 'sound-1',
  type: 'listen-choice',
  prompt: '',
  audioRef: 'audio-1',
  options: [
    { id: '1', label: 'ā' },
    { id: '2', label: 'á' },
    { id: '3', label: 'ǎ' },
  ],
};

function session(...results: unknown[]): Session {
  return {
    gameId: 'sound',
    id: 'first',
    tasks: results.map((_, i) => ({ instanceId: String(i), exercise })),
    results: Object.fromEntries(results.map((result, i) => [String(i), result])),
  };
}

it('chooses a single earlier confirmed miss and moves each option without mutating the frozen session', () => {
  const game = session(
    { correct: true, firstTryCorrect: false },
    { ...missed, skipped: true },
    { ...missed, clockPending: true },
    { ...missed, correctOptionId: 'other' },
    missed,
    missed,
  );
  const before = structuredClone(game);
  const review = gameReview(game)!;
  expect(review.instanceId).toBe('4');
  expect(review.answer.label).toBe('á');
  expect(review.options.map((o) => o.id)).toEqual(['2', '3', '1']);
  expect(game).toEqual(before);
});

it('does not invent a practice question for a lesson, a missing receipt, a soundless or visual exercise', () => {
  const game = session(missed);
  expect(gameReview({ ...game, gameId: null })).toBeNull();
  expect(gameReview(session(null, {}, { correct: false }))).toBeNull();
  game.tasks[0]!.exercise = { ...exercise, audioRef: undefined };
  expect(gameReview(game)).toBeNull();
  game.tasks[0]!.exercise = {
    ...exercise,
    options: exercise.options.map((o) => ({ ...o, pictureId: o.id })),
  };
  expect(gameReview(game)).toBeNull();
});
