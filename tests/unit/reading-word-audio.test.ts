import { onsetCleanup } from '../../src/platform/audio/pinyin-onset';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  combineReadingAudio,
  joinReadingSamples,
  readingSegmentAt,
} from '../../src/platform/audio/reading-word-audio';

function recording(channels: Float32Array[], sampleRate = 1000): AudioBuffer {
  return {
    length: channels[0]!.length,
    sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (index: number) => channels[index]!,
  } as AudioBuffer;
}
function paddedSpeech(leading = 300, trailing = 300): Float32Array {
  const values = new Float32Array(leading + 400 + trailing);
  values.fill(0.25, leading, leading + 400);
  return values;
}

afterEach(() => vi.unstubAllGlobals());

describe('current-item standard audio composition', () => {
  it('removes surplus edge silence, keeps guards and uses a 100ms speech boundary without changing speech samples', async () => {
    const result = joinReadingSamples([recording([paddedSpeech()]), recording([paddedSpeech()])]);
    const view = new DataView(await result.blob.arrayBuffer());
    expect(result.blob.type).toBe('audio/wav');
    expect(view.getUint32(24, true)).toBe(1000);
    expect(view.getUint32(40, true)).toBe(980 * 2);
    expect(result.segments).toEqual([
      { startSeconds: 0, endSeconds: 0.48 },
      { startSeconds: 0.5, endSeconds: 0.98 },
    ]);
    const samples = new Int16Array(await result.blob.slice(44).arrayBuffer());
    expect([...samples.slice(0, 40)].every((value) => value === 0)).toBe(true);
    expect([...samples.slice(40, 440)].every((value) => value === 8192)).toBe(true);
    expect([...samples.slice(440, 540)].every((value) => value === 0)).toBe(true);
    expect([...samples.slice(540, 940)].every((value) => value === 8192)).toBe(true);
    expect(readingSegmentAt(result.segments, 0)).toBe(0);
    expect(readingSegmentAt(result.segments, 0.48)).toBe(-1);
    expect(readingSegmentAt(result.segments, 0.5)).toBe(1);
    expect(readingSegmentAt(result.segments, 0.98)).toBe(-1);
  });

  it('retains low-level consonant edges and never cuts speech that reaches an original edge', async () => {
    const speech = paddedSpeech(0, 0);
    speech[0] = 0.0006;
    speech[speech.length - 1] = 0.0006;
    const result = joinReadingSamples([recording([speech]), recording([speech])]);
    const samples = new Int16Array(await result.blob.slice(44).arrayBuffer());
    expect(samples).toHaveLength(900);
    expect(samples[0]).toBe(20);
    expect(samples[399]).toBe(20);
    expect(samples[500]).toBe(20);
    expect(samples[899]).toBe(20);
  });

  it('preserves quiet/unexpectedly silent recordings in full instead of dropping their duration', async () => {
    const quiet = new Float32Array(750).fill(0.0004);
    const result = joinReadingSamples([recording([quiet])]);
    expect(result.segments).toEqual([{ startSeconds: 0, endSeconds: 0.75 }]);
    expect(result.blob.size).toBe(44 + 750 * 2);
  });

  it('preserves stereo channels without cancelling opposite-phase speech and promotes mono clips', async () => {
    const positive = paddedSpeech();
    const negative = positive.map((value) => -value);
    const result = joinReadingSamples([recording([positive, negative]), recording([positive])]);
    const view = new DataView(await result.blob.arrayBuffer());
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getInt16(44 + 40 * 4, true)).toBe(8192);
    expect(view.getInt16(44 + 40 * 4 + 2, true)).toBe(-8192);
    expect(view.getInt16(44 + 540 * 4, true)).toBe(8192);
    expect(view.getInt16(44 + 540 * 4 + 2, true)).toBe(8192);
  });

  it('rejects empty sources or inconsistent decode rates', () => {
    expect(() => joinReadingSamples([])).toThrow('AUDIO_DECODE_FAILED');
    expect(() => joinReadingSamples([recording([new Float32Array(0)])])).toThrow(
      'AUDIO_DECODE_FAILED',
    );
    expect(() =>
      joinReadingSamples([recording([paddedSpeech()]), recording([paddedSpeech()], 2000)]),
    ).toThrow('AUDIO_DECODE_FAILED');
  });

  it('decodes only requested clips and stops before the next clip when cancelled during a decode', async () => {
    let finishDecode!: (value: AudioBuffer) => void;
    const decode = vi.fn(() => new Promise<AudioBuffer>((resolve) => (finishDecode = resolve)));
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = decode;
      },
    );
    const controller = new AbortController();
    const prepared = combineReadingAudio([new Blob(['one']), new Blob(['two'])], controller.signal);
    const rejected = expect(prepared).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
    controller.abort();
    finishDecode(recording([paddedSpeech()]));
    await rejected;
    expect(decode).toHaveBeenCalledOnce();
  });

  it('reports a decode failure without returning a partially assembled word', async () => {
    const decode = vi
      .fn()
      .mockResolvedValueOnce(recording([paddedSpeech()]))
      .mockRejectedValueOnce(new Error('bad mp3'));
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = decode;
      },
    );
    await expect(
      combineReadingAudio([new Blob(['one']), new Blob(['two'])], new AbortController().signal),
    ).rejects.toThrow('AUDIO_DECODE_FAILED');
    expect(decode).toHaveBeenCalledTimes(2);
  });
});

describe('DAILY-14 / WORD-12 spelling composition', () => {
  it('trims noisy padding, fades cuts, and keeps separate pauses within and between syllables', async () => {
    const noisy = new Float32Array(1000).fill(0.003);
    noisy[40] = 0.012; // A single noisy sample is below the window threshold.
    noisy.fill(0.125, 300, 700);
    noisy[280] = 0.01; // Keep quiet articulation close to the detected onset.
    const result = joinReadingSamples(
      Array.from({ length: 3 }, () => recording([noisy])),
      {
        spellingPauses: [0.12, 0.28],
      },
    );
    expect(result.segments).toEqual([
      { startSeconds: 0, endSeconds: 0.46 },
      { startSeconds: 0.52, endSeconds: 0.98 },
      { startSeconds: 1.2, endSeconds: 1.66 },
    ]);
    const samples = new Int16Array(await result.blob.slice(44).arrayBuffer());
    expect(samples[0]).toBe(0);
    expect(samples[10]).toBe(328);
    expect([...samples.slice(30, 430)].every((value) => value === 4096)).toBe(true);
    expect(samples[459]).toBe(0);
    expect([...samples.slice(460, 520)].every((value) => value === 0)).toBe(true);
    expect(samples[520]).toBe(0);
    expect(readingSegmentAt(result.segments, 1.1)).toBe(-1);
  });

  it('balances parts, syllable and whole word despite unequal padding, preserving the soft tail', async () => {
    const clips = [0.25, 0.16, 0.04, 0.025].map((level, index) => {
      const start = index * 100;
      const speech = new Float32Array(start + 600);
      speech.fill(level, start, start + 300);
      speech.fill(level / 2, start + 300, start + 400);
      return recording([speech]);
    });
    const { blob, segments } = joinReadingSamples(clips, { spellingPauses: [0.12, 0.12, 0.28] });
    const pcm = new Int16Array(await blob.slice(44).arrayBuffer());
    const levels = segments.map(({ startSeconds }) => pcm[Math.round(startSeconds * 1000) + 100]!);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(1);
    expect(levels[0]).toBeLessThan(8192);
    expect(levels[3]).toBeGreaterThan(819);
    const tail = pcm[Math.round(segments[3]!.startSeconds * 1000) + 380]!;
    expect(Math.abs(tail * 2 - levels[3]!)).toBeLessThanOrEqual(1);
  });

  it('compensates short blends by voiced duration, ignoring padding and bounding the boost', async () => {
    const clips = [280, 280, 100, 600, 280].map((duration, i) => {
      const start = i === 1 ? 500 : 0;
      const data = new Float32Array(start + duration + 100);
      data.fill(0.125, start, start + duration);
      return recording([data]);
    });
    const { blob, segments } = joinReadingSamples(clips, {
      spellingPauses: [0.12, 0.28, 0.28, 0.28],
      blended: [false, true, true, true],
    });
    const pcm = new Int16Array(await blob.slice(44).arrayBuffer());
    const levels = segments.map(({ startSeconds }) => pcm[Math.round(startSeconds * 1000) + 50]!);
    expect(levels).toEqual([
      4096,
      Math.round(32767 * 0.125 * Math.sqrt(500 / 280)),
      Math.round(32767 * 0.125 * 10 ** (3 / 20)),
      4096,
      4096,
    ]);
  });

  it('limits boost and stereo peaks without raising noise-only clips', async () => {
    const speech = new Float32Array(400).fill(0.02);
    speech[100] = -0.8;
    const { blob, segments } = joinReadingSamples(
      [
        recording([speech, speech.map((x) => -x / 2)]),
        recording([new Float32Array(400).fill(0.006)]),
        recording([new Float32Array(400).fill(0.003)]),
        recording([new Float32Array(400)]),
      ],
      { spellingPauses: [0.12, 0.12, 0.28], blended: [true, true, true, true] },
    );
    const pcm = new Int16Array(await blob.slice(44).arrayBuffer());
    const at = (index: number) => (Math.round(segments[index]!.startSeconds * 1000) + 100) * 2;
    expect(pcm[at(0)]).toBe(Math.round(-0.94 * 32768));
    expect(pcm[at(0) + 1]).toBe(Math.round(0.47 * 32767));
    expect(pcm[at(1)]).toBe(Math.round(0.006 * 6 * 32767));
    expect(pcm[at(2)]).toBe(Math.round(0.003 * 32767));
    expect(pcm[at(3)]).toBe(0);
  });

  it('smooths hard clip edges even without removable padding', async () => {
    const result = joinReadingSamples([recording([paddedSpeech(0, 0)])], {
      spellingPauses: [],
    });
    const samples = new Int16Array(await result.blob.slice(44).arrayBuffer());
    expect(samples).toHaveLength(400);
    expect([...samples.slice(0, 3)]).toEqual([0, 1024, 2048]);
    expect([...samples.slice(-3)]).toEqual([2048, 1024, 0]);
  });
});

describe('DAILY-11 character pauses', () => {
  it('preserves every original sample and inserts exactly 400ms per boundary, with silence unhighlighted', async () => {
    const { spaceCharacterSamples } = await import('../../src/platform/audio/reading-word-audio');
    const original = Float32Array.from({ length: 1000 }, (_, i) => (i % 10) / 20);
    const result = spaceCharacterSamples(recording([original]), [
      { start: 0.1, end: 0.35 },
      { start: 0.4, end: 0.6 },
      { start: 0.65, end: 0.95 },
    ]);
    const samples = new Int16Array(await result.blob.slice(44).arrayBuffer());
    expect(samples.length).toBe(1800);
    const restored = [
      ...samples.slice(0, 400),
      ...samples.slice(800, 1050),
      ...samples.slice(1450),
    ];
    expect(restored).toEqual([...original].map((v) => Math.round(v * 32767)));
    expect([...samples.slice(400, 800), ...samples.slice(1050, 1450)].every((v) => v === 0)).toBe(
      true,
    );
    expect(result.segments[1]!.startSeconds).toBeCloseTo(0.8);
    expect(readingSegmentAt(result.segments, 0.6)).toBe(-1);
    expect(readingSegmentAt(result.segments, 0.85)).toBe(1);
  });
  it('rejects missing, out of bounds or coincident character onsets', async () => {
    const { spaceCharacterSamples } = await import('../../src/platform/audio/reading-word-audio');
    for (const spans of [
      [],
      [{ start: 0, end: 2 }],
      [
        { start: 0, end: 0.2 },
        { start: 0, end: 0.3 },
      ],
    ])
      expect(() => spaceCharacterSamples(recording([paddedSpeech()]), spans)).toThrow(
        'AUDIO_TIMELINE_INVALID',
      );
  });
});

describe('DAILY-14B pinyin onsets', () => {
  it('identifies the same problem sound across classroom, direct and spelling IDs', () => {
    expect(onsetCleanup({ kind: 'audio', id: 'audio-initial-p' })).toBe('attack');
    for (const id of ['daily-po1', 'daily-po2', 'spelling-po2', 'spelling-po5', 'audio-initial-p'])
      expect(onsetCleanup({ kind: 'daily-audio', id })).toBe('attack');
    expect(onsetCleanup({ kind: 'daily-audio', id: 'spelling-final-o2' })).toBe('rumble');
    expect(onsetCleanup({ kind: 'voice', id: 'daily-po2' })).toBeUndefined();
    expect(onsetCleanup({ kind: 'daily-audio', id: 'daily-a1' })).toBeUndefined();
  });

  it.each([0, 3200])(
    'suppresses a burst and rumble but retains aspiration and vowel after %i padding frames',
    async (padding) => {
      const rate = 24000;
      const input = new Float32Array(padding + rate / 2);
      const tone = (hz: number, i: number) => Math.sin((2 * Math.PI * hz * i) / rate);
      input[padding] = 0.12;
      for (let i = 1; i < rate / 2; i++)
        input[padding + i] =
          i < 3600 ? 0.06 * tone(40, i) + 0.014 * tone(2400, i) : 0.25 * tone(300, i);
      vi.stubGlobal(
        'OfflineAudioContext',
        class {
          async decodeAudioData() {
            return recording([input.slice()], rate);
          }
        },
      );
      const { blob } = await combineReadingAudio(
        [new Blob()],
        new AbortController().signal,
        undefined,
        ['attack'],
      );
      const pcm = new Int16Array(await blob.slice(44).arrayBuffer());
      expect(pcm.length).toBe(input.length);
      expect(Math.abs(pcm[padding]!) / 32768).toBeLessThan(0.02);
      const amplitude = (hz: number, start: number) => {
        let total = 0;
        for (let i = start; i < start + 1200; i++)
          total += (pcm[padding + i]! / 32768) * tone(hz, i);
        return total / 600;
      };
      expect(Math.abs(amplitude(40, 1800))).toBeLessThan(0.002);
      expect(amplitude(2400, 1800)).toBeCloseTo(0.014, 3);
      expect(amplitude(300, 6000)).toBeCloseTo(0.25, 2);
    },
  );
});
