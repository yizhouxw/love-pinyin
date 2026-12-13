import { useCallback, useEffect, useState } from 'react';

import type {
  Answer,
  Bootstrap,
  Curriculum,
  Hint,
  Progress,
  Session,
} from '../domain/learning-api';
import { usePlaybackSettings } from './use-playback-settings';
import { loadLearningSnapshot } from '../platform/learning-snapshot';
import { api } from '../platform/api-client';
import { nativeOperation, isNativeApp } from '../platform/ios-app';
import { isMacApp } from '../platform/mac-app';
import { type LearningAudio } from '../domain/learning-api';

export function useClassroom(onBootstrap: (value: Bootstrap) => void) {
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
  const { guidanceEnabled, changeGuidance, gapSeconds, changePlaybackGap } =
    usePlaybackSettings(progress);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [lessonChoice, setLessonChoice] = useState('');
  const [learningAudio, setLearningAudio] = useState<LearningAudio | null>(null);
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

  async function refreshProgressOnly() {
    setProgress((await api('/profiles/progress')) as Progress);
  }

  return {
    boot,
    curriculum,
    progress,
    session,
    setSession,
    error,
    busy,
    hint,
    setHint,
    answer,
    setAnswer,
    lessonChoice,
    setLessonChoice,
    learningAudio,
    refresh,
    act,
    refreshProgressOnly,
    guidanceEnabled,
    changeGuidance,
    gapSeconds,
    changePlaybackGap,
  };
}
