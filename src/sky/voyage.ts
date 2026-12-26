import dialogue from '../../content/sky-dialogue.json';
import { ui } from '../../content/narration.json';
import { voice } from './course';

export const journeyMs = 3200;
export const opening = (Object.keys(dialogue) as (keyof typeof dialogue)[]).map((id) => ({
  clip: voice(id),
  text: ui[id].text,
  ...dialogue[id],
}));
export type Shot =
  | { kind: 'intro'; at: number; beat: number; spokenAt: number }
  | { kind: 'travel'; at: number; from: number };

// Every exit releases the waiting flight, including cancellation by a lease timeout.
export class Cutscene {
  private interrupt?: () => void;
  private done = false;
  end() {
    this.done = true;
    this.interrupt?.();
  }
  async wait(ms: number, narration?: Promise<void>) {
    if (this.done) return;
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<void>((resolve) => {
      this.interrupt = resolve;
      timer = setTimeout(resolve, ms);
    });
    // Keep captions timed even if the speaker fails; never trap the pilot on a missing callback.
    if (narration) await Promise.race([timeout, narration.catch(() => timeout)]);
    else await timeout;
    clearTimeout(timer!);
    this.interrupt = undefined;
  }
  get ended() {
    return this.done;
  }
}

const ease = (u: number, start: number, end: number) => {
  const x = Math.min(1, Math.max(0, (u - start) / (end - start)));
  return x * x * (3 - 2 * x);
};

// Camera-relative framing, in fractions of the viewport. The bank leads the
// turn, then unwinds before the camera catches up with the destination.
export function passage(ms: number, wide: boolean) {
  const u = Math.min(1, Math.max(0, ms / journeyMs));
  const takeoff = ease(u, 0, 0.43);
  const approach = ease(u, 0.38, 1);
  const bank = Math.sin(2 * Math.PI * u);
  return {
    u,
    bank,
    x: (wide ? 0.66 : 0.62) - (wide ? 0.3 : 0.36) * takeoff + (wide ? 0.14 : 0.24) * approach,
    y: 0.61 - 0.16 * takeoff + (wide ? 0.35 : 0.26) * approach,
    yaw: 2.38 - 2.64 * takeoff + 0.15 * approach,
    pitch: -0.13 + 0.52 * takeoff - 0.12 * approach,
    roll: -0.09 - 0.44 * bank,
    size: 0.186 - 0.084 * takeoff + 0.066 * approach,
    departure: ease(u, -0.14, 0.49),
    arrival: ease(u, 0.27, 0.95),
  };
}

export function greeting(
  shot: Extract<Shot, { kind: 'intro' }>,
  now: number,
  wide: boolean,
  reduce: boolean,
) {
  const sec = Math.max(0, now - shot.at) / 1000;
  const beat = opening[shot.beat]!;
  const elapsed = now - shot.spokenAt;
  // Mouth openings are derived from 40 ms RMS windows of the bundled recordings.
  const frame = Math.floor(elapsed / 40);
  const speech = (Number(beat.mouth[frame] ?? 0) + Number(beat.mouth[frame - 1] ?? 0)) / 18;
  const close = reduce ? 0 : ease(sec, 0, 1.45) - ease(sec, 2.3, 3.85);
  const reveal = reduce ? 0 : ease(sec, 2.3, 4.6) - ease(sec, 5.4, 7.3);
  const friend =
    shot.beat < 2 ? 0 : reduce ? 1 : ease(elapsed, 0, 950) - ease(elapsed, beat.ms - 850, beat.ms);
  return {
    speech: reduce ? undefined : speech,
    close,
    reveal,
    friend,
    x:
      (wide ? 0.665 : 0.5) -
      (wide ? 0.165 : 0) * close +
      0.09 * friend +
      (wide ? 0.06 : 0.16) * reveal,
    y: 0.54 + 0.085 * close + (wide ? 0.02 : 0.105) * reveal,
    size: 0.204 + (wide ? 0.06 : 0.098) * close - 0.052 * reveal - 0.012 * friend,
    yaw: 2.46 + 0.18 * close - 0.51 * reveal - 0.16 * friend,
  };
}
