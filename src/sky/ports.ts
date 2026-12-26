import { nativeOperation } from '../platform/ios-app';
import { decodeSave, type Logbook } from './course';

export type Clock = {
  sessionMinutes: number;
  dailyMinutes: number;
  reason: string | null;
  leaseSeconds: number;
  remainingSeconds: number;
};
type Snapshot = { revision: number; save: string };
export interface FlightPort {
  load(): Promise<Logbook>;
  setStart(level: number): Promise<Logbook>;
  save(book: Logbook): Promise<void>;
  clock(running: boolean): Promise<Clock>;
  limits(session: number, daily: number): Promise<void>;
  backup(restore: boolean): Promise<string>;
}

export function iosPort(): FlightPort {
  let revision = 0;
  const request = <T>(method: string, path: string, body: object = {}) =>
    nativeOperation<T>('classroom', { method, path, payload: JSON.stringify(body) });
  return {
    async load() {
      const snapshot = await request<Snapshot>('GET', '/sky');
      revision = snapshot.revision;
      return decodeSave(snapshot.save);
    },
    async setStart(level) {
      const snapshot = await request<Snapshot>('PUT', '/household/sky-start', { revision, level });
      const book = decodeSave(snapshot.save);
      revision = snapshot.revision;
      return book;
    },
    async save(book) {
      const snapshot = await request<Snapshot>('PUT', '/sky', {
        revision,
        save: JSON.stringify(book),
      });
      revision = snapshot.revision;
    },
    clock(running) {
      return request<Clock>('POST', running ? '/games/heartbeat' : '/games/pause');
    },
    async limits(session, daily) {
      await request('PUT', '/household/game-limits', {
        gameSessionMinutes: session,
        gameDailyMinutes: daily,
      });
    },
    async backup(restore) {
      const { state } = await nativeOperation<{ state: string }>(
        restore ? 'backupImport' : 'backupExport',
      );
      return state;
    },
  };
}

export interface FlightSound {
  unlock(): void;
  play(clips: string[]): Promise<void>;
  stop(): void;
  effect(event: 'pickup' | 'start' | 'win' | 'wind' | 'cruise'): void;
}
export class Speaker implements FlightSound {
  private readonly ios =
    typeof window !== 'undefined' &&
    (window as Window & { __lovePinyinIOS?: boolean }).__lovePinyinIOS === true;
  private context?: AudioContext;
  private current = new Set<AudioBufferSourceNode | OscillatorNode>();
  private cache = new Map<string, AudioBuffer>();
  private generation = 0;
  unlock() {
    if (this.ios) return;
    this.context ??= new AudioContext();
    if (this.context.state !== 'running') void this.context.resume();
  }
  stop() {
    this.generation++;
    if (this.ios) {
      void nativeOperation('skyStop').catch(() => {});
      return;
    }
    for (const source of this.current) source.stop();
    this.current.clear();
  }
  async play(clips: string[]) {
    if (this.ios) {
      // skyPlay replaces speech only. Keep the takeoff effect under the first prompt.
      const token = ++this.generation;
      for (const clip of clips) {
        const done = await nativeOperation<boolean>('skyPlay', { clip });
        if (token !== this.generation) return;
        if (done !== true) throw new Error('Audio unavailable');
      }
      return;
    }
    this.stop();
    this.unlock();
    const token = this.generation;
    const ctx = this.context!;
    for (const clip of clips) {
      let buffer = this.cache.get(clip);
      if (!buffer) {
        const response = await fetch('/api/v1/' + clip);
        if (!response.ok) throw new Error('Audio unavailable');
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        this.cache.set(clip, buffer);
        if (this.cache.size > 26) this.cache.delete(this.cache.keys().next().value!);
      }
      if (this.generation !== token) return;
      if (ctx.state !== 'running') throw new Error('Audio interrupted');
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      this.current.add(source);
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(
          () => {
            source.stop();
            reject(new Error('Audio interrupted'));
          },
          buffer.duration * 1000 + 2000,
        );
        source.onended = () => {
          window.clearTimeout(timer);
          this.current.delete(source);
          resolve();
        };
        source.start();
      });
      if (this.generation !== token) return;
    }
  }
  effect(event: 'pickup' | 'start' | 'win' | 'wind' | 'cruise') {
    if (this.ios) {
      void nativeOperation('skyEffect', { event }).catch(() => {});
      return;
    }
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return;
    if (event === 'cruise') {
      // Match SkyAudio.tone: the air gets brighter and closer at the cloud bank.
      let air = this.cache.get('effect/cruise');
      if (!air) {
        const rate = 22050;
        air = ctx.createBuffer(1, Math.floor(rate * 3.15), rate);
        const samples = air.getChannelData(0);
        let seed = 5175,
          fast = 0,
          body = 0,
          low = 0;
        for (let i = 0; i < samples.length; i++) {
          const u = i / (samples.length - 1);
          const distance = (u - 0.46) * 9;
          const near = 1 / (1 + distance * distance);
          const fade = 4 * u * (1 - u);
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const noise = seed / 0x80000000 - 1;
          fast += (0.12 + 0.19 * near) * (noise - fast);
          body += (0.23 + 0.25 * near) * (fast - body);
          low += 0.034 * (body - low);
          samples[i] = (body - low) * 0.12 * fade * fade * (0.36 + 0.64 * near);
        }
        this.cache.set('effect/cruise', air);
      }
      const source = ctx.createBufferSource();
      source.buffer = air;
      source.connect(ctx.destination);
      this.current.add(source);
      source.onended = () => {
        this.current.delete(source);
      };
      source.start();
      return;
    }
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime;
    const [low, high, seconds] = (
      {
        pickup: [870, 1430, 0.093],
        start: [90, 320, 0.54],
        win: [450, 1100, 0.32],
        wind: [145, 45, 0.24],
      } as const
    )[event];
    osc.frequency.setValueAtTime(low, t);
    osc.frequency.exponentialRampToValueAtTime(high, t + seconds);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.047, t + 0.017);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(ctx.destination);
    this.current.add(osc);
    osc.onended = () => {
      this.current.delete(osc);
    };
    osc.start();
    osc.stop(t + seconds);
  }
}

export interface SkyPreferences {
  read(key: 'introduced' | 'guidance'): boolean;
  write(key: 'introduced' | 'guidance', enabled: boolean): void;
  reducedMotion(): boolean;
}

export const skyPreferences: SkyPreferences = {
  read(key) {
    try {
      const value = localStorage.getItem('love-pinyin.sky.' + key);
      return key === 'guidance' ? value !== 'off' : value === 'on';
    } catch {
      return key === 'guidance';
    }
  },
  write(key, enabled) {
    try {
      localStorage.setItem('love-pinyin.sky.' + key, enabled ? 'on' : 'off');
    } catch {
      // Preferences remain usable for the session even if storage is unavailable.
    }
  },
  reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
};
