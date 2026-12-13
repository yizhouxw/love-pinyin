import { playQueue } from '../platform/audio/playback-queue';
import { usePlaybackInterruption } from './use-playback-interruption';
import { isNativeApp } from '../platform/ios-app';
import { useCallback, useEffect, useRef, useState } from 'react';
import { audioPlayer } from '../platform/audio/browser-audio-player';

/** Playback failure stays separate from answers and never creates learning records. */
export function useLearningVoice(scope: string | null) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [failureId, setFailureId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{ scope: string | null; ids: ReadonlySet<string> }>(
    () => ({ scope, ids: new Set() }),
  );
  // A previous exercise's playback cannot unlock a new instance of the same question.
  const completedIds = completed.scope === scope ? completed.ids : new Set<string>();
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const failedKind = useRef<'private' | 'standard' | 'daily'>('private');
  const active = useRef<AbortController | null>(null);
  const release = useCallback(() => {
    active.current?.abort();
    active.current = null;
  }, []);
  const stop = useCallback(() => {
    release();
    setPlayingId(null);
    setFailureId(null);
  }, [release]);
  const playSequence = useCallback(
    (assets: { id: string; kind: 'private' | 'standard' | 'daily'; optional?: boolean }[]) => {
      release();
      if (document.hidden) return;
      const controller = new AbortController();
      active.current = controller;
      setFailureId(null);
      void playQueue({
        items: assets,
        from: 0,
        signal: controller.signal,
        play: async ({ id, kind, optional }) => {
          setPlayingId(id);
          try {
            if (kind === 'standard') await audioPlayer.play(id, controller.signal);
            else if (kind === 'daily') await audioPlayer.playDaily(id, controller.signal);
            else await audioPlayer.playPrivate(id, controller.signal);
            if (active.current !== controller || controller.signal.aborted) return;
            setCompleted((previous) => ({
              scope,
              ids: new Set(previous.scope === scope ? previous.ids : []).add(id),
            }));
            setFailedIds((previous) => {
              const next = new Set(previous);
              next.delete(id);
              return next;
            });
          } catch (error) {
            if (
              active.current !== controller ||
              controller.signal.aborted ||
              (error instanceof Error && error.name === 'AbortError')
            ) {
              controller.abort();
              return;
            }
            failedKind.current = kind;
            setFailureId(id);
            setFailedIds((previous) => new Set(previous).add(id));
            if (!optional) controller.abort();
          }
        },
      })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) throw error;
        })
        .finally(() => {
          if (active.current === controller) {
            active.current = null;
            setPlayingId(null);
          }
        });
    },
    [release, scope],
  );
  const playAsset = useCallback(
    (id: string, kind: 'private' | 'standard' | 'daily') => playSequence([{ id, kind }]),
    [playSequence],
  );
  const play = useCallback((id: string) => playAsset(id, 'private'), [playAsset]);
  const playDaily = useCallback((id: string) => playAsset(id, 'daily'), [playAsset]);
  const playStandard = useCallback((id: string) => playAsset(id, 'standard'), [playAsset]);
  const retry = () => {
    if (failureId) playAsset(failureId, failedKind.current);
  };
  usePlaybackInterruption(stop);
  useEffect(() => release, [release, scope]);
  return {
    playingId,
    failureId,
    completedIds,
    failedIds,
    play,
    playStandard,
    playDaily,
    playSequence,
    retry,
    stop,
  };
}

export type LearningVoice = ReturnType<typeof useLearningVoice>;

export function VoiceButton({
  id,
  voice,
  label = '听一听',
  text = label,
  className = '',
  kind = 'private',
  alwaysReplay = false,
}: {
  id: string;
  voice: LearningVoice;
  label?: string;
  text?: string;
  className?: string;
  kind?: 'private' | 'standard' | 'daily';
  alwaysReplay?: boolean;
}) {
  const playing = voice.playingId === id;
  const canStop = playing && !alwaysReplay;
  const failed = voice.failedIds.has(id);
  return (
    <button
      type="button"
      className={`voice-button ${className}`}
      aria-label={canStop ? `停止${label}` : label}
      aria-pressed={isNativeApp() ? undefined : playing}
      data-ios-playing={isNativeApp() && playing ? '' : undefined}
      aria-description={failed ? '这段声音没有播放成功，点这里重试。' : undefined}
      onClick={() =>
        canStop
          ? voice.stop()
          : kind === 'standard'
            ? voice.playStandard(id)
            : kind === 'daily'
              ? voice.playDaily(id)
              : voice.play(id)
      }
    >
      <span aria-hidden="true">
        {canStop ? '■' : playing ? '♪' : voice.failedIds.has(id) ? '↻' : '🔊'}
      </span>
      <span className="voice-label">{canStop ? '停止' : text}</span>
    </button>
  );
}

export function VoiceFailure({ voice }: { voice: LearningVoice }) {
  if (!voice.failureId) return null;
  return (
    <div className="voice-failure" role="alert">
      <span>
        🔊 声音还没有响起来，请点一下重试。
        {isNativeApp()
          ? '仍然没有声音时，可以先跳过本题或请家长帮忙。'
          : '仍然没有声音时，请家长检查家庭电脑上的学习音频。'}
      </span>
      <button className="quiet" onClick={voice.retry}>
        ↻ 重试声音
      </button>
    </div>
  );
}
