import type { ActivityProps } from './App';
import { AdultConfirmDialog } from './management-controls';
import type { Hint, Session } from '../domain/learning-api';
import { isNativeApp } from '../platform/ios-app';
import { readPendingAnswer } from '../platform/pending-answer';
import { api } from '../platform/api-client';
import { gameCatalog } from '../domain/games';
import { GameZone, GamePause } from './game-zone';
import { SceneGame } from './scene-game';
import { Notice } from './notice';

export function PlayApp({ classroom, exercise, navigation }: ActivityProps) {
  const {
    boot,
    curriculum,
    progress,
    setSession,
    error,
    busy,
    hint,
    setHint,
    answer,
    setAnswer,
    act,
    refresh,
    refreshProgressOnly,
    guidanceEnabled,
    changeGuidance,
  } = classroom;
  const {
    active,
    taskIndex,
    task,
    voice,
    gameClock,
    game,
    question,
    enableVoice,
    stopVoice,
    setBlendDraft,
    corrected,
    answerNeedsAudio,
    beginLesson,
    submitOption,
    exitGame,
  } = exercise;
  const { parentGateOpen } = navigation;
  if (active?.gameId && gameClock.paused)
    return (
      <GamePause
        reason={gameClock.reason}
        voice={voice}
        busy={busy}
        onResume={() => {
          enableVoice();
          void gameClock.resume();
        }}
        onExit={() => void act(exitGame)}
      />
    );

  if (active?.gameId && game && question && task)
    return (
      <SceneGame
        key={active.id}
        taskId={task.instanceId}
        gameId={game.id}
        settings={active.gameSettings}
        run={active.gameRun}
        question={question}
        index={taskIndex}
        total={active.tasks.length}
        voice={voice}
        guidanceEnabled={guidanceEnabled}
        busy={busy}
        locked={answerNeedsAudio}
        error={error}
        answer={answer}
        hint={hint}
        corrected={corrected}
        pendingOptionId={readPendingAnswer(task.instanceId)?.answerOptionId}
        onInteract={() => {
          enableVoice();
        }}
        onAnswer={submitOption}
        onSettings={async (preference) => {
          const controller = new AbortController();
          const timer = window.setTimeout(
            () => controller.abort(),
            gameCatalog.policy.requestTimeoutSeconds * 1000,
          );
          try {
            const saved = await api(`/sessions/${active.id}/game-settings`, {
              method: 'PATCH',
              signal: controller.signal,
              body: JSON.stringify({ difficulty: preference.difficulty, speed: preference.speed }),
            });
            setSession((current) =>
              current?.id === active.id
                ? {
                    ...current,
                    gameSettings: saved as unknown as import('../domain/scene-game').GameSettings,
                  }
                : current,
            );
          } finally {
            window.clearTimeout(timer);
          }
        }}
        onExit={() => void act(exitGame)}
        clockReady={gameClock.ready}
        onSuspendClock={gameClock.suspend}
        onResumeClock={gameClock.activate}
        onPause={isNativeApp() ? () => gameClock.pause('GAME_PAUSED') : undefined}
        onNext={() => {
          if (!answer) return;
          setSession((current) =>
            current?.id === active.id
              ? { ...current, results: { ...current.results, [task.instanceId]: answer } }
              : current,
          );
          setAnswer(null);
          setHint(null);
          if (taskIndex === active.tasks.length - 1) void act(refreshProgressOnly);
        }}
        onHint={() =>
          void act(async () => {
            const data = await api(`/instances/${task.instanceId}/hint`, { method: 'POST' });
            setHint(data as Hint);
          })
        }
        onSkip={() =>
          void act(async () => {
            stopVoice();
            await api(`/instances/${task.instanceId}/skip`, { method: 'POST' });
            setSession((await api('/sessions/current')) as Session);
            setAnswer(null);
            setHint(null);
            setBlendDraft(null);
          })
        }
      />
    );

  if (boot && curriculum && progress)
    return (
      <main className="home-page" id="page-games" tabIndex={-1} aria-label="拼音游戏乐园">
        <AdultConfirmDialog
          open={parentGateOpen}
          onCancel={() => navigation.setParentGateOpen(false)}
          onConfirm={() => {
            navigation.setParentGateOpen(false);
            navigation.setParentOpen(true);
          }}
        />
        <GameZone
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          curriculum={curriculum}
          lessonId={progress.selectedLessonId}
          voice={voice}
          busy={busy}
          onParent={
            boot.isLocalHost
              ? () => {
                  stopVoice();
                  navigation.setParentGateOpen(true);
                }
              : undefined
          }
          onStart={(gameId, gameLevelId) =>
            void act(() => beginLesson(progress.selectedLessonId, gameId, gameLevelId))
          }
        />
        <Notice error={error} onReconnect={() => void act(refresh)} />
      </main>
    );

  return <main className="loading">正在准备游戏…</main>;
}
