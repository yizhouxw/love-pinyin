import playback from '../../../content/playback.json';
import type { SpellingClip } from '../../domain/pinyin-spelling';

const settings = playback.reading.onsetCleanup;
export type OnsetCleanup = 'attack' | 'rumble' | undefined;

export function onsetCleanup({ kind, id }: SpellingClip): OnsetCleanup {
  if (kind === 'voice') return;
  const key = id.replace(/^(?:daily|spelling)-/, '');
  if (settings.softenAttack.includes(key)) return 'attack';
  if (settings.rumble.includes(key)) return 'rumble';
}

// Run a second-order Butterworth high-pass in both directions to avoid shifting the onset.
function removeRumble(samples: Float32Array, rate: number) {
  const k = Math.tan((Math.PI * settings.highPassHz) / rate);
  const a = 1 / (1 + Math.SQRT2 * k + k * k);
  const b = 2 * (k * k - 1) * a;
  const c = (1 - Math.SQRT2 * k + k * k) * a;
  for (const direction of [1, -1]) {
    let p = 0,
      q = 0;
    for (
      let i = direction === 1 ? 0 : samples.length - 1;
      i >= 0 && i < samples.length;
      i += direction
    ) {
      const input = samples[i]! * a;
      const output = input + p;
      p = -2 * input - b * output + q;
      q = input - c * output;
      samples[i] = output;
    }
  }
}

/** Only the current decode is mutable. Keep the original encoded cache and timing intact. */
export function cleanPinyinOnset(buffer: AudioBuffer, mode: NonNullable<OnsetCleanup>) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  for (const channel of channels) removeRumble(channel, buffer.sampleRate);
  if (mode !== 'attack') return;
  // Align the short ramp with the burst, independent of MP3 padding. Keep aspiration audible.
  const frames = Math.round(settings.attackSeconds * buffer.sampleRate);
  let first = 0;
  while (
    first < buffer.length &&
    !channels.some((channel) => Math.abs(channel[first]!) >= settings.attackThreshold)
  )
    first++;
  if (first === buffer.length) return;
  const start = Math.max(0, first - Math.round(frames / 8));
  for (let i = 0; i < Math.min(start + frames, buffer.length); i++) {
    const gain = Math.max(0, (i - start) / frames);
    for (const channel of channels) channel[i] = channel[i]! * gain;
  }
}
