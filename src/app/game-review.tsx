import { useState } from 'react';
import type { gameReview } from '../domain/game-review';
import { VoiceButton, type LearningVoice } from './learning-voice';
import './game-review.css';

type Step = 'offer' | 'listen' | 'retry' | 'correct' | 'show' | 'skipped';

/** One optional listening check. No game lease, answer request or saved score. */
export function GameReview({
  review,
  voice,
  guidanceEnabled,
  busy,
}: {
  review: NonNullable<ReturnType<typeof gameReview>>;
  voice: LearningVoice;
  guidanceEnabled: boolean;
  busy: boolean;
}) {
  const [step, setStep] = useState<Step>('offer');
  const { audioRef, answer, options } = review;
  const done = step === 'correct' || step === 'show';
  const canChoose =
    !busy && !voice.playingId && voice.completedIds.has(audioRef) && !voice.failedIds.has(audioRef);

  function listen(guide: string) {
    if (!guidanceEnabled) voice.playStandard(audioRef);
    else
      voice.playSequence([
        { id: guide, kind: 'private', optional: true },
        { id: audioRef, kind: 'standard' },
      ]);
  }
  function choose(id: string) {
    if (!canChoose || (step !== 'listen' && step !== 'retry')) return;
    if (id === answer.id) {
      setStep('correct');
      if (guidanceEnabled) voice.play('ui-game_right');
    } else if (step === 'listen') {
      setStep('retry');
      listen('ui-game_retry');
    } else {
      setStep('show');
      listen('ui-game_target');
    }
  }

  if (step === 'skipped') return null;
  if (step === 'offer')
    return (
      <div>
        <button
          className="quiet"
          disabled={busy}
          onClick={() => {
            setStep('listen');
            listen('ui-game_replay');
          }}
        >
          <span aria-hidden="true">🔊 </span>再练一题 · 不计分
        </button>
      </div>
    );
  return (
    <section className="game-review" aria-label="再练一题">
      <div role="status">
        {done ? (
          <>
            {step === 'correct' ? '答对啦！' : '要找的是'} <strong>{answer.label}</strong>
          </>
        ) : step === 'retry' ? (
          '再听一遍，再选一次。'
        ) : (
          '听一听，选拼音。'
        )}
      </div>
      {!done && (
        <div className="game-review-options">
          {options.map((option) => (
            <button
              className="quiet"
              disabled={!canChoose}
              key={option.id}
              onClick={() => choose(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      <div className="exercise-actions">
        <VoiceButton id={audioRef} voice={voice} kind="standard" label="再听拼音" />
        {!done && (
          <button
            className="quiet"
            onClick={() => {
              voice.stop();
              setStep('skipped');
            }}
          >
            跳过
          </button>
        )}
      </div>
    </section>
  );
}
