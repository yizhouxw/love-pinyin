import type { Answer, Session } from './learning-api';

// The earliest missed sound has had the longest gap since correction.
// Use only frozen task data and the saved receipt, never infer missing answers.
export function gameReview(session: Session) {
  if (!session.gameId) return null;
  for (const { instanceId, exercise } of session.tasks) {
    const receipt = session.results[instanceId] as
      (Partial<Answer> & { skipped?: boolean }) | undefined;
    const { audioRef, options } = exercise;
    if (
      receipt?.correct !== false ||
      receipt.skipped ||
      receipt.clockPending ||
      !audioRef ||
      options.length < 2 ||
      options.some((option) => option.pictureId || option.writing)
    )
      continue;
    const answer = options.find(({ id }) => id === receipt.correctOptionId);
    if (!answer) continue;
    // Rotate every position to avoid rewarding memory of a lane or button.
    return { instanceId, audioRef, answer, options: [...options.slice(1), options[0]!] };
  }
  return null;
}
