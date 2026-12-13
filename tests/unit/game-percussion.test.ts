import { afterEach, expect, it, vi } from 'vitest';
import { GamePercussion } from '../../src/platform/audio/game-percussion';
afterEach(() => vi.unstubAllGlobals());
it('closing a drum context during resume never leaks a rejected browser promise', async () => {
  let contexts = 0;
  class InterruptedContext {
    currentTime = 0;
    destination = {};
    constructor() {
      contexts++;
    }
    resume() {
      return Promise.reject(new Error('InvalidStateError: Context is closed'));
    }
    close() {
      return Promise.reject(new Error('already closed'));
    }
    createOscillator() {
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
        start() {},
        stop() {},
        onended: null,
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
      };
    }
  }
  vi.stubGlobal('AudioContext', InterruptedContext);
  const drum = new GamePercussion();
  drum.hit();
  drum.close();
  drum.hit();
  drum.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(contexts).toBe(2);
});

function instrument() {
  const notes: {
    frequency: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }[] = [];
  const peaks: number[] = [];
  class Context {
    static instances: Context[] = [];
    currentTime = 7;
    state = 'running';
    destination = {};
    constructor() {
      Context.instances.push(this);
    }
    resume = vi.fn(async () => undefined);
    close = vi.fn(async () => undefined);
    createOscillator() {
      const oscillator = {
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect() {},
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      notes.push(oscillator);
      return oscillator;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime(value: number) {
            peaks.push(value);
          },
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    }
  }
  vi.stubGlobal('AudioContext', Context);
  return { drum: new GamePercussion(), notes, peaks, contexts: Context.instances };
}

it('keeps the downbeat soft and distinct, without layering repeated taps or leaking ended nodes', () => {
  const { drum, notes, peaks, contexts } = instrument();
  drum.beat(0, 1);
  drum.finish(1);
  expect(contexts).toHaveLength(0);
  drum.unlock();
  drum.beat(0, 1);
  drum.beat(1, 1);
  drum.hit();
  drum.hit(true);
  expect(peaks[0]).toBeGreaterThan(peaks[1]!);
  expect(peaks[0]).toBeLessThan(peaks[2]!);
  expect(notes[0]!.disconnect).toHaveBeenCalledOnce();
  expect(notes[2]!.disconnect).toHaveBeenCalledOnce();
  notes[1]!.onended!();
  drum.close();
  for (const note of notes) expect(note.disconnect).toHaveBeenCalledOnce();
  expect(contexts[0]!.close).toHaveBeenCalledOnce();
});

it('schedules a short rising phrase on the audio clock and cancels even its future notes', () => {
  const { drum, notes, contexts } = instrument();
  drum.unlock();
  drum.finish(2);
  expect(notes.map((n) => n.start.mock.calls[0]![0])).toEqual([7, 7.12, 7.24]);
  expect(notes[2]!.stop.mock.calls[0]![0]).toBeLessThanOrEqual(7.5);
  const pitches = notes.map((n) => n.frequency.setValueAtTime.mock.calls[0]![0]);
  expect(pitches[0]).toBeLessThan(pitches[1]);
  expect(pitches[1]).toBeLessThan(pitches[2]);
  drum.stop();
  for (const note of notes) {
    expect(note.stop).toHaveBeenLastCalledWith();
    expect(note.disconnect).toHaveBeenCalledOnce();
  }
  drum.finish(5);
  expect(contexts).toHaveLength(1);
  expect(notes[3]!.frequency.setValueAtTime.mock.calls[0]![0]).not.toBe(pitches[0]);
  drum.setMuted(true);
  drum.hit();
  drum.beat(1, 1);
  drum.finish(1);
  expect(notes).toHaveLength(6);
  expect(notes[5]!.disconnect).toHaveBeenCalledOnce();
  drum.setMuted(false);
  drum.beat(1, 1);
  expect(notes).toHaveLength(7);
  drum.close();
});

it('does not queue sounds while suspended or require Web Audio support', () => {
  const { drum, notes, contexts } = instrument();
  drum.unlock();
  contexts[0]!.state = 'suspended';
  drum.beat(0, 1);
  drum.hit();
  drum.finish(1);
  expect(notes).toHaveLength(0);
  drum.close();
  vi.stubGlobal('AudioContext', undefined);
  drum.unlock();
  drum.hit();
  drum.beat(0, 1);
  drum.finish(1);
  drum.close();
  expect(contexts).toHaveLength(1);
});
