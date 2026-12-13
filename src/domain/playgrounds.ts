import data from '../../content/game-playgrounds.json';
export type Playground = 'runner' | 'boat' | 'drum' | 'space';
export type Point = { x: number; y: number };
export type PlaygroundConfig = {
  scene: Playground;
  count: number;
  speed: number;
  assist: boolean;
  interactive?: boolean;
  level?: number;
  chapter?: number;
  difficulty?: 'gentle' | 'steady' | 'challenge';
};
export type PlaygroundState = {
  x: number;
  y: number;
  vy: number;
  distance: number;
  time: number;
  hit: number | null;
  misses: number;
  collected: number[];
  flash: number;
  timing: 'early' | 'late' | null;
  destination: Point | null;
  route: Point[];
  chosen: number | null;
  jumping: boolean;
  shot: { x: number; y: number; vx: number; vy: number } | null;
};
export const playgrounds = data;
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export const separation = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function startPlayground(): PlaygroundState {
  return {
    x: 240,
    y: 350,
    vy: 0,
    distance: 0,
    time: 0,
    hit: null,
    misses: 0,
    collected: [],
    flash: 0,
    timing: null,
    destination: null,
    route: [],
    chosen: null,
    jumping: false,
    shot: null,
  };
}
export function dock(index: number, count: number): Point {
  return { x: 60 + (index * 360) / Math.max(1, count - 1), y: 78 };
}
type Course = Pick<PlaygroundConfig, 'level' | 'chapter' | 'difficulty'>;

// A fixed lane centre for tap/keyboard alignment, with the same orbit for art and collision.
export function planet(index: number, count: number, course: Course = {}, time?: number): Point {
  const { level = 1, chapter = 0, difficulty = 'gentle' } = course;
  const orbit = data.space.orbitHeights[(level - 1 + chapter) % data.space.orbitHeights.length]!;
  const centre = { x: dock(index, count).x, y: orbit[index % 2]! };
  if (time === undefined) return centre;
  const phase = time * (0.85 + level * 0.1) + index * 2 + chapter;
  return {
    x: centre.x + Math.sin(phase) * data.space.drift[difficulty],
    y: centre.y + Math.cos(phase * 1.3) * (6 + level),
  };
}

const channels = [data.boat, ...data.boat.channels];
const waterways = Array.from({ length: 6 }, (_, level) =>
  Array.from({ length: 3 }, (_, chapter) => {
    const channel = channels[(level + chapter) % channels.length]!;
    const offset = (level % 3) * 9;
    const place = <T extends Point>(p: T) => ({
      ...p,
      x: (level < 3 ? p.x : 480 - p.x) + offset,
    });
    return {
      rocks: channel.rocks.map(place),
      ducklings: channel.ducklings.map(place),
      launchX: data.boat.launch[(chapter + level) % data.boat.launch.length]!,
    };
  }),
);
export function riverLayout({ level = 1, chapter = 0 }: Course = {}) {
  return waterways[level - 1]?.[chapter] ?? waterways[0]![0]!;
}

export function jumpCue(state: PlaygroundState, speed: number, count: number) {
  if (state.y < data.runner.ground || state.hit !== null) return false;
  const dx = tree(state, count).x - 110;
  // Reserve room on both sides of the arc for a touch and a slower frame.
  const velocity = speed * data.runner.speed;
  return dx >= velocity * 0.2 && dx <= velocity * 0.62;
}
export function tree(state: PlaygroundState, count: number) {
  const step = data.runner.treeSpacing;
  const ordinal = Math.max(0, Math.ceil((state.distance - data.runner.firstTree + 10) / step));
  return {
    index: ordinal % count,
    x: data.runner.firstTree + ordinal * step - state.distance,
    ordinal,
  };
}
export function jump(state: PlaygroundState): PlaygroundState {
  return state.y >= data.runner.ground
    ? { ...state, y: data.runner.ground, vy: -data.runner.jump, jumping: true }
    : state;
}
export function sail(state: PlaygroundState, point: Point): PlaygroundState {
  return {
    ...state,
    destination: { x: clamp(point.x, 25, 455), y: clamp(point.y, 55, 365) },
    route: [],
    chosen: null,
  };
}
/** Shortest safe route through a small visibility graph around circular reefs. */
export function boatRoute(from: Point, target: Point, reefs = data.boat.rocks): Point[] {
  const nodes: Point[] = [
    from,
    target,
    ...reefs.flatMap((reef) =>
      Array.from({ length: 12 }, (_, i) => ({
        x: reef.x + Math.cos((i * Math.PI) / 6) * (reef.radius + 25),
        y: reef.y + Math.sin((i * Math.PI) / 6) * (reef.radius + 25),
      })),
    ),
  ];
  const clear = (a: Point, b: Point) =>
    reefs.every((reef) => {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const t = clamp(((reef.x - a.x) * dx + (reef.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return (
        separation(reef, { x: a.x + t * dx, y: a.y + t * dy }) >= reef.radius + data.boat.hullRadius
      );
    });
  const distance = nodes.map(() => Infinity),
    previous = nodes.map(() => -1),
    visited = new Set<number>();
  distance[0] = 0;
  for (let step = 0; step < nodes.length; step++) {
    let at = -1;
    for (let i = 0; i < nodes.length; i++)
      if (!visited.has(i) && (at < 0 || distance[i]! < distance[at]!)) at = i;
    if (at < 0 || !Number.isFinite(distance[at])) break;
    if (at === 1) break;
    visited.add(at);
    for (let i = 1; i < nodes.length; i++) {
      if (visited.has(i) || !clear(nodes[at]!, nodes[i]!)) continue;
      const cost = distance[at]! + separation(nodes[at]!, nodes[i]!);
      if (cost < distance[i]!) {
        distance[i] = cost;
        previous[i] = at;
      }
    }
  }
  if (previous[1] === -1) return [];
  const result: Point[] = [];
  for (let at = 1; at !== 0; at = previous[at]!) result.unshift(nodes[at]!);
  return result;
}
export function sailToDock(
  state: PlaygroundState,
  index: number,
  count: number,
  course: Course = {},
): PlaygroundState {
  const { rocks, ducklings } = riverLayout(course);
  const target = dock(index, count);
  let route = boatRoute(state, target, rocks);
  // Take a nearby passenger on the way upstream. Never backtrack or require a rescue.
  if (!state.collected.length && state.y > 300) {
    const length = (path: Point[]) =>
      path.reduce((d, p, i) => d + separation(p, path[i - 1] ?? state), 0);
    let best = length(route) + 100;
    for (const duck of ducklings) {
      const first = boatRoute(state, duck, rocks);
      const last = boatRoute(duck, target, rocks);
      const path = [...first, ...last];
      if (first.length && last.length && length(path) < best) {
        route = path;
        best = length(path);
      }
    }
  }
  return { ...state, destination: route[0] ?? null, route: route.slice(1), chosen: index };
}
export function stepPlayground(
  prior: PlaygroundState,
  elapsed: number,
  c: PlaygroundConfig,
): PlaygroundState {
  const dt = clamp(elapsed, 0, 0.04);
  if (prior.hit !== null && c.interactive !== false) return prior;
  const s = {
    ...prior,
    time: prior.time + dt * (c.scene === 'drum' ? c.speed : 1),
    flash: Math.max(0, prior.flash - dt),
  };
  if (c.scene === 'runner') {
    const nextTree = tree(s, c.count);
    const approach = c.assist && s.y >= data.runner.ground && nextTree.x < 220 && nextTree.x > 60;
    s.distance += data.runner.speed * c.speed * dt * (approach ? data.runner.assistSpeedFactor : 1);
    s.vy += data.runner.gravity * dt;
    s.y = Math.min(data.runner.ground, s.y + s.vy * dt);
    if (s.y >= data.runner.ground) {
      s.vy = 0;
      s.jumping = false;
    }
    const fruit = tree(s, c.count);
    if (s.jumping && Math.abs(fruit.x - 110) < 32 && s.y < 280) s.hit = fruit.index;
    const logX = fruit.x - 120;
    if (
      c.interactive !== false &&
      Math.abs(logX - 110) < 22 &&
      !s.jumping &&
      s.y > 306 &&
      s.flash === 0
    ) {
      s.misses++;
      s.flash = 0.8;
      s.vy = -95;
      s.jumping = false;
    }
  }
  if (c.scene === 'boat' && s.destination) {
    const { rocks, ducklings } = riverLayout(c);
    const delta = { x: s.destination.x - s.x, y: s.destination.y - s.y },
      distance = Math.hypot(delta.x, delta.y);
    const step = Math.min(distance, data.boat.speed * c.speed * dt);
    const next = {
      x: s.x + (distance ? (delta.x / distance) * step : 0),
      y: s.y + (distance ? (delta.y / distance) * step : 0),
    };
    if (rocks.some((r) => separation(next, r) < r.radius + data.boat.hullRadius)) {
      s.destination = null;
      s.route = [];
      s.misses++;
      s.flash = 0.7;
    } else {
      s.x = next.x;
      s.y = next.y;
      if (step === distance) {
        s.destination = s.route[0] ?? null;
        s.route = s.route.slice(1);
      }
    }
    ducklings.forEach((duck, i) => {
      if (!s.collected.includes(i) && separation(s, duck) < 30) s.collected = [...s.collected, i];
    });
    for (let i = 0; i < c.count; i++)
      if (
        (s.chosen === i ||
          (s.chosen === null && separation(prior.destination!, dock(i, c.count)) < 28)) &&
        separation(s, dock(i, c.count)) < 28
      )
        s.hit = i;
  }
  if (c.scene === 'space' && s.shot) {
    const beam = { ...s.shot, y: s.shot.y - data.space.beamSpeed * dt };
    s.shot = beam.y < -20 ? null : beam;
    if (!s.shot) s.flash = 0.7;
    for (let i = 0; i < c.count; i++) {
      if (separation(beam, planet(i, c.count, c, s.time)) < 32) s.hit = i;
    }
  }
  if (c.interactive === false) s.hit = prior.hit;
  return s;
}

/** Straight light beam originates at the controlled aircraft. */
export function fireBeam(s: PlaygroundState): PlaygroundState {
  return s.shot ? s : { ...s, shot: { x: s.x, y: s.y - 25, vx: 0, vy: -data.space.beamSpeed } };
}
export function rhythmNote(time: number, index: number) {
  return ((time * data.drum.noteSpeed + index * data.drum.spacing) % data.drum.cycle) - 40;
}

// A beat occurs exactly as a note centre crosses the line. Unoccupied lanes are rests.
export function rhythmBeat(time: number) {
  const { noteSpeed, spacing, cycle, strikeY } = data.drum;
  const beat = Math.floor((time * noteSpeed + cycle - 40 - strikeY) / spacing);
  const steps = cycle / spacing;
  return { beat, lane: (steps - (beat % steps)) % steps };
}
