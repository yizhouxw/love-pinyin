import { Group, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { SkyWorld } from '../../src/sky/world';
import { Fleece } from '../../src/sky/fleece';
import { cumulus } from '../../src/sky/atmosphere';

it('anchors every tapered strand on its animated ellipsoid and grows out along the surface normal', () => {
  const head = new Group();
  const coat = new Fleece()
    .oval(
      0xffbd54,
      128,
      0.04,
      [0.1, 0.4, -0.13],
      [0.39, 0.21, 0.25],
      [0.43, 0.21, 0.36],
      -0.57,
      0.22,
    )
    .attach(head);
  const { position, normal, strand, blade } = coat.geometry.attributes;
  expect(position!.count).toBe(128 * 3);
  for (let i = 0; i < position!.count; i += 3) {
    const root = new Vector3().fromBufferAttribute(position!, i);
    const tip = new Vector3().fromBufferAttribute(strand!, i);
    const n = new Vector3().fromBufferAttribute(normal!, i);
    expect(n.dot(tip)).toBeGreaterThan(0);
    expect(blade!.getX(i)).toBe(-blade!.getX(i + 1));
    expect(blade!.getX(i + 2)).toBe(0);
    const point = coat.localToWorld(root.clone());
    head.rotation.y = 1.2;
    expect(coat.localToWorld(root.clone()).distanceTo(point)).toBeGreaterThan(0);
    head.rotation.y = 0;
  }
});

it('stores depth and self-shadowing in the same cloud volume and fades out at box boundaries', () => {
  const bank = cumulus(1023);
  const { width, height, depth, data } = bank.image;
  let filled = 0,
    lit = 0,
    shadow = 0,
    outside = 0;
  for (let z = 0, i = 0; z < depth; z++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++, i += 2) {
        const density = data![i]!,
          sunlight = data![i + 1]!;
        if (!x || !y || !z || x === width - 1 || y === height - 1 || z === depth - 1)
          outside += density;
        if (density > 180) {
          filled++;
          if (sunlight > density * 0.7) lit++;
          if (sunlight < density * 0.4) shadow++;
        }
      }
  expect(outside).toBe(0);
  expect(filled).toBeGreaterThan(1000);
  expect(lit).toBeGreaterThan(0);
  expect(shadow).toBeGreaterThan(0);
  bank.dispose();
});

it('keeps taps made between control mount and the first frame, and resets them on the next target', () => {
  const scene = { view: 'glide', step: 4, ring: 0, tone: 0 };
  // Exercise the real input/frame transition without constructing WebGL in Node.
  const world = Object.assign(Object.create(SkyWorld.prototype), {
    state: () => scene,
    lastView: 'hunt',
    lastStep: 4,
    lastRing: -1,
  });
  world.fly();
  world.syncNavigation(scene);
  expect(world.goal).toBe(1);
  scene.step++;
  world.syncNavigation(scene);
  expect(world.goal).toBe(0);
  scene.view = 'rings';
  world.guide();
  world.syncNavigation(scene);
  expect(world.following).toBe(true);
  scene.ring++;
  world.syncNavigation(scene);
  expect(world.following).toBe(false);
  scene.ring++;
  world.guide();
  world.syncNavigation(scene);
  expect(world.following).toBe(true);
});

it('keeps the pilot in view and returns to level flight at the end of the camera turn', async () => {
  const { passage, journeyMs, greeting, opening } = await import('../../src/sky/voyage');
  for (const wide of [true, false]) {
    const frames = Array.from({ length: 201 }, (_, i) => passage((journeyMs * i) / 200, wide));
    expect(frames[0]!.yaw).toBeGreaterThan(2);
    expect(frames.at(-1)!.arrival).toBe(1);
    expect(frames.at(-1)!.bank).toBeCloseTo(0);
    for (const [i, f] of frames.entries()) {
      expect(Math.abs(f.x - 0.5)).toBeLessThan(0.3);
      expect(Math.abs(f.y - 0.5)).toBeLessThan(0.33);
      if (i) expect(Math.abs(f.yaw - frames[i - 1]!.yaw)).toBeLessThan(0.05);
    }
    for (const [beat, line] of opening.entries()) {
      const shot = { kind: 'intro' as const, at: 0, beat, spokenAt: 500 };
      expect(greeting(shot, 0, wide, true)).toEqual(greeting(shot, line.ms, wide, true));
      expect(line.mouth).toHaveLength(Math.ceil(line.ms / 40));
      expect(greeting(shot, line.ms + 600, wide, false).speech).toBe(0);
    }
  }
});
