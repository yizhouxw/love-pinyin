import { grain } from './surfaces';
import * as T from 'three';

export function randomSource(seed: number) {
  let state = seed | 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const sphere = new T.SphereGeometry(1, 10, 7);
const bud = new T.SphereGeometry(1, 6, 4);
const cube = new T.BoxGeometry();
const shaft = new T.CylinderGeometry(1, 1, 1, 8);
const disc = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const up = new T.Vector3(0, 1, 0);
export type Point = [number, number, number];

// Bake local transforms and per-vertex tint into a single indexed mesh.
// Primitive templates stay on the CPU and are shared across islands.
export class Batch {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private faces: number[] = [];
  private basis = new T.Matrix4();
  private transform = new T.Matrix4();
  private normalMatrix = new T.Matrix3();
  private position = new T.Vector3();
  private normal = new T.Vector3();
  private tint = new T.Color();
  private rotation = new T.Quaternion();
  private size = new T.Vector3();
  private angles = new T.Euler();
  constructor(private shadow = false) {}
  frame<Result>(x: number, y: number, z: number, angle: number, paint: () => Result) {
    return this.local(new T.Matrix4().makeRotationZ(angle).setPosition(x, y, z), paint);
  }
  site(x: number, z: number, yaw: number, size: number, paint: () => void) {
    this.local(
      new T.Matrix4().makeRotationY(yaw).scale(this.size.setScalar(size)).setPosition(x, 0, z),
      paint,
    );
  }
  private local<Result>(matrix: T.Matrix4, paint: () => Result) {
    const original = this.basis;
    this.basis = original.clone().multiply(matrix);
    try {
      return paint();
    } finally {
      this.basis = original;
    }
  }
  add(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    turn: number | T.Quaternion = 0,
    rx = 0,
    ry = 0,
    illumination?: (point: T.Vector3) => number,
  ) {
    const q =
      typeof turn === 'number' ? this.rotation.setFromEuler(this.angles.set(rx, ry, turn)) : turn;
    this.transform
      .compose(this.position.set(x, y, z), q, this.size.set(w, h, d))
      .premultiply(this.basis);
    this.normalMatrix.getNormalMatrix(this.transform);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      base = this.positions.length / 3;
    const { r, g: green, b } = this.tint.setHex(c);
    for (let i = 0; i < p.count; i++) {
      const pt = this.position.fromBufferAttribute(p, i).applyMatrix4(this.transform);
      const norm = this.normal.fromBufferAttribute(n, i).applyNormalMatrix(this.normalMatrix);
      this.positions.push(pt.x, pt.y, pt.z);
      this.normals.push(norm.x, norm.y, norm.z);
      const light = (1 + Math.min(0, norm.y) * 0.32) * (illumination?.(pt) ?? 1);
      // Warm the crown of each form and cool the occluded lower edge.
      const crown = Math.max(0, norm.y) ** 2;
      this.colors.push(r * light + 0.082 * crown, green * light + 0.046 * crown, b * light + 0.009);
      if (this.shadow) this.colors.push(i === 0 ? 0.56 : 0);
    }
    if (g.index) for (const i of g.index.array) this.faces.push(i + base);
    else for (let i = 0; i < p.count; i++) this.faces.push(i + base);
  }
  ball(c: number, x: number, y: number, z: number, w: number, h = w, d = w, turn = 0) {
    this.add(w < 0.31 ? bud : sphere, c, x, y, z, w, h, d, turn);
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    turn = 0,
    rx = 0,
    ry = 0,
  ) {
    this.add(cube, c, x, y, z, w, h, d, turn, rx, ry);
  }
  rod(c: number, a: Point, b: Point, r: number) {
    const direction = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = direction.length();
    this.add(
      shaft,
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      length,
      r,
      this.rotation.setFromUnitVectors(up, direction.normalize()),
    );
  }
  ring(
    c: number,
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    height: number,
    sides = 16,
  ) {
    this.add(new T.CylinderGeometry(top, bottom, height, sides), c, x, y, z);
  }
  shade(x: number, z: number, w: number, d: number) {
    this.add(disc, 0x352345, x + 0.08, 0.012, z + 0.03, w, 1, d);
  }
  mesh() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, this.shadow ? 4 : 3));
    geo.setIndex(this.faces);
    const mat = this.shadow
      ? new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
      : grain(new T.MeshLambertMaterial({ vertexColors: true }), 'stone');
    return new T.Mesh(geo, mat);
  }
}
