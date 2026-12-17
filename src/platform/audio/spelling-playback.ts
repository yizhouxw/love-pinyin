import playback from '../../../content/playback.json';
import type { SpellingClip } from '../../domain/pinyin-spelling';
import { audioPlayer, type PlaybackObserver } from './browser-audio-player';

export function playSpelling(
  parts: (SpellingClip & { position: number })[],
  narrationId: string | null,
  signal: AbortSignal,
  observer?: PlaybackObserver,
  drillGap?: number,
) {
  if (!parts.length && narrationId) return audioPlayer.playPrivate(narrationId, signal, observer);
  const clips = narrationId ? [...parts, { kind: 'voice' as const, id: narrationId }] : parts;
  const rhythm = playback.reading.spelling;
  const pauses = clips.slice(1).map((_, index) => {
    const next = parts[index + 1];
    if (!next) return rhythm.betweenSyllablesSeconds;
    if (parts[index]?.position === next.position) return rhythm.withinSyllableSeconds;
    return drillGap ?? rhythm.betweenSyllablesSeconds;
  });
  // Only the last clip of a split syllable is its blended pronunciation.
  const blended = parts.map(
    ({ position }, index) =>
      parts[index - 1]?.position === position && parts[index + 1]?.position !== position,
  );
  return audioPlayer.playReadingSequence(
    clips,
    signal,
    { ...observer, onSegment: (index) => observer?.onSegment?.(parts[index]?.position ?? -1) },
    { spellingPauses: pauses, blended },
  );
}
