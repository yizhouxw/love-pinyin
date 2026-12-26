import { expect, it } from 'vitest';
import { Mesh, Sphere, Vector3 } from 'three';
import { makePilot } from '../../src/sky/models';

it('keeps both paws clear of the head through waves, banking and celebrations', () => {
  const { head, arms, animate, root } = makePilot();
  // Enclose the fingers, pads and fur together in elbow coordinates.
  const paws = arms.map(({ elbow, s }) => {
    const sphere = new Sphere();
    for (const mesh of elbow.children) {
      if (mesh instanceof Mesh) {
        mesh.geometry.computeBoundingSphere();
        sphere.union(mesh.geometry.boundingSphere);
      }
    }
    return { elbow, s, sphere };
  });
  const center = new Vector3(),
    vertex = new Vector3();
  let clearance = Infinity,
    high = -Infinity,
    low = Infinity;
  for (let i = 0; i <= 72; i++) {
    const progress = i / 72;
    for (const [dock, bank, burst] of [
      [true, 1, 1 - progress],
      [false, 1, 0],
      [false, -1, 0],
      [false, 1, 1 - progress],
      [false, -1, 1 - progress],
    ] as const) {
      animate(8 * progress, bank, burst, dock);
      root.updateMatrixWorld();
      for (const { elbow, s, sphere } of paws) {
        center.copy(sphere.center).applyMatrix4(elbow.matrixWorld);
        if (dock && s < 0) {
          high = Math.max(high, center.y);
          low = Math.min(low, center.y);
        }
        head.worldToLocal(center);
        let nearest = Infinity;
        for (const mesh of head.children) {
          if (!(mesh instanceof Mesh)) continue;
          const attr = mesh.geometry.getAttribute('position');
          for (let k = 0; k < attr.count; k++) {
            vertex.fromBufferAttribute(attr, k);
            nearest = Math.min(nearest, vertex.distanceToSquared(center));
          }
        }
        clearance = Math.min(clearance, Math.sqrt(nearest) * head.scale.x - sphere.radius);
      }
    }
  }
  expect(clearance).toBeGreaterThan(0.02);
  expect(high - low).toBeGreaterThan(0.06);
});
