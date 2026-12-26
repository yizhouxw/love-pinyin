import { Group, Vector3 } from 'three';
import { expect, it } from 'vitest';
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
