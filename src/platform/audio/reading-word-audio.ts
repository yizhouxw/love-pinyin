import { extraPause, type passagePace } from './recitation';
import { cleanPinyinOnset, type OnsetCleanup } from './pinyin-onset';
import playback from '../../../content/playback.json';

export type ReadingRhythm = {
  passage?: ReturnType<typeof passagePace>;
  spellingPauses?: readonly number[];
  blended?: readonly boolean[];
  pauseSeconds?: number;
};
export type ReadingSegment = { startSeconds: number; endSeconds: number };
export type CombinedReadingAudio = { blob: Blob; segments: ReadingSegment[] };
type DecodedAudio = Pick<
  AudioBuffer,
  'sampleRate' | 'length' | 'numberOfChannels' | 'getChannelData'
>;

const cancelled = () => new DOMException('Reading audio cancelled.', 'AbortError');

/** Decode only the requested item; playback still uses the activated HTML media element. */
export async function combineReadingAudio(
  sources: Blob[],
  signal: AbortSignal,
  rhythm: ReadingRhythm = {},
  cleanup: readonly OnsetCleanup[] = [],
): Promise<CombinedReadingAudio> {
  if (signal.aborted) throw cancelled();
  try {
    const decoder = new OfflineAudioContext(1, 1, 24000);
    const decoded: AudioBuffer[] = [];
    for (const [index, source] of sources.entries()) {
      const bytes = await source.arrayBuffer();
      if (signal.aborted) throw cancelled();
      const buffer = await decoder.decodeAudioData(bytes);
      if (signal.aborted) throw cancelled();
      const mode = cleanup[index];
      if (mode) cleanPinyinOnset(buffer, mode);
      decoded.push(buffer);
    }
    if (rhythm.passage?.pauses.length && decoded.length === 1) {
      return insertPauses(decoded[0]!, rhythm.passage.pauses, extraPause);
    }
    return joinReadingSamples(decoded, {
      ...rhythm,
      preserveEdges: !rhythm.spellingPauses && sources.length === 1,
    });
  } catch (error) {
    if (signal.aborted) throw cancelled();
    throw new Error('AUDIO_DECODE_FAILED', { cause: error });
  }
}

/** Use the same active windows for trimming and level matching. Keep one gain per clip. */
function analyzeSpellingClip(
  channels: Float32Array[],
  length: number,
  sampleRate: number,
  blended: boolean,
) {
  const {
    edgeWindowSeconds,
    edgeRmsThreshold,
    targetRms,
    maxGain,
    peakLimit,
    syllableReferenceSeconds,
    maxSyllableBoostDb,
  } = playback.reading.spelling;
  const window = Math.max(1, Math.round(edgeWindowSeconds * sampleRate));
  let first = length;
  let last = -1;
  let peak = 0;
  let energy = 0;
  let frames = 0;
  for (let start = 0; start < length; start += window) {
    const end = Math.min(start + window, length);
    // A silent channel or opposite polarity must not inflate the gain.
    let loudest = 0;
    for (const channel of channels) {
      let sum = 0;
      for (let i = start; i < end; i++) {
        const sample = channel[i]!;
        peak = Math.max(peak, Math.abs(sample));
        sum += sample * sample;
      }
      loudest = Math.max(loudest, sum);
    }
    if (loudest < edgeRmsThreshold ** 2 * (end - start)) continue;
    first = Math.min(first, start);
    last = end - 1;
    energy += loudest;
    frames += end - start;
  }
  // Equal active RMS can still leave a short blend audibly softer than its parts.
  const boost =
    blended && frames
      ? Math.min(
          10 ** (maxSyllableBoostDb / 20),
          Math.sqrt(Math.max(1, (syllableReferenceSeconds * sampleRate) / frames)),
        )
      : 1;
  const gain = frames
    ? Math.min((targetRms * boost) / Math.sqrt(energy / frames), maxGain, peakLimit / peak)
    : 1;
  return { first, last, gain };
}

/** Keep guarded edges and replace surplus edge silence with a short join. */
export function joinReadingSamples(
  sources: DecodedAudio[],
  options: ReadingRhythm & { preserveEdges?: boolean } = {},
): CombinedReadingAudio {
  if (!sources.length) throw new Error('AUDIO_DECODE_FAILED');
  const sampleRate = sources[0]!.sampleRate;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('AUDIO_DECODE_FAILED');
  const { spellingPauses } = options;
  const guardSeconds = spellingPauses
    ? playback.reading.spelling.edgeGuardSeconds
    : playback.reading.edgeGuardSeconds;
  const guard = Math.round(guardSeconds * sampleRate);
  const fade = spellingPauses
    ? Math.round(playback.reading.spelling.edgeFadeSeconds * sampleRate)
    : 0;
  const defaultPause = options.pauseSeconds ?? playback.reading.wordBoundarySilenceSeconds;
  const clips = sources.map((source, index) => {
    if (source.sampleRate !== sampleRate || !source.length || !source.numberOfChannels)
      throw new Error('AUDIO_DECODE_FAILED');
    const channels = Array.from({ length: source.numberOfChannels }, (_, index) =>
      source.getChannelData(index),
    );
    if (options.preserveEdges)
      return { channels, start: 0, end: source.length, leading: 0, trailing: 0, gain: 1 };
    let first = 0;
    let last = source.length - 1;
    let gain = 1;
    if (spellingPauses) {
      ({ first, last, gain } = analyzeSpellingClip(
        channels,
        source.length,
        sampleRate,
        options.blended?.[index] ?? false,
      ));
    } else {
      // Inspect every channel so a quiet channel cannot hide another channel's speech edge.
      const audible = (index: number) =>
        channels.some((channel) => Math.abs(channel[index]!) >= playback.reading.silenceThreshold);
      while (first < source.length && !audible(first)) first++;
      while (last >= first && !audible(last)) last--;
    }
    // Never turn an unexpectedly quiet file into an empty or shortened sound.
    if (first > last)
      return { channels, start: 0, end: source.length, leading: 0, trailing: 0, gain: 1 };
    const start = Math.max(0, first - guard);
    const end = Math.min(source.length, last + guard + 1);
    return { channels, start, end, leading: first - start, trailing: end - last - 1, gain };
  });
  const joins = clips.map((clip, index) => {
    const next = clips[index + 1];
    if (!next) return 0;
    const boundary = Math.round((spellingPauses?.[index] ?? defaultPause) * sampleRate);
    return Math.max(0, boundary - clip.trailing - next.leading);
  });
  const frames = clips.reduce(
    (total, clip, index) => total + clip.end - clip.start + joins[index]!,
    0,
  );
  const channels = Math.max(...clips.map((clip) => clip.channels.length));
  const bytesPerFrame = channels * 2;
  const bytes = new Uint8Array(44 + frames * bytesPerFrame);
  const view = new DataView(bytes.buffer);
  const label = (offset: number, value: string) =>
    [...value].forEach((character, index) =>
      view.setUint8(offset + index, character.charCodeAt(0)),
    );
  label(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  label(8, 'WAVE');
  label(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerFrame, true);
  view.setUint16(32, bytesPerFrame, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, frames * bytesPerFrame, true);
  const segments: ReadingSegment[] = [];
  let frame = 0;
  for (const [index, clip] of clips.entries()) {
    const startSeconds = frame / sampleRate;
    const level = clips.length > 1 ? clip.gain : 1;
    const fadeFrames = Math.min(fade, Math.floor((clip.end - clip.start) / 2));
    for (let sourceFrame = clip.start; sourceFrame < clip.end; sourceFrame++, frame++) {
      const gain = fadeFrames
        ? Math.min(
            1,
            (sourceFrame - clip.start) / fadeFrames,
            (clip.end - 1 - sourceFrame) / fadeFrames,
          )
        : 1;
      for (let channel = 0; channel < channels; channel++) {
        const source = clip.channels[channel] ?? clip.channels[0]!;
        const sample = Math.max(-1, Math.min(1, source[sourceFrame]! * level * gain));
        view.setInt16(
          44 + frame * bytesPerFrame + channel * 2,
          Math.round(sample * (sample < 0 ? 32768 : 32767)),
          true,
        );
      }
    }
    segments.push({ startSeconds, endSeconds: frame / sampleRate });
    frame += joins[index]!;
  }
  return { blob: new Blob([bytes], { type: 'audio/wav' }), segments };
}

/** Insert pauses at aligned character boundaries without removing any original samples. */
export function spaceCharacterSamples(
  source: DecodedAudio,
  timings: { start: number; end: number }[],
): CombinedReadingAudio {
  const duration = source.length / source.sampleRate;
  if (
    !timings.length ||
    timings.some(
      (t, index) =>
        !Number.isFinite(t.start) ||
        !Number.isFinite(t.end) ||
        t.start < 0 ||
        t.end <= t.start ||
        t.end > duration + 0.002 ||
        (index > 0 && t.start <= timings[index - 1]!.start),
    )
  )
    throw new Error('AUDIO_TIMELINE_INVALID');
  const pause = playback.reading.characterPauseSeconds;
  const result = insertPauses(
    source,
    timings.slice(1).map((t) => t.start),
    pause,
  );
  return {
    ...result,
    segments: timings.map((t, index) => ({
      startSeconds: t.start + index * pause,
      endSeconds: Math.min(t.end, timings[index + 1]?.start ?? duration) + index * pause,
    })),
  };
}

/** Preserve all samples on both sides of a measured break. */
export function insertPauses(source: DecodedAudio, positions: number[], pauseSeconds: number) {
  const starts = [
    0,
    ...positions.map((seconds) => Math.round(seconds * source.sampleRate)),
    source.length,
  ];
  const chunks = starts.slice(1).map((end, index) => ({
    sampleRate: source.sampleRate,
    numberOfChannels: source.numberOfChannels,
    length: end - starts[index]!,
    getChannelData: (channel: number) =>
      source.getChannelData(channel).subarray(starts[index], end),
  }));
  return joinReadingSamples(chunks, { preserveEdges: true, pauseSeconds });
}

export async function spaceReadingCharacters(
  source: Blob,
  timings: { start: number; end: number }[],
  signal: AbortSignal,
) {
  const decoder = new OfflineAudioContext(1, 1, 24000);
  if (signal.aborted) throw cancelled();
  const decoded = await decoder.decodeAudioData(await source.arrayBuffer());
  if (signal.aborted) throw cancelled();
  return spaceCharacterSamples(decoded, timings);
}

export function readingSegmentAt(segments: ReadingSegment[], seconds: number): number {
  return segments.findIndex(
    (segment) => seconds >= segment.startSeconds && seconds < segment.endSeconds,
  );
}
