import { afterEach, expect, it, vi } from 'vitest';
import { Speaker } from '../../src/sky/ports';

afterEach(() => vi.unstubAllGlobals());

it('routes the cloud pass through native effects and stops it on skip', () => {
  const postMessage = vi.fn().mockResolvedValue(true);
  vi.stubGlobal('window', {
    __lovePinyinIOS: true,
    webkit: { messageHandlers: { learning: { postMessage } } },
  });
  const speaker = new Speaker();
  speaker.effect('cruise');
  speaker.stop();
  expect(postMessage.mock.calls).toEqual([
    [{ version: 1, operation: 'skyEffect', event: 'cruise' }],
    [{ version: 1, operation: 'skyStop' }],
  ]);
});

it('renders one quiet swell through the cloud bank and reuses its samples on replay', () => {
  const start = vi.fn(),
    stop = vi.fn();
  const createBuffer = vi.fn((_channels: number, length: number, sampleRate: number) => {
    const data = new Float32Array(length);
    return { sampleRate, getChannelData: () => data };
  });
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      createBuffer = createBuffer;
      createBufferSource() {
        return { connect: vi.fn(), start, stop };
      }
    },
  );
  const speaker = new Speaker();
  speaker.unlock();
  speaker.effect('cruise');
  speaker.stop();
  speaker.effect('cruise');
  expect(start).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(createBuffer).toHaveBeenCalledTimes(1);
  const { sampleRate, getChannelData } = createBuffer.mock.results[0]!.value;
  const data: Float32Array = getChannelData();
  expect(data.length / sampleRate).toBeCloseTo(3.15, 3);
  const rms = (t: number) => {
    const window = data.subarray(t * sampleRate, (t + 0.25) * sampleRate);
    return Math.sqrt(window.reduce((sum, x) => sum + x * x, 0) / window.length);
  };
  const near = rms(1.32);
  expect(near).toBeGreaterThan(0.01);
  expect(near).toBeLessThan(0.035);
  expect(Math.max(rms(0.6), rms(2.1))).toBeLessThan(near / 2);
  expect(Math.max(rms(0), rms(2.9))).toBeLessThan(near / 20);
});
