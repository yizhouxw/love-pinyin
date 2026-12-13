import { useEffect, useRef, useState } from 'react';

import type { Json, Option } from '../domain/learning-api';
import { useLearningSection } from './use-learning-section';
import { learningAnswer, learningSession } from '../platform/learning-snapshot';
import { api } from '../platform/api-client';
import { isNativeApp } from '../platform/ios-app';
import {
  clearPendingAnswer,
  idempotencyKey,
  readPendingAnswer,
  savePendingAnswer,
} from '../platform/pending-answer';
import { gameCatalog } from '../domain/games';
import { readScenePreference } from '../platform/game-preferences';
import { useGameClock } from './use-game-clock';
import { narration } from './labels';
import { useLearningVoice } from './learning-voice';
import type { useClassroom } from './use-classroom';
export function useExercise(
  classroom: ReturnType<typeof useClassroom>,
  section: ReturnType<typeof useLearningSection>,
  {
    parentOpen,
    parentGateOpen,
    lessonViewId,
  }: { parentOpen: boolean; parentGateOpen: boolean; lessonViewId: string | null },
) {
  const {
    boot,
    session,
    busy,
    hint,
    setHint,
    answer,
    setAnswer,
    act,
    refresh,
    setSession,
    refreshProgressOnly,
    guidanceEnabled,
  } = classroom;
  const [pictureStatus, setPictureStatus] = useState<Record<string, boolean>>({});
  const [pictureRetry, setPictureRetry] = useState(0);
  const [correctedInstance, setCorrectedInstance] = useState<string | null>(null);
  const [blendDraft, setBlendDraft] = useState<{ instanceId: string; optionId: string } | null>(
    null,
  );
  const blendConfirm = useRef<HTMLButtonElement | null>(null);
  const blendOptions = useRef(new Map<string, HTMLButtonElement>());
  const voiceStarted = useRef(false);
  const active = session;
  const taskIndex = active
    ? active.tasks.findIndex((task: Json) => !active.results?.[task.instanceId])
    : -1;
  const task = active && taskIndex >= 0 ? active.tasks[taskIndex] : null;
  const voice = useLearningVoice(task?.instanceId ?? null);
  const { play: playVoice, playSequence, stop: stopVoice } = voice;
  const gameClock = useGameClock(
    Boolean(active?.gameId) && (boot?.profile?.roundsSinceBreak ?? 0) < 2,
    stopVoice,
  );
  const game = gameCatalog.games.find((item) => item.id === active?.gameId);
  const question = task?.exercise;
  const pictureIds = [
    ...new Set(
      [question?.pictureId, ...(question?.options.map((o) => o.pictureId) ?? [])].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  const pictureScope = `${task?.instanceId ?? ''}/${pictureRetry}`;
  // Scene games render their own targets; classroom illustrations are not mounted there.
  const picturesPending =
    !game && pictureIds.some((id) => pictureStatus[`${pictureScope}/${id}`] !== true);
  const picturesFailed = pictureIds.some((id) => pictureStatus[`${pictureScope}/${id}`] === false);
  function onPictureStatus(id: string, ready: boolean) {
    setPictureStatus((prior) => ({ ...prior, [`${pictureScope}/${id}`]: ready }));
  }
  const blendPreview =
    question?.type === 'blend-choice' && task?.instanceId === blendDraft?.instanceId
      ? question.options.find((option: Option) => option.id === blendDraft?.optionId)
      : undefined;
  useEffect(() => {
    if (blendPreview) blendConfirm.current?.focus();
  }, [blendPreview, task?.instanceId]);
  useEffect(() => {
    if (task?.instanceId && !active?.gameId) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [task?.instanceId, active?.gameId]);
  const corrected = Boolean(task && correctedInstance === task.instanceId);
  const questionVoice = question ? narration.exercises[question.id] : undefined;
  const standardHeard = !question?.audioRef || voice.completedIds.has(question.audioRef);
  const currentVoiceFailed = Boolean(question?.audioRef && voice.failedIds.has(question.audioRef));
  const answerNeedsAudio = Boolean(question && (currentVoiceFailed || !standardHeard));
  const answerUnavailableReason =
    answer && (answer.correct || corrected)
      ? '这题已经完成，点“继续”进入下一题。'
      : busy
        ? isNativeApp()
          ? '正在保存本机练习，请稍等。'
          : '正在连接家庭电脑、保存练习，请稍等。'
        : picturesPending
          ? picturesFailed
            ? '答案暂时不能选：图片未加载好，请点“重试图片”。'
            : '正在准备图片，请稍等。'
          : currentVoiceFailed
            ? '答案暂时不能选：拼音声音未播放成功，请重新点“听拼音”，也可以先跳过。'
            : !standardHeard
              ? voice.playingId === question?.audioRef
                ? '请听一听，听完就能选。'
                : '点“听拼音”，听完就能选。'
              : null;
  const autoVoiceId =
    !boot?.paired || parentOpen || parentGateOpen || lessonViewId
      ? null
      : gameClock.paused
        ? gameClock.reason.includes('LIMIT')
          ? 'ui-game_rest'
          : null
        : (boot.profile?.roundsSinceBreak ?? 0) >= 2
          ? 'ui-rest'
          : active && !question
            ? 'ui-summary'
            : question && answer
              ? answer.correct || corrected
                ? active?.gameId
                  ? null
                  : 'ui-correct'
                : (answer.explanationAudioId ?? 'ui-incorrect')
              : question && hint
                ? `hint-${question.id}`
                : question
                  ? `prompt-${question.id}`
                  : null;

  const autoStandardId =
    question && !answer && !hint && !gameClock.paused ? question.audioRef : undefined;
  useEffect(() => {
    if (active?.gameId && question && !answer && !hint) return stopVoice;
    if (autoVoiceId && voiceStarted.current && autoStandardId) {
      playSequence([
        ...(guidanceEnabled && !active?.gameId
          ? [{ id: autoVoiceId, kind: 'private' as const, optional: true }]
          : []),
        { id: autoStandardId, kind: 'standard' },
      ]);
    } else if (autoVoiceId && voiceStarted.current && guidanceEnabled) playVoice(autoVoiceId);
    else stopVoice();
    return stopVoice;
  }, [
    autoVoiceId,
    autoStandardId,
    question,
    answer,
    hint,
    task?.instanceId,
    active?.gameId,
    playSequence,
    playVoice,
    stopVoice,
    guidanceEnabled,
    lessonViewId,
    parentOpen,
    parentGateOpen,
    boot?.paired,
    gameClock.paused,
  ]);

  async function beginLesson(lessonId: string, gameId?: string, gameLevelId?: string) {
    voiceStarted.current = true;
    if (guidanceEnabled && !gameId) playVoice('ui-start');
    else stopVoice();
    const started = await learningSession('/sessions', {
      method: 'POST',
      body: JSON.stringify({
        lessonId,
        ...(gameId
          ? {
              gameId,
              gameLevelId,
              gameDifficulty: readScenePreference(gameId).difficulty,
              gameSpeed: readScenePreference(gameId).speed,
              gameTaskCount: readScenePreference(gameId).taskCount,
            }
          : {}),
      }),
    });
    setSession(started);
    setBlendDraft(null);
    setAnswer(null);
    setHint(null);
  }

  async function beginReview(knowledgeId: string) {
    voiceStarted.current = true;
    if (guidanceEnabled) playVoice('ui-start');
    const started = await learningSession(`/reviews/${encodeURIComponent(knowledgeId)}/sessions`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setSession(started);
    setBlendDraft(null);
    setAnswer(null);
    setHint(null);
  }

  async function submitOption(optionId: string) {
    if (
      !task ||
      busy ||
      answerNeedsAudio ||
      gameClock.paused ||
      picturesPending ||
      (answer && (answer.correct || corrected))
    )
      return;
    await act(async () => {
      if (answer) {
        if (optionId === answer.correctOptionId) setCorrectedInstance(task.instanceId);
        else playVoice(answer.explanationAudioId ?? 'ui-incorrect');
        setBlendDraft(null);
        return;
      }
      let pending = readPendingAnswer(task.instanceId);
      if (pending && pending.answerOptionId !== optionId)
        throw new Error('上一题提交结果待确认，请再点一次原来的答案以安全重试。');
      if (!pending) {
        pending = { requestId: idempotencyKey(), answerOptionId: optionId };
        savePendingAnswer(task.instanceId, pending);
      }
      const result = await learningAnswer(`/instances/${task.instanceId}/answer`, {
        method: 'POST',
        body: JSON.stringify(pending),
      });
      clearPendingAnswer(task.instanceId);
      setBlendDraft(null);
      setAnswer({ ...result, selectedOptionId: pending.answerOptionId });
      if (!active?.gameId) await refreshProgressOnly();
    });
  }

  async function exitGame() {
    if (!active) return;
    stopVoice();
    gameClock.pause('');
    await api(`/sessions/${active.id}/finish`, { method: 'POST' });
    await api('/games/pause', { method: 'POST' });
    setSession(null);
    setBlendDraft(null);
    setAnswer(null);
    setHint(null);
    section.open('games');
    await refresh();
  }

  return {
    active,
    taskIndex,
    task,
    voice,
    gameClock,
    game,
    question,
    enableVoice: () => {
      voiceStarted.current = true;
    },
    playVoice,
    stopVoice,
    pictureScope,
    pictureRetry,
    pictureIds,
    picturesPending,
    setPictureRetry,
    onPictureStatus,
    blendPreview,
    blendConfirm,
    blendOptions,
    setBlendDraft,
    corrected,
    questionVoice,
    answerNeedsAudio,
    answerUnavailableReason,
    beginLesson,
    beginReview,
    submitOption,
    exitGame,
  };
}
