import { HomeButton } from './home-button';
import { ContextHelp } from './quick-settings';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import playback from '../../content/playback.json';
import type {
  Answer,
  Bootstrap,
  Curriculum,
  Hint,
  Json,
  Option,
  Progress,
  Session,
} from '../domain/learning-api';
import { isGuest, leaveGuest, setStandardAudioPrefix } from '../platform/guest';
import {
  readGuidancePreference,
  resolveGuidance,
  saveGuidancePreference,
} from '../platform/guidance-preference';
import { useLearningSection } from './use-learning-section';
import {
  loadLearningSnapshot,
  learningAnswer,
  learningSession,
} from '../platform/learning-snapshot';
import { api } from '../platform/api-client';
import { nativeOperation, isNativeApp } from '../platform/ios-app';
import { IOSClassroomSettings } from './ios-classroom-settings';
import { isMacApp } from '../platform/mac-app';
import {
  readPlaybackPreference,
  resolvePlaybackGap,
  savePlaybackPreference,
} from '../platform/playback-preference';
import {
  clearPendingAnswer,
  idempotencyKey,
  readPendingAnswer,
  savePendingAnswer,
} from '../platform/pending-answer';
import type { PracticePacks, PracticeSource } from '../domain/practice-packs';
import { MaterialInfo, MaterialSettings } from './material-settings';
import { Poetry } from './poetry';
import { WordPractice } from './word-practice';
import { DailyReadingPage } from './daily-reading';
import { gameCatalog } from '../domain/games';
import { GameZone, GamePause } from './game-zone';
import { SceneGame } from './scene-game';
import { readScenePreference } from '../platform/game-preferences';
import { useGameClock } from './use-game-clock';
import { GameOptionContent } from './game-option-content';
import { GuestPanel } from './guest-panel';
import { GuidanceSwitch } from './guidance-switch';
import { Picture } from './illustrations';
import { narration } from './labels';
import { useLearningVoice, VoiceButton, VoiceFailure, type LearningAudio } from './learning-voice';
import { LessonDetail } from './lesson-detail';
import { LessonNavigation } from './lesson-navigation';
import { AdultConfirmDialog } from './management-controls';
import { Notice } from './notice';
import { PairingManagement } from './pairing-management';
import { PairingPage } from './pairing-page';
import { ParentPanel } from './parent-panel';
import { SessionSummary } from './session-summary';
import { ReleaseHistory } from './release-history';
import './styles.css';

export function App() {
  const [household, setHousehold] = useState<Bootstrap | null>(null);
  return (
    <>
      {isGuest() && (
        <aside className="guest-banner" aria-label="访客模式">
          <span>
            <strong>访客体验</strong> · 本次进度暂存
          </span>
          <button className="quiet" onClick={leaveGuest}>
            清除并退出访客
          </button>
        </aside>
      )}
      {!isGuest() && household?.paired && (
        <aside className="guest-banner family-banner" aria-label="家庭模式">
          <span>
            <strong>{isNativeApp() ? '离线学习' : '家庭学习'}</strong> ·{' '}
            {isNativeApp() ? '进度保存在此设备' : '进度已连接家庭电脑'}
          </span>
        </aside>
      )}
      <LearningApp onBootstrap={setHousehold} />
    </>
  );
}

export function LearningApp({ onBootstrap }: { onBootstrap: (value: Bootstrap) => void }) {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  useEffect(() => {
    if (boot && !boot.guest) onBootstrap(boot);
  }, [boot, onBootstrap]);
  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const classroomReady = Boolean(boot?.paired && curriculum && progress);
  useEffect(() => {
    if (isNativeApp() && classroomReady) {
      void nativeOperation('classroomReady').catch(() => undefined);
    }
  }, [classroomReady]);
  const [guidancePreference, setGuidancePreference] = useState(readGuidancePreference);
  const [playbackPreference, setPlaybackPreference] = useState(() =>
    readPlaybackPreference(isGuest()),
  );
  const familyGap = progress?.settings.playbackGapSeconds ?? playback.gap.defaultSeconds;
  const gapSeconds = resolvePlaybackGap(familyGap, playbackPreference);
  function changePlaybackGap(seconds: number) {
    const preference = { seconds, familyDefault: familyGap };
    setPlaybackPreference(preference);
    savePlaybackPreference(preference, isGuest());
  }
  const familyGuidance = progress?.settings.soundEnabled !== false;
  const guidanceEnabled = resolveGuidance(familyGuidance, guidancePreference);
  function changeGuidance(enabled: boolean) {
    const preference = { enabled, familyDefault: familyGuidance };
    setGuidancePreference(preference);
    saveGuidancePreference(preference);
  }
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pictureStatus, setPictureStatus] = useState<Record<string, boolean>>({});
  const [pictureRetry, setPictureRetry] = useState(0);
  const [correctedInstance, setCorrectedInstance] = useState<string | null>(null);
  const [blendDraft, setBlendDraft] = useState<{ instanceId: string; optionId: string } | null>(
    null,
  );
  const blendConfirm = useRef<HTMLButtonElement | null>(null);
  const blendOptions = useRef(new Map<string, HTMLButtonElement>());
  const section = useLearningSection();
  const gamesOpen = section.route === 'games';
  const wordsOpen = section.route === 'word-practice';
  const dailyOpen = section.route === 'daily-reading';
  const [practicePacks, setPracticePacks] = useState<PracticePacks | null>(null);
  const [practiceLoadError, setPracticeLoadError] = useState(false);
  const [practiceSource, setPracticeSource] = useState<PracticeSource>(() => {
    try {
      return localStorage.getItem('love-pinyin-ios-practice-source') === 'household'
        ? 'household'
        : 'original';
    } catch {
      return 'original';
    }
  });
  const preferredSource = isNativeApp() ? practiceSource : practicePacks?.selected;
  const activePracticeSource =
    preferredSource === 'household' && practicePacks?.household ? 'household' : 'original';
  const activePractice = practicePacks?.[activePracticeSource];
  const activeDaily = useMemo(() => {
    const daily = activePractice?.daily;
    const family = practicePacks?.household?.daily;
    if (!daily || !family || activePracticeSource === 'household') return daily;
    return {
      ...daily,
      days: daily.days.map((day) => {
        const supplement = family.days.find((source) => source.id === day.id);
        return {
          ...day,
          sections: [
            ...day.sections,
            ...(supplement?.sections.filter(
              (section) => section.kind === 'words' || section.kind === 'sentences',
            ) ?? []),
          ],
        };
      }),
    };
  }, [activePractice, activePracticeSource, practicePacks]);
  async function changePracticeSource(source: PracticeSource) {
    if (source === activePracticeSource) return;
    if (isNativeApp()) {
      localStorage.setItem('love-pinyin-ios-practice-source', source);
      setPracticeSource(source);
    } else {
      await api('/household/material-source', {
        method: 'PUT',
        body: JSON.stringify({ source }),
      });
    }
    window.location.reload();
  }
  const paired = Boolean(boot?.paired);
  useEffect(() => {
    if (!paired) return;
    let active = true;
    const load = isNativeApp()
      ? nativeOperation<PracticePacks>('practicePacks')
      : api('/practice-packs').then((value) => value as unknown as PracticePacks);
    void load
      .then((packs) => {
        if (!active) return;
        const selected = isNativeApp() ? practiceSource : packs.selected;
        const pack =
          selected === 'household' ? (packs.household ?? packs.original) : packs.original;
        setStandardAudioPrefix(pack.audioPrefix);
        setPracticePacks(packs);
        setPracticeLoadError(false);
      })
      .catch(() => {
        if (active) setPracticeLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [paired, practiceSource]);
  const [parentOpen, setParentOpen] = useState(false);
  const [parentGateOpen, setParentGateOpen] = useState(false);
  const [lessonChoice, setLessonChoice] = useState('');
  const [lessonViewId, setLessonViewId] = useState<string | null>(null);
  const lessonFromCatalogue = useRef(false);
  const previousLessonView = useRef<string | null>(null);
  function openLesson(id: string, fromCatalogue = false) {
    lessonFromCatalogue.current = fromCatalogue;
    setLessonViewId(id);
  }
  useEffect(() => {
    if (lessonViewId) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById(`lesson-heading-${lessonViewId}`)?.focus({ preventScroll: true });
    } else if (previousLessonView.current) {
      if (lessonFromCatalogue.current) {
        const catalogue = document.querySelector<HTMLDetailsElement>('.course-browser');
        if (catalogue) catalogue.open = true;
        catalogue
          ?.querySelector<HTMLButtonElement>(`[data-lesson-id="${previousLessonView.current}"]`)
          ?.focus();
      } else document.querySelector<HTMLButtonElement>('.listen-lesson-button')?.focus();
    }
    previousLessonView.current = lessonViewId;
  }, [lessonViewId]);
  const [learningAudio, setLearningAudio] = useState<LearningAudio | null>(null);
  const voiceStarted = useRef(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const snapshot = await loadLearningSnapshot(signal);
    signal?.throwIfAborted();
    if (snapshot.loaded) {
      const { course, stats, current, sounds } = snapshot;
      setLearningAudio(sounds);
      setCurriculum(course);
      setProgress(stats);
      setSession(current);
      setLessonChoice(
        course.lessons.some((lesson) => lesson.id === stats.selectedLessonId)
          ? stats.selectedLessonId
          : '',
      );
    }
    setBoot(snapshot.boot);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void Promise.resolve()
      .then(() => refresh(signal))
      .catch(async (reason: Error) => {
        if (signal.aborted) return;
        if (reason.message === 'SESSION_EXPIRED' || reason.message === 'PAIRING_REQUIRED') {
          if (!isMacApp()) {
            setBoot({ paired: false, isLocalHost: false });
            return;
          }
          try {
            await refresh(signal);
            return;
          } catch (error) {
            if (signal.aborted) return;
            setError(error instanceof Error ? error.message : '连接失败，请重试。');
            return;
          }
        }
        setError(reason.message);
      });
    return () => controller.abort();
  }, [refresh]);
  const lessons = useMemo(() => curriculum?.lessons ?? [], [curriculum]);
  const lessonById = useMemo(() => new Map(lessons.map((item) => [item.id, item])), [lessons]);
  const currentLesson = progress?.selectedLessonId
    ? lessonById.get(progress.selectedLessonId)
    : undefined;
  const canPracticeCurrent = Boolean(
    currentLesson?.exerciseIds.some((exerciseId) =>
      curriculum?.exercises.some(
        (exercise) =>
          exercise.id === exerciseId &&
          ['listen-choice', 'symbol-choice', 'tone-choice', 'blend-choice'].includes(exercise.type),
      ),
    ),
  );
  const mastery = progress?.mastery ?? [];
  const masteryById = new Map(mastery.map((item) => [item.knowledgeId, item]));
  const active = session;
  const destination = section.route === 'home' ? '' : section.route;
  const showDestination = Boolean(boot && curriculum && progress && !active && !parentOpen);
  const previousDestination = useRef('');
  useEffect(() => {
    if (!showDestination) return;
    if (destination) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById(`page-${destination}`)?.focus({ preventScroll: true });
    } else if (previousDestination.current) {
      document.getElementById(`entry-${previousDestination.current}`)?.focus();
    }
    previousDestination.current = destination;
  }, [destination, showDestination]);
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

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '操作失败，请重试。';
      if (message === 'SESSION_EXPIRED' || message === 'PAIRING_REQUIRED') {
        setSession(null);
        if (isMacApp()) {
          try {
            await refresh();
          } catch (error) {
            setError(error instanceof Error ? error.message : '连接失败，请重试。');
          }
        } else setBoot({ paired: false, isLocalHost: false });
      } else setError(message);
    } finally {
      setBusy(false);
    }
  }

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

  if (!boot)
    return (
      <main className="loading">
        {error ? (
          <>
            <h1>{isNativeApp() ? '暂时无法读取本机课堂' : '暂时连不上家庭电脑 Studio'}</h1>
            {!isNativeApp() && <p>检查家庭电脑和家庭局域网后，可以在这里重新连接。</p>}
            <Notice error={error} onReconnect={() => void act(refresh)} />
          </>
        ) : (
          '正在连接本机学习服务…'
        )}
      </main>
    );
  if (!boot.paired)
    return <PairingPage boot={boot} busy={busy} act={act} refresh={refresh} error={error} />;
  const advancedSettings = boot.device?.isParent &&
    (practicePacks?.household || (!isNativeApp() && !isMacApp())) && (
      <MaterialSettings
        showMaterials={Boolean(practicePacks?.household)}
        onDebugClose={() => void act(refresh)}
        source={activePracticeSource}
        busy={busy}
        onChange={(source) => void act(() => changePracticeSource(source))}
      />
    );
  if (!practicePacks)
    return (
      <main className="loading">
        {practiceLoadError ? (
          <>
            <p role="alert">暂时无法读取学习素材。</p>
            <button onClick={() => window.location.reload()}>重新加载</button>
          </>
        ) : (
          '正在读取学习素材…'
        )}
      </main>
    );

  if ((boot.profile?.roundsSinceBreak ?? 0) >= 2)
    return (
      <main className="rest-page">
        <section className="rest-card">
          <div className="mascot" aria-hidden="true">
            🌿
          </div>
          <p className="eyebrow">小小拼音家补充能量</p>
          <h1>连续完成两轮啦！</h1>
          <p>站起来活动一下、喝口水。你可以结束今天的练习，也可以休息后再继续。</p>
          <VoiceButton id="ui-rest" voice={voice} label="听休息提醒" />
          <VoiceFailure voice={voice} />
          <button
            autoFocus
            onClick={() =>
              void act(async () => {
                await api('/rest/complete', { method: 'POST' });
                await refresh();
              })
            }
          >
            结束今天的练习
          </button>
          <button
            className="quiet"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await api('/rest/complete', { method: 'POST' });
                await refresh();
              })
            }
          >
            休息好了，继续学习
          </button>
        </section>
        <Notice error={error} onReconnect={() => void act(refresh)} />
      </main>
    );

  const title =
    (active?.reviewKnowledgeId
      ? '两题复习'
      : active
        ? lessonById.get(active.lessonId ?? '')?.title
        : undefined) ?? currentLesson?.title;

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

  if (active?.gameId && gameClock.paused)
    return (
      <GamePause
        reason={gameClock.reason}
        voice={voice}
        busy={busy}
        onResume={() => {
          voiceStarted.current = true;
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
        busy={busy}
        locked={answerNeedsAudio}
        error={error}
        answer={answer}
        hint={hint}
        corrected={corrected}
        pendingOptionId={readPendingAnswer(task.instanceId)?.answerOptionId}
        onInteract={() => {
          voiceStarted.current = true;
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

  if (active && question)
    return (
      <main
        className={`play-page exercise-page ${game ? `game-play game-${game.id}` : ''}`}
        onClickCapture={() => {
          voiceStarted.current = true;
        }}
      >
        <nav className="play-nav">
          <button
            className="icon-button"
            aria-label="退出练习"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                if (active.gameId) {
                  await exitGame();
                  return;
                }
                stopVoice();
                await api(`/sessions/${active.id}/finish`, { method: 'POST' });
                setSession(null);
                setBlendDraft(null);
                setAnswer(null);
                setHint(null);
                await refresh();
              })
            }
          >
            ←
          </button>
          <div>
            <small>{game ? `${game.icon} ${game.title}` : `拼音小岛 · ${title}`}</small>
            <strong
              role={isNativeApp() ? 'status' : undefined}
              aria-label={
                isNativeApp() ? `第 ${taskIndex + 1} / ${active.tasks.length} 关` : undefined
              }
            >
              第 {taskIndex + 1} / {active.tasks.length} 关
            </strong>
          </div>
          <GuidanceSwitch enabled={guidanceEnabled} onChange={changeGuidance} />
          <span className="progress-dots">
            {active.tasks.map((_: Json, i: number) => (
              <i key={i} className={i < taskIndex ? 'done' : i === taskIndex ? 'now' : ''} />
            ))}
          </span>
        </nav>
        {game && (
          <aside className="game-trail" aria-label="本关探索进度">
            <span>
              {game.icon} {game.title}
            </span>
            <div aria-hidden="true">
              {active.tasks.map((_, index) => (
                <span key={index} className={index < taskIndex ? 'collected' : ''}>
                  {index < taskIndex ? '🌱' : '○'}
                </span>
              ))}
            </div>
            <small>完成就点亮 · 不比快慢 · 随时休息</small>
          </aside>
        )}
        {!active.gameId && !active.reviewKnowledgeId && active.tasks.length < 6 && (
          <p className="session-size-note" role="status">
            本课目前准备了 {active.tasks.length} 道可用练习，本轮先完成这些。
          </p>
        )}
        <section className="question-card">
          <div className="question-intro">
            <p className="eyebrow">
              {question.pictureId || question.options.some((o) => o.pictureId)
                ? '生活拼音站'
                : question.type === 'listen-choice'
                  ? '听音发现站'
                  : question.type === 'tone-choice'
                    ? question.audioRef
                      ? '声调听辨站'
                      : '声调观察站'
                    : question.type === 'blend-choice'
                      ? '拼读组合站'
                      : '字形发现站'}
            </p>
            {question.pictureId && (
              <div className="word-question-picture">
                <Picture
                  key={pictureScope}
                  id={question.pictureId}
                  catalog={curriculum?.illustrations}
                  retry={pictureRetry}
                  onStatus={(ready) => onPictureStatus(question.pictureId!, ready)}
                />
              </div>
            )}
            {questionVoice?.visualCue && (
              <div className="question-cue" aria-label="观察目标">
                {questionVoice.visualCue}
              </div>
            )}
            <h1>{questionVoice?.text ?? question.prompt}</h1>
            <div className="question-audio-actions" role="group" aria-label="听题与示范音">
              {question.audioRef ? (
                <>
                  <VoiceButton
                    id={question.audioRef}
                    kind="standard"
                    voice={voice}
                    label="听拼音"
                    className="listen-question"
                  />
                  <details className="question-help">
                    <summary>听题目说明</summary>
                    <VoiceButton id={`prompt-${question.id}`} voice={voice} label="听题目" />
                  </details>
                </>
              ) : (
                <VoiceButton
                  id={`prompt-${question.id}`}
                  voice={voice}
                  label="听题目"
                  className="listen-question"
                />
              )}
            </div>
            <div className="question-audio-state">
              <p
                id="answer-availability"
                className="listen-before-answer"
                role="status"
                data-empty={Boolean(voice.failureId) || undefined}
              >
                {answerUnavailableReason ?? '可以选择答案了。'}
              </p>
              <p
                className="question-audio-error"
                role={voice.failureId ? 'alert' : undefined}
                data-empty={!voice.failureId || undefined}
              >
                声音暂时没有响起，请重试。
              </p>
              <button
                className="quiet"
                data-empty={!voice.failureId || undefined}
                disabled={!voice.failureId}
                onClick={voice.retry}
              >
                ↻ 重试声音
              </button>
            </div>
            {pictureIds.length > 0 && (
              <div className="question-picture-recovery" data-empty={!picturesPending || undefined}>
                <button
                  className="quiet"
                  disabled={!picturesPending}
                  onClick={() => setPictureRetry((n) => n + 1)}
                >
                  ↻ 重试图片
                </button>
                <VoiceButton
                  id="picture-error"
                  voice={voice}
                  label="听图片提示"
                  className="option-voice"
                />
              </div>
            )}
          </div>
          <div className="question-workspace">
            <div
              className={`options ${question.type === 'blend-choice' ? 'blend-options' : ''}`}
              role="group"
              aria-label={question.type === 'blend-choice' ? '完整拼读候选' : '选择答案'}
            >
              {question.options.map((option: Json, index: number) => (
                <div className="option-with-voice" key={option.id}>
                  <button
                    data-option-id={option.id}
                    aria-label={
                      isNativeApp() && !option.pictureId && !option.writing
                        ? `选项 ${String.fromCharCode(65 + index)}，${option.label}`
                        : undefined
                    }
                    aria-describedby="answer-availability"
                    className={`option game-option ${question.type} ${hint?.answer.optionId === option.id && !answer ? 'hinted' : ''} ${answer ? (option.id === answer.correctOptionId ? 'correct' : option.id === answer.selectedOptionId ? 'wrong' : '') : ''}`}
                    disabled={
                      Boolean(answer && (answer.correct || corrected)) ||
                      busy ||
                      answerNeedsAudio ||
                      picturesPending
                    }
                    ref={
                      question.type === 'blend-choice'
                        ? (element) => {
                            if (element) blendOptions.current.set(option.id, element);
                            else blendOptions.current.delete(option.id);
                          }
                        : undefined
                    }
                    aria-pressed={
                      question.type === 'blend-choice' ? blendPreview?.id === option.id : undefined
                    }
                    onClick={() => {
                      if (question.type === 'blend-choice') {
                        setBlendDraft({ instanceId: task.instanceId, optionId: option.id });
                        if (guidanceEnabled) playVoice('ui-blend_ready');
                      } else void submitOption(option.id);
                    }}
                  >
                    <span className="option-index">{String.fromCharCode(65 + index)}</span>
                    <GameOptionContent
                      pictureId={option.pictureId}
                      pictureKey={pictureScope}
                      pictureRetry={pictureRetry}
                      onPictureStatus={onPictureStatus}
                      illustrations={curriculum?.illustrations}
                      writing={option.writing}
                      writingCatalog={curriculum?.writing}
                      type={question.type}
                      label={option.label}
                      initials={curriculum?.inventory?.initials ?? []}
                    />
                  </button>
                  {questionVoice?.options[option.id] && (
                    <VoiceButton
                      id={`option-${question.id}-${option.id}`}
                      voice={voice}
                      label={`听选项 ${String.fromCharCode(65 + index)}`}
                      className="option-voice"
                    />
                  )}
                </div>
              ))}
            </div>
            {question.type === 'blend-choice' && (
              <section className="blend-workbench" aria-label="拼读试选台">
                <VoiceButton id="ui-blend_how" voice={voice} label="听拼读怎么玩" />
                <div className="blend-preview-space">
                  {blendPreview ? (
                    <div className="blend-preview" aria-label="当前拼读预览">
                      <span aria-hidden="true">🧩</span>
                      <strong>{blendPreview.label}</strong>
                    </div>
                  ) : (
                    <p className="blend-empty">🧩 选一张卡片，看看拼在一起的样子</p>
                  )}
                </div>
                <div className="blend-controls">
                  <button
                    ref={blendConfirm}
                    className="blend-confirm"
                    aria-label="确认拼读"
                    aria-describedby="answer-availability"
                    disabled={
                      !blendPreview ||
                      busy ||
                      answerNeedsAudio ||
                      picturesPending ||
                      Boolean(answer && (answer.correct || corrected))
                    }
                    onClick={() => {
                      if (blendPreview) void submitOption(blendPreview.id);
                    }}
                  >
                    ✓ 确认拼读
                  </button>
                  <button
                    className="quiet"
                    aria-label="撤销拼读选择"
                    disabled={busy || !blendPreview}
                    onClick={() => {
                      if (!blendPreview) return;
                      setBlendDraft(null);
                      stopVoice();
                      blendOptions.current.get(blendPreview.id)?.focus();
                    }}
                  >
                    ↶ 重新选择
                  </button>
                </div>
              </section>
            )}
            <div className="exercise-response">
              {answer && (
                <div className={`feedback ${answer.correct ? 'good' : 'try-again'}`} role="status">
                  <strong>
                    {answer.correct
                      ? '答对啦！'
                      : corrected
                        ? '找到正确答案啦！'
                        : '没关系，看看亮起来的卡片，再选一次。'}
                  </strong>
                  <span>
                    {answer.clockPending
                      ? '此练习已保存为待校时记录，不计入掌握度。'
                      : answer.mastery.status === 'mastered'
                        ? '这个知识点已掌握 ✨'
                        : '完成后继续下一关吧。'}
                  </span>
                  {answer.explanation && answer.explanationAudioId && (
                    <details className="answer-explanation">
                      <summary>听讲解</summary>
                      <p>{answer.explanation}</p>
                      <VoiceButton id={answer.explanationAudioId} voice={voice} label="重听讲解" />
                    </details>
                  )}
                </div>
              )}
              {!answer && (
                <div className="exercise-actions">
                  <button
                    className="quiet hint-button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () =>
                        setHint(
                          (await api(`/instances/${task.instanceId}/hint`, {
                            method: 'POST',
                          })) as Hint,
                        ),
                      )
                    }
                  >
                    💡 给我一点提示
                  </button>
                  <button
                    className="quiet skip-button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        stopVoice();
                        await api(`/instances/${task.instanceId}/skip`, { method: 'POST' });
                        const nextSession = (await api('/sessions/current')) as Session;
                        setHint(null);
                        setBlendDraft(null);
                        setSession(nextSession);
                      })
                    }
                  >
                    ↷ 先跳过这题
                  </button>
                </div>
              )}
              {hint && !answer && (
                <div className="hint-box">
                  <span>{hint.explanation}</span>
                  <VoiceButton id={`hint-${question.id}`} voice={voice} label="听提示" />
                </div>
              )}
              {answer && (
                <button
                  className="next-button"
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      stopVoice();
                      const nextSession = (await api('/sessions/current')) as Session;
                      setAnswer(null);
                      setHint(null);
                      setSession(nextSession);
                    })
                  }
                >
                  继续 →
                </button>
              )}
            </div>
          </div>
        </section>
        <Notice error={error} onReconnect={() => void act(refresh)} />
      </main>
    );
  if (active && taskIndex < 0)
    return (
      <SessionSummary
        session={active}
        voice={voice}
        busy={busy}
        error={error}
        onReconnect={() => void act(refresh)}
        onFinish={() =>
          void act(async () => {
            if (active.gameId) {
              await exitGame();
              return;
            }
            await api(`/sessions/${active.id}/finish`, { method: 'POST' });
            setSession(null);
            await refresh();
          })
        }
      />
    );

  async function refreshProgressOnly() {
    setProgress((await api('/profiles/progress')) as Progress);
  }

  if (gamesOpen && !parentOpen && curriculum && progress)
    return (
      <main className="home-page" id="page-games" tabIndex={-1} aria-label="拼音游戏乐园">
        <GameZone
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          curriculum={curriculum}
          lessonId={progress.selectedLessonId}
          voice={voice}
          busy={busy}
          onBack={() => {
            stopVoice();
            section.close();
          }}
          onStart={(gameId, gameLevelId) =>
            void act(() => beginLesson(progress.selectedLessonId, gameId, gameLevelId))
          }
        />
        <Notice error={error} onReconnect={() => void act(refresh)} />
      </main>
    );

  if (section.route === 'poetry') return <Poetry onBack={section.close} />;

  if (wordsOpen && activePractice)
    return (
      <main className="home-page" id="page-word-practice" tabIndex={-1} aria-label="词语天天练">
        <WordPractice
          key={activePracticeSource}
          content={activePractice.words}
          contentId={activePracticeSource}
          spellingSyllables={practicePacks.spellingSyllables ?? []}
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          gapSeconds={gapSeconds}
          onGapChange={changePlaybackGap}
          onBack={() => {
            section.close();
          }}
        />
      </main>
    );

  if (dailyOpen)
    return (
      <main className="home-page" id="page-daily-reading" tabIndex={-1} aria-label="天天练拼音">
        <DailyReadingPage
          key={activePracticeSource}
          contentId={activePracticeSource}
          offline={activeDaily}
          spellingSyllables={practicePacks.spellingSyllables ?? []}
          gapSeconds={gapSeconds}
          onGapChange={changePlaybackGap}
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          onBack={() => {
            section.close();
          }}
        />
        <ReleaseHistory contentVersion={curriculum?.contentVersion} />
      </main>
    );

  return (
    <main className="home-page">
      <header className="topbar">
        {parentOpen && (
          <HomeButton
            onClick={() => {
              setParentOpen(false);
              setLessonViewId(null);
            }}
          />
        )}
        <div className="brand">
          <img className="brand-mark" src="/logo.svg" alt="" />
          <span>爱拼音</span>
        </div>
        {(!lessonViewId || parentOpen) && (
          <GuidanceSwitch enabled={guidanceEnabled} onChange={changeGuidance} label="语音" />
        )}
        {boot.isLocalHost && !parentOpen && (
          <button
            className="parent-button"
            onClick={() => {
              setParentGateOpen(true);
            }}
          >
            家长管理
          </button>
        )}
      </header>
      <AdultConfirmDialog
        open={Boolean(boot.isLocalHost && parentGateOpen)}
        onConfirm={() => {
          setParentGateOpen(false);
          setParentOpen(true);
        }}
        onCancel={() => setParentGateOpen(false)}
      />
      {progress && curriculum && (
        <>
          {(!lessonViewId || parentOpen) && (
            <section className={`welcome ${parentOpen ? 'parent-welcome' : 'learning-welcome'}`}>
              <div>
                {parentOpen && (
                  <p className="eyebrow">{boot.guest ? '访客学习空间' : '家庭学习空间'}</p>
                )}
                <div className="context-title-row learning-header">
                  <h1>{parentOpen ? '家长管理' : <>今天学拼音</>}</h1>
                  {!parentOpen && (
                    <ContextHelp label="学习帮助">
                      <VoiceButton id="ui-welcome" voice={voice} label="听怎么玩" />
                    </ContextHelp>
                  )}
                </div>
                {parentOpen ? (
                  <p>
                    {boot.device?.label} · {boot.guest ? '临时学习设置' : '家庭学习设置'}
                  </p>
                ) : (
                  <h2 className="current-course">
                    {currentLesson
                      ? `第 ${currentLesson.order} 课 · ${currentLesson.title}`
                      : '请选择当前课'}
                  </h2>
                )}
                {!parentOpen && (
                  <>
                    {!currentLesson && (
                      <p className="current-course-help">
                        保存的当前课不在此课程版本中。已有学习记录会保留，请家长重新选择学校正在学习的课程。
                      </p>
                    )}
                    <div className="start-actions">
                      <button
                        className="start-button"
                        disabled={busy || !currentLesson || !canPracticeCurrent}
                        onClick={() =>
                          void act(async () => {
                            await beginLesson(progress.selectedLessonId);
                          })
                        }
                      >
                        {!currentLesson
                          ? '请家长先选择当前课'
                          : canPracticeCurrent
                            ? '开始今天的练习'
                            : '课程资料准备中'}{' '}
                        <span aria-hidden="true">▶</span>
                      </button>
                      <button
                        className="listen-lesson-button"
                        disabled={!currentLesson || busy}
                        onClick={() => currentLesson && openLesson(currentLesson.id)}
                      >
                        课堂学习 <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}
          {!parentOpen && progress.clockSkewDetected && (
            <div className="error-notice" role="alert">
              {isNativeApp()
                ? '设备时间似乎回退了。练习仍可继续，但新记录暂不计入掌握度。'
                : '家庭电脑时间似乎回退了。练习仍可继续，但新记录暂不计入掌握度；请家长检查服务器时间。'}
            </div>
          )}
          {parentOpen && !/^(BACKUP_|IMPORT_)/.test(error) && (
            <Notice error={error} onReconnect={() => void act(refresh)} />
          )}
          {parentOpen ? (
            isNativeApp() ? (
              <IOSClassroomSettings
                lessons={lessons}
                contentVersion={curriculum.contentVersion}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
                advancedSettings={advancedSettings}
                materialInfo={<MaterialInfo packs={practicePacks} />}
              />
            ) : boot.guest ? (
              <GuestPanel
                curriculum={curriculum}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
              />
            ) : (
              <ParentPanel
                boot={boot}
                error={error}
                curriculum={curriculum}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
                advancedSettings={advancedSettings}
                materialInfo={<MaterialInfo packs={practicePacks} />}
                learningAudio={
                  learningAudio && activePractice
                    ? { ...learningAudio, lessons: activePractice.lessons }
                    : learningAudio
                }
                onGuidanceChange={changeGuidance}
              />
            )
          ) : lessonViewId ? (
            <div className="lesson-workspace">
              {isNativeApp() && (
                <aside className="ios-course-sidebar" aria-label="课程列表">
                  <LessonNavigation
                    lessons={lessons}
                    currentLesson={currentLesson}
                    viewedLessonId={lessonViewId}
                    masteryById={masteryById}
                    onSelect={(id) => openLesson(id, lessonFromCatalogue.current)}
                  />
                </aside>
              )}
              <LessonDetail
                key={lessonViewId}
                lesson={lessonById.get(lessonViewId)}
                knowledge={
                  curriculum?.knowledgeItems.filter((item) => item.lessonId === lessonViewId) ?? []
                }
                audioRequirements={(curriculum?.audioRequirements ?? []).map((asset) =>
                  activePractice?.audioPrefix
                    ? {
                        ...asset,
                        standardSource: {
                          title: 'audio-cmn · 王琛',
                          exampleTone: asset.standardSource?.exampleTone ?? null,
                        },
                      }
                    : asset,
                )}
                familyAudio={activePractice?.lessons[lessonViewId]}
                illustrations={curriculum?.illustrations}
                writingCatalog={curriculum?.writing}
                soundEnabled={guidanceEnabled}
                onGuidanceChange={changeGuidance}
                masteryById={masteryById}
                busy={busy}
                withinCurrentRange={Boolean(
                  lessonById.get(lessonViewId) &&
                  currentLesson &&
                  lessonById.get(lessonViewId)!.order <= currentLesson.order,
                )}
                canPractice={Boolean(
                  lessonById.get(lessonViewId) &&
                  currentLesson &&
                  lessonById.get(lessonViewId)!.order <= currentLesson.order &&
                  lessonById
                    .get(lessonViewId)
                    ?.exerciseIds.some((exerciseId) =>
                      curriculum?.exercises.some(
                        (exercise) =>
                          exercise.id === exerciseId &&
                          [
                            'listen-choice',
                            'symbol-choice',
                            'tone-choice',
                            'blend-choice',
                          ].includes(exercise.type),
                      ),
                    ),
                )}
                onBack={() => setLessonViewId(null)}
                onReview={(knowledgeId: string) =>
                  void act(async () => {
                    await beginReview(knowledgeId);
                    setLessonViewId(null);
                  })
                }
                onStart={() =>
                  void act(async () => {
                    await beginLesson(lessonViewId);
                    setLessonViewId(null);
                  })
                }
              />
            </div>
          ) : (
            <>
              <nav className="practice-entries" aria-label="练习与游戏">
                <button
                  id="entry-daily-reading"
                  aria-label="进入天天练拼音"
                  onClick={() => {
                    stopVoice();
                    section.open('daily-reading');
                  }}
                >
                  <span aria-hidden="true">🎧</span>
                  <span>
                    <strong>天天练拼音</strong>
                    <small>听一听，跟着读</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-word-practice"
                  aria-label="进入词语天天练 →"
                  onClick={() => {
                    stopVoice();
                    section.open('word-practice');
                  }}
                >
                  <span aria-hidden="true">📖</span>
                  <span>
                    <strong>词语天天练</strong>
                    <small>拼读、听写、背诵</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-poetry"
                  aria-label="进入古诗词积累"
                  onClick={() => {
                    stopVoice();
                    section.open('poetry');
                  }}
                >
                  <span aria-hidden="true">📜</span>
                  <span>
                    <strong>古诗词积累</strong>
                    <small>听古诗，读一读，背一背</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-games"
                  aria-label="进入游戏乐园"
                  onClick={() => {
                    stopVoice();
                    voiceStarted.current = true;
                    section.open('games');
                    if (guidanceEnabled) playVoice('ui-game_welcome');
                  }}
                >
                  <span aria-hidden="true">🎮</span>
                  <span>
                    <strong>拼音游戏乐园</strong>
                    <small>四款游戏练拼音</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </nav>
              <details className="course-browser">
                <summary>查看全部课程</summary>
                <LessonNavigation
                  lessons={lessons}
                  currentLesson={currentLesson}
                  masteryById={masteryById}
                  onSelect={(id) => openLesson(id, true)}
                />
              </details>

              <VoiceFailure voice={voice} />
              <details className="home-progress-note">
                <summary>我的拼音花园 · {progress.completedSessions} 片叶子</summary>
                <span role="img" aria-label={`拼音花园已长出 ${progress.completedSessions} 片叶子`}>
                  🌱 {progress.completedSessions} 片叶子
                </span>
                <p>每完成一轮长出一片叶子。可以随时休息。</p>
              </details>
              {(progress.reviewRecommendations ?? []).length > 0 && (
                <section className="map-card review-recommendations" aria-label="今日推荐复习">
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">逾期优先 · 每次两题</span>
                      <h2>今日推荐复习</h2>
                    </div>
                    <span className="map-count">最多 3 项</span>
                  </div>
                  <div className="recommendation-list">
                    {progress.reviewRecommendations!.map((recommendation) => (
                      <article className="recommendation-item" key={recommendation.knowledgeId}>
                        <div>
                          <strong>{recommendation.symbol}</strong>
                          <span>{recommendation.lessonTitle}</span>
                          <small>
                            {recommendation.overdueDays > 0
                              ? `已逾期 ${recommendation.overdueDays} 天`
                              : '今天到期'}
                          </small>
                        </div>
                        <button
                          className="review-start-button"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              await beginReview(recommendation.knowledgeId);
                            })
                          }
                        >
                          开始复习 →
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {parentOpen && boot.guest && !isMacApp() && !isNativeApp() && (
            <details className="management-section">
              <summary>连接其他设备</summary>
              <PairingManagement />
            </details>
          )}
          {!parentOpen && (
            <footer>
              <ReleaseHistory contentVersion={curriculum?.contentVersion} />
            </footer>
          )}
        </>
      )}
      {!parentOpen && <Notice error={error} onReconnect={() => void act(refresh)} />}
    </main>
  );
}
