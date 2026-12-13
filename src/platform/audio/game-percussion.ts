import { onPlaybackInterruption } from './interruption';

type Part = 'pulse' | 'tap' | 'cadence';
type Note = { part: Part; oscillator: OscillatorNode; gain: GainNode };

// The six stages move up through a pentatonic scale, from E3 to E4.
const roots = [164.81, 196, 220, 261.63, 293.66, 329.63];
const root = (level: number) => roots[level - 1] ?? roots[0]!;

/** Short local cues. The scene owns the beat clock, so no timers run behind a pause. */
export class GamePercussion {
  private context: AudioContext | null = null;
  private readonly notes = new Set<Note>();
  private unsubscribe?: () => void;
  private muted = false;

  /** Call in the user gesture that starts/resumes play. Never queue beats while suspended. */
  unlock() {
    if (this.muted || typeof AudioContext === 'undefined' || globalThis.document?.hidden) return;
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = new AudioContext();
        if (typeof document !== 'undefined')
          this.unsubscribe ??= onPlaybackInterruption(() => this.stop());
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
    } catch {
      // Device policy may prevent Web Audio even after a gesture.
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  hit(rim = false) {
    this.unlock();
    this.cancel('tap');
    this.note('tap', rim ? 480 : 160, rim ? 0.08 : 0.13, 0.16, 0, 50);
  }

  beat(index: number, level: number) {
    this.cancel('pulse');
    const accent = index % 4 === 0;
    const pitch = root(level) * (accent ? 1 : index % 2 === 0 ? 1.5 : 2);
    this.note('pulse', pitch, accent ? 0.042 : 0.024, accent ? 0.14 : 0.09, 0, pitch * 0.9);
  }

  finish(level: number) {
    this.stop();
    // Schedule the phrase on the audio clock. The last note ends after 460 ms.
    for (const [i, interval] of [1.25, 1.5, 2].entries())
      this.note('cadence', root(level) * interval, 0.07, i === 2 ? 0.22 : 0.15, i * 0.12);
  }

  private note(
    part: Part,
    pitch: number,
    volume: number,
    duration: number,
    delay: number,
    endPitch = pitch,
  ) {
    const ctx = this.context;
    if (this.muted || ctx?.state !== 'running' || globalThis.document?.hidden) return;
    try {
      const start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const note = { part, oscillator, gain };
      this.notes.add(note);
      oscillator.onended = () => this.release(note);
      oscillator.frequency.setValueAtTime(pitch, start);
      oscillator.frequency.exponentialRampToValueAtTime(endPitch, start + duration * 0.75);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
    } catch {
      // An interrupted or closed device must never change an answer.
      this.stop();
    }
  }

  private release(note: Note) {
    this.notes.delete(note);
    note.oscillator.onended = null;
    note.oscillator.disconnect();
    note.gain.disconnect();
  }

  private cancel(part?: Part) {
    for (const note of this.notes) {
      if (part && note.part !== part) continue;
      this.release(note);
      try {
        note.oscillator.stop();
      } catch {
        // A device interruption can end a note before start().
      }
    }
  }

  stop() {
    this.cancel();
  }

  close() {
    this.stop();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
    }
  }
}
