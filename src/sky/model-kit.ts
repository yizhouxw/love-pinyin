import * as T from 'three';

export type Point = [number, number, number];
const up = new T.Vector3(0, 1, 0);
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Bake local transforms and paint into one indexed mesh for each moving part.
export class Parts {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  add(g: T.BufferGeometry, paint: number, x = 0, y = 0, z = 0) {
    const color = new T.Color(paint);
    const { position: p, normal: n } = g.attributes;
    if (!p || !n) throw new Error('Missing model vertices');
    const start = this.positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colors.push(color.r, color.g, color.b);
    }
    const ix = g.index;
    for (let i = 0; i < (ix?.count ?? p.count); i++)
      this.indices.push(start + (ix ? ix.getX(i) : i));
    g.dispose();
  }
  oval(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
    rx = 0,
    res = 12,
  ) {
    this.add(
      new T.SphereGeometry(1, res, Math.max(6, (res * 0.625) | 0))
        .scale(w, h, d)
        .rotateZ(rz)
        .rotateX(rx)
        .rotateY(ry),
      c,
      x,
      y,
      z,
    );
  }
  rod(c: number, start: Point, end: Point, r: number, r2 = r) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end);
    const g = new T.CylinderGeometry(r2, r, a.distanceTo(b), r > 0.05 ? 20 : 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()));
    const mid = a.lerp(b, 0.5);
    this.add(g, c, mid.x, mid.y, mid.z);
  }
  path(c: number, r: number, points: Point[], closed = false) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      closed,
    );
    this.add(new T.TubeGeometry(curve, Math.max(8, points.length * 2), r, 6, closed), c);
  }
  // Cross sections along X for airfoils, Z for the tapered fuselage. Paint starts at each station.
  hull(rows: [number, number, number, number][], y: number, z: number, wing = false) {
    const count = wing ? 16 : 32;
    const vertices: number[] = [],
      indices: number[] = [];
    rows.forEach(([at, w, h], i) => {
      for (let j = 0; j < count; j++) {
        const angle = (j * 2 * Math.PI) / count;
        const a = w * Math.cos(angle),
          b = h * Math.sin(angle);
        if (wing) vertices.push(at, b, -a);
        else vertices.push(a, b, at);
        if (i + 1 < rows.length) {
          const k = i * count + j,
            l = i * count + ((j + 1) % count);
          indices.push(k, l, k + count, l, l + count, k + count);
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    // Keep the normals smooth across crisp paint boundaries.
    const pos = g.getAttribute('position'),
      norm = g.getAttribute('normal');
    // Duplicate only the rings on a paint boundary.
    let lastPaint = -1;
    for (let i = 0; i < rows.length - 1; i++) {
      const paint = rows[i]![3];
      const color = new T.Color(paint);
      const reuse = lastPaint === paint;
      const start = this.positions.length / 3 - (reuse ? count : 0);
      for (let j = reuse ? count : 0; j < count * 2; j++) {
        const k = i * count + j;
        this.positions.push(pos.getX(k), pos.getY(k) + y, pos.getZ(k) + z);
        this.normals.push(norm.getX(k), norm.getY(k), norm.getZ(k));
        this.colors.push(color.r, color.g, color.b);
      }
      for (let j = 0; j < count; j++) {
        const k = start + j,
          l = start + ((j + 1) % count);
        this.indices.push(k, l, k + count, l, l + count, k + count);
      }
      lastPaint = paint;
    }
    g.dispose();
  }
  // Bake soft contact shading into the vertex colors, without a shadow map.
  shade(factor: (x: number, y: number, z: number) => number) {
    for (let i = 0; i < this.positions.length; i += 3) {
      const k = factor(this.positions[i]!, this.positions[i + 1]!, this.positions[i + 2]!);
      for (let j = i; j < i + 3; j++) this.colors[j] = this.colors[j]! * k;
    }
  }
  finish(parent: T.Object3D, material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    parent.add(new T.Mesh(g, material));
  }
}
