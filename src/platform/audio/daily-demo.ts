import { highlightedSyllable, type DailyItem, type DailySection } from '../../domain/daily-reading';
import { spellingPlan, type ReadingMode } from '../../domain/pinyin-spelling';
import { audioPlayer } from './browser-audio-player';
import { playSpelling } from './spelling-playback';

export async function playDailyDemo(
  target: DailyItem,
  signal: AbortSignal,
  {
    kind,
    gapSeconds,
    readingMode,
    characterReading,
    spellingSyllables,
    onHighlight: setHighlight,
    onStage: setAudioStage,
  }: {
    kind: DailySection['kind'];
    gapSeconds: number;
    readingMode: ReadingMode;
    characterReading: boolean;
    spellingSyllables: readonly string[];
    onHighlight: (position: number) => void;
    onStage: (stage: 'loading' | 'playing') => void;
  },
) {
  const drillGap = kind === 'phonics' || kind === 'comparison' ? gapSeconds : undefined;
  if (kind !== 'sentences' && readingMode === 'spelling') {
    const narration = target.narrationId;
    const exact =
      target.audioIds.length === target.syllables.length && !target.missingSyllables.length
        ? target.audioIds
        : [];
    const parts = spellingPlan(target.syllables, spellingSyllables, exact);
    if (parts.length || narration) {
      await playSpelling(
        parts,
        narration,
        signal,
        {
          onState: setAudioStage,
          onSegment: setHighlight,
        },
        drillGap,
      );
      if (!signal.aborted) setHighlight(-1);
      return;
    }
  }
  if (kind === 'sentences') {
    const sentence = target.sentenceReading;
    if (!sentence?.available || sentence.timings.length !== target.syllables.length)
      throw new Error('NOT_PREPARED');
    if (characterReading) {
      await audioPlayer.playCharacters(sentence.narrationId, sentence.timings, signal, {
        onState: setAudioStage,
        onSegment: setHighlight,
      });
    } else {
      await audioPlayer.playPrivate(sentence.narrationId, signal, {
        onState: setAudioStage,
        onTime: (seconds) => setHighlight(highlightedSyllable(sentence.timings, seconds)),
      });
    }
    if (!signal.aborted) setHighlight(-1);
    return;
  }
  if (!target.narrationId && (target.missingSyllables.length || !target.audioIds.length))
    throw new Error('NOT_PREPARED');
  if (target.narrationId) {
    if (!signal.aborted) setHighlight(-1);
    await audioPlayer.playPrivate(target.narrationId, signal, {
      onState: setAudioStage,
      onTime: (seconds) => setHighlight(highlightedSyllable(target.timings ?? [], seconds)),
    });
  } else if (target.audioIds.length > 1) {
    await audioPlayer.playDailySequence(
      target.audioIds,
      signal,
      {
        onSegment: setHighlight,
        onState: setAudioStage,
      },
      drillGap,
    );
  } else {
    for (const [position, id] of target.audioIds.entries()) {
      await audioPlayer.playDaily(id, signal, {
        onStart: () => setHighlight(position),
        onState: setAudioStage,
      });
      if (!signal.aborted) setHighlight(-1);
    }
  }
  if (!signal.aborted) setHighlight(-1);
}
