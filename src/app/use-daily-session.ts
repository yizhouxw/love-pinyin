import { readPosition, rememberPosition } from '../platform/study-position';
import { usePlaybackInterruption } from './use-playback-interruption';
import { useReadingFollow } from './use-reading-follow';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DailyDay, DailyItem, DailySection, ReadingMark } from '../domain/daily-reading';
import { readingNavigation, readingGapSeconds, sectionSummary } from '../domain/daily-reading';
import { audioPlayer } from '../platform/audio/browser-audio-player';
import { BrowserReadingRecorder } from '../platform/audio/browser-reading-recorder';
import { isNativeApp } from '../platform/ios-app';
import {
  recognizeIOSReading,
  recognizeReading,
  type RecognitionResult,
} from '../platform/audio/reading-recognition';
import { IOSReadingRecorder } from '../platform/audio/ios-recorder';
import { playQueue } from '../platform/audio/playback-queue';
import { playDailyDemo } from '../platform/audio/daily-demo';
import { itemResources } from '../platform/audio/reading-resources';

import { pinyinSyllables, spellingPlan, type ReadingMode } from '../domain/pinyin-spelling';
import { playSpelling } from '../platform/audio/spelling-playback';

export type ReadingSessionProps = {
  day: DailyDay;
  source: string;
  guidanceEnabled: boolean;
  gapSeconds: number;
  onGuidanceChange: (enabled: boolean) => void;
  onGapChange: (seconds: number) => void;
  section: DailySection;
  readingMode: ReadingMode;
  onReadingModeChange: (mode: ReadingMode) => void;
  spellingSyllables: readonly string[];
  characterReading: boolean;
  onCharacterReadingChange: (enabled: boolean) => void;
  onNextSection?: () => void;
  onChooseMaterials: () => void;
  marks: Record<string, ReadingMark>;
  canRecognize: boolean;
  choosingDay: boolean;
  onMark: (id: string, mark: ReadingMark) => void;
};
export function useDailySession({
  day,
  source,
  guidanceEnabled,
  gapSeconds,
  section,
  readingMode,
  spellingSyllables,
  characterReading,
  marks,
  canRecognize,
  choosingDay,
  onMark,
}: ReadingSessionProps) {
  const [index, setIndex] = useState(() => {
    const pos = readPosition();
    return pos.day === day.id && pos.section === section.id && pos.source === source
      ? Math.max(
          0,
          section.items.findIndex((i) => i.id === pos.item),
        )
      : 0;
  });
  const [phase, setPhase] = useState<'ready' | 'playing' | 'follow' | 'finished'>('ready');
  const [waiting, setWaiting] = useState<{ seconds: number; id: string } | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const [audioStage, setAudioStage] = useState<'loading' | 'playing'>('loading');
  const [instructionPlaying, setInstructionPlaying] = useState(false);
  const [failure, setFailure] = useState('');
  const [recording, setRecording] = useState<'idle' | 'requesting' | 'recording' | 'stopping'>(
    'idle',
  );
  const [recordError, setRecordError] = useState('');
  const [recordUrl, setRecordUrl] = useState<string | null>(null);
  const [adultOpen, setAdultOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [exampleOpen, setExampleOpen] = useState(false);
  const [examplesPlaying, setExamplesPlaying] = useState(false);
  const [exampleFailure, setExampleFailure] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [recognition, setRecognition] = useState<RecognitionResult | null>(null);
  const controller = useRef<AbortController | null>(null);
  const recorder = useRef(isNativeApp() ? new IOSReadingRecorder() : new BrowserReadingRecorder());
  const replay = useRef<HTMLAudioElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const item = section.items[index]!;
  useEffect(
    () =>
      rememberPosition({
        last: 'daily-reading',
        source,
        day: day.id,
        section: section.id,
        item: item.id,
      }),
    [source, day.id, section.id, item.id],
  );
  const groups = readingNavigation(section);
  useReadingFollow(listRef, item.id, '[aria-current="step"]');
  useEffect(() => {
    audioPlayer.prioritizeReading([
      { kind: 'voice', id: section.instructionId ?? `daily-instruction-${section.id}` },
      ...section.items.slice(index, index + 2).flatMap(itemResources),
    ]);
  }, [section, index]);
  const previousGuidance = useRef(guidanceEnabled);
  const guidance = useRef(guidanceEnabled);
  guidance.current = guidanceEnabled;
  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    audioPlayer.stop();
    setHighlight(-1);
    setExamplesPlaying(false);
    setPhase('ready');
    setWaiting(null);
    setRecognizing(false);
  }, []);
  useEffect(() => {
    if (choosingDay && controller.current) stop();
  }, [choosingDay, stop]);
  useEffect(() => {
    if (previousGuidance.current !== guidanceEnabled && !guidanceEnabled) {
      if (phase === 'playing' || (phase === 'finished' && controller.current)) stop();
      else audioPlayer.stop();
    }
    previousGuidance.current = guidanceEnabled;
  }, [guidanceEnabled, phase, stop]);
  const clearCapture = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    audioPlayer.stop();
    setRecognition(null);
    setRecognizing(false);
    replay.current?.pause();
    recorder.current.discard();
    setRecordUrl(null);
    setRecording('idle');
    setRecordError('');
  }, []);
  usePlaybackInterruption(() => {
    stop();
    clearCapture();
  });
  useEffect(() => {
    const capture = recorder.current;
    return () => {
      controller.current?.abort();
      audioPlayer.stop();
      capture.discard();
    };
  }, []);
  useEffect(() => {
    const media = replay.current;
    if (!media || !recordUrl) return;
    return audioPlayer.registerExternalMedia(media);
  }, [recordUrl]);

  const playPrivate = (id: string, signal: AbortSignal) => {
    setInstructionPlaying(id === (section.instructionId ?? `daily-instruction-${section.id}`));
    return audioPlayer.playPrivate(id, signal, { onState: setAudioStage });
  };
  function demo(target: DailyItem, signal: AbortSignal) {
    setInstructionPlaying(false);
    return playDailyDemo(target, signal, {
      kind: section.kind,
      gapSeconds,
      readingMode,
      characterReading,
      spellingSyllables,
      onStage: setAudioStage,
      onHighlight: setHighlight,
    });
  }
  async function play(all = false, startIndex = index) {
    stop();
    clearCapture();
    setFailure('');
    const active = new AbortController();
    controller.current = active;
    setPhase('playing');
    try {
      if (guidance.current)
        await playPrivate(
          section.instructionId ?? `daily-instruction-${section.id}`,
          active.signal,
        );
      active.signal.throwIfAborted();
      if (all) {
        await playQueue({
          items: section.items,
          from: startIndex,
          signal: active.signal,
          play: (target, cursor) => {
            setWaiting(null);
            setExampleOpen(false);
            setExampleFailure(false);
            setIndex(cursor);
            return demo(target, active.signal);
          },
          gap: (target) => readingGapSeconds(target, gapSeconds),
          waiting: (target, seconds) => setWaiting({ seconds, id: target.id }),
        });
        active.signal.throwIfAborted();
        setPhase('finished');
        if (guidance.current) await playPrivate('daily-ui-done', active.signal);
      } else {
        await demo(section.items[startIndex]!, active.signal);
        active.signal.throwIfAborted();
        if (guidance.current) await playPrivate('daily-ui-follow', active.signal);
        active.signal.throwIfAborted();
        setPhase('follow');
      }
    } catch (error) {
      if (!active.signal.aborted) {
        setHighlight(-1);
        setFailure(readingAudioFailure(error));
        setPhase('ready');
      }
    }
    if (controller.current === active) controller.current = null;
  }
  function select(cursor: number) {
    stop();
    clearCapture();
    setFailure('');
    setAdultOpen(false);
    setExampleOpen(false);
    setExampleFailure(false);
    setIndex(cursor);
  }
  async function playExamples() {
    if (!item.wordExample) return;
    stop();
    setExampleOpen(true);
    setExampleFailure(false);
    setExamplesPlaying(true);
    setPhase('playing');
    const active = new AbortController();
    controller.current = active;
    try {
      if (section.kind !== 'sentences' && readingMode === 'spelling') {
        const parts = item.wordExample.examples.flatMap((example) =>
          spellingPlan(pinyinSyllables(example.pinyin), spellingSyllables),
        );
        await playSpelling(parts, item.wordExample.id, active.signal, {
          onState: setAudioStage,
        });
      } else {
        await playPrivate(item.wordExample.id, active.signal);
      }
    } catch {
      if (!active.signal.aborted) setExampleFailure(true);
    } finally {
      if (controller.current === active) {
        controller.current = null;
        setExamplesPlaying(false);
        setPhase('ready');
      }
    }
  }
  function next(mark: boolean) {
    if (mark && !marks[item.id]) onMark(item.id, 'practiced');
    if (index + 1 < section.items.length) select(index + 1);
    else {
      stop();
      clearCapture();
      setPhase('finished');
    }
  }
  async function record() {
    stop();
    clearCapture();
    setRecording('requesting');
    let instructionHeard = false;
    const active = new AbortController();
    controller.current = active;
    try {
      if (guidance.current) {
        try {
          await playPrivate('daily-ui-record', active.signal);
        } catch (error) {
          if (guidance.current || active.signal.aborted) throw error;
        }
      }
      instructionHeard = true;
      if (active.signal.aborted) return;
      await recorder.current.start(
        (url) => {
          setRecordUrl(url);
          setRecording('idle');
          if (canRecognize) void judge(url);
        },
        () => {
          setRecording('idle');
          setRecordError('这次没有录好，请重试。也可以直接跟读。');
        },
      );
      setRecording('recording');
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError') && !active.signal.aborted) {
        setRecording('idle');
        if (instructionHeard) {
          setRecordError(
            isNativeApp()
              ? '录音暂不可用。请检查麦克风权限和本机模型，或请家长帮忙判断。'
              : '麦克风没有开启。请允许麦克风权限，并使用本机地址或受信任 HTTPS。你仍可以直接跟读。',
          );
        } else {
          setFailure('录音说明没有播放成功，请重听示范后再点录音。');
        }
      }
    }
  }
  async function judge(url: string) {
    stop();
    setRecognition(null);
    setRecognizing(true);
    const active = new AbortController();
    controller.current = active;
    try {
      const capture = recorder.current;
      let result: RecognitionResult;
      if (capture instanceof IOSReadingRecorder) {
        if (!capture.audio) throw new Error('RECORDING_UNAVAILABLE');
        result = await recognizeIOSReading(item.syllables, capture.audio, active.signal);
      } else {
        result = await recognizeReading(item.id, url, active.signal);
      }
      if (active.signal.aborted || controller.current !== active) return;
      setRecognition(result);
      setRecognizing(false);
      if (guidance.current)
        await playPrivate(`recognition-${result.status}`, active.signal).catch(() => undefined);
    } catch (error) {
      if (active.signal.aborted || controller.current !== active) return;
      setRecognizing(false);
      setRecognition({
        status:
          error instanceof Error && error.message === 'READING_TOO_LONG'
            ? 'uncertain'
            : 'unavailable',
        reason: error instanceof Error ? error.message : 'UNAVAILABLE',
        mode: 'asr-syllable-match',
        toneAssessed: false,
      });
    }
    if (controller.current === active) controller.current = null;
  }
  const summary = sectionSummary(section, marks);
  return {
    index,
    phase,
    waiting,
    highlight,
    audioStage,
    instructionPlaying,
    failure,
    setFailure,
    recording,
    setRecording,
    recordError,
    recordUrl,
    adultOpen,
    setAdultOpen,
    recordOpen,
    setRecordOpen,
    exampleOpen,
    setExampleOpen,
    examplesPlaying,
    exampleFailure,
    setExampleFailure,
    recognizing,
    recognition,
    recorder,
    replay,
    listRef,
    item,
    groups,
    stop,
    clearCapture,
    play,
    select,
    playExamples,
    next,
    record,
    judge,
    summary,
  };
}
function readingAudioFailure(error: unknown): string {
  const code = error instanceof Error ? error.message : '';
  if (code === 'AUDIO_GESTURE_REQUIRED')
    return '设备需要你再点一下播放按钮才能出声，请点“重试示范”。';
  if (code === 'AUDIO_DECODE_FAILED') return '这段声音暂时无法解码，请重试；仍然失败时请家长检查。';
  if (code === 'AUDIO_TIMEOUT' || code === 'AUDIO_NETWORK' || code === 'AUDIO_STALLED')
    return '这段声音下载或播放中断了，请点“重试示范”。已经准备好的声音可以继续播放。';
  if (isNativeApp()) return '这段本机示范暂时无法播放，请点“重试示范”。';
  if (code.startsWith('AUDIO_HTTP_')) return '这段声音暂时不可用，请重新连接家庭电脑 后重试。';
  return '示范声音还没响起来，请重试。仍然失败时请家长检查家庭电脑上的每日练习音频。';
}
