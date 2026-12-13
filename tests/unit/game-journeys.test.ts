import { describe, expect, it } from 'vitest';
import {
  dock,
  fireBeam,
  jump,
  jumpCue,
  planet,
  playgrounds,
  rhythmBeat,
  rhythmNote,
  riverLayout,
  sailToDock,
  separation,
  startPlayground,
  stepPlayground,
  type PlaygroundConfig,
  type PlaygroundState,
} from '../../src/domain/playgrounds';

function travel(start: PlaygroundState, config: PlaygroundConfig, frames: number, dt = 0.04) {
  let s = start;
  for (let i = 0; i < frames && s.hit === null; i++) s = stepPlayground(s, dt, config);
  return s;
}

const routes = Array.from({ length: 18 }, (_, i) => ({
  level: 1 + Math.floor(i / 3),
  chapter: i % 3,
}));
const defaults = { count: 4, speed: 1, assist: false };

describe('PLAY-05 to PLAY-08 chapter journeys', () => {
  it('allows an actual jump during each signalled window, even after passing a log', () => {
    for (const speed of [0.85, 1.35, 1.8, 2.16, 3.024])
      for (const assist of [true, false]) {
        const config = { ...defaults, speed, assist, scene: 'runner' as const };
        let s = { ...startPlayground(), y: playgrounds.runner.ground };
        let cues = 0;
        while (s.distance < 430) {
          s = stepPlayground(s, 0.04, config);
          if (!jumpCue(s, speed, 4)) continue;
          cues++;
          expect(travel(jump(s), config, 30).hit, [speed, assist, s.distance].join('/')).toBe(0);
        }
        expect(cues).toBeGreaterThan(0);
      }
  });
  it('keeps all ducks and docks reachable as the chapter changes', () => {
    const maps = new Set<string>();
    for (const course of routes) {
      const river = riverLayout(course);
      maps.add(JSON.stringify(river.rocks));
      for (const duck of river.ducklings)
        for (const rock of river.rocks)
          expect(separation(duck, rock)).toBeGreaterThan(rock.radius + playgrounds.boat.hullRadius);
      for (const count of [2, 3, 4])
        for (let i = 0; i < count; i++) {
          const from = { ...startPlayground(), x: river.launchX };
          const config = { ...defaults, ...course, count, scene: 'boat' as const };
          const trip = sailToDock(from, i, count, config);
          for (const speed of [0.85, 3.024]) {
            const s = travel(trip, { ...config, speed }, 200);
            expect(s.hit).toBe(i);
            expect(s.misses).toBe(0);
            expect(separation(s, dock(i, count))).toBeLessThan(28);
            expect(s.collected.length).toBeGreaterThanOrEqual(1);
          }
        }
    }
    expect(maps.size).toBe(18);
  });
  it('the beat and the right pad meet at the same instant on every cycle', () => {
    const { drum } = playgrounds;
    for (let i = 0; i < 4; i++)
      for (let cycle = 0; cycle < 3; cycle++) {
        const t = (drum.strikeY + 40 + cycle * drum.cycle - i * drum.spacing) / drum.noteSpeed;
        expect(rhythmNote(t, i)).toBeCloseTo(drum.strikeY);
        const next = rhythmBeat(t + 0.0001);
        expect(next.lane).toBe(i);
        expect(next.beat).toBe(rhythmBeat(t - 0.0001).beat + 1);
      }
  });
  it('moving stations remain hittable by a fixed-lane tap across all orbits and frame rates', () => {
    for (const course of routes)
      for (const count of [2, 3, 4])
        for (let i = 0; i < count; i++) {
          const config = {
            ...defaults,
            ...course,
            count,
            difficulty: 'challenge' as const,
            scene: 'space' as const,
          };
          const { x } = planet(i, count, config);
          for (const time of [0, 1, 3, 6, 11])
            for (const y of [180, 370])
              for (const dt of [0.04, 1 / 60]) {
                const s = fireBeam({ ...startPlayground(), x, y, time });
                expect(travel(s, config, 45, dt).hit).toBe(i);
              }
        }
  });
});
