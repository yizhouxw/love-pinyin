import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { isles } from '../../src/sky/course';
import { makeIsland } from '../../src/sky/islands';

it('retains distinct village skylines at map scale within the mobile mesh budget', () => {
  const profiles = new Set<string>();
  const point = new Vector3();
  for (const [index, island] of isles.entries()) {
    const { root, animate } = makeIsland(island.theme, 0, index);
    animate(0);
    root.updateMatrixWorld();
    // Sample at thumbnail scale, ignoring cliff, waterfall and colour differences.
    const skyline = Array<number>(24).fill(0);
    let meshes = 0;
    root.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      meshes++;
      expect(mesh.geometry.index.array).toBeInstanceOf(Uint16Array);
      const vertices = mesh.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
        const column = Math.floor(point.x * 4 + 12);
        if (column >= 0 && column < skyline.length)
          skyline[column] = Math.max(skyline[column]!, Math.round(point.y * 4));
      }
    });
    expect(meshes).toBeLessThanOrEqual(4);
    expect(profiles.has(skyline.join(',')), island.name).toBe(false);
    profiles.add(skyline.join(','));
  }
});
