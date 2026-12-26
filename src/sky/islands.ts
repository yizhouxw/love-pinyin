import * as T from 'three';
import { Batch, randomSource, type Point } from './scenery-kit';

const cream = 0xffefcf,
  wood = 0x9a482d,
  honey = 0xe99341,
  red = 0xea4230,
  gold = 0xffb712,
  navy = 0x293755;
const seasons = [
  { grass: 0xa3c941, edge: 0x387037, leaf: 0x639d26, tip: 0xb8da35, rock: 0x908890 },
  { grass: 0xb9df65, edge: 0x5db76e, leaf: 0xff719e, tip: 0xffb2bd, rock: 0xb88a98 },
  { grass: 0xf3be46, edge: 0xc67621, leaf: 0xf76520, tip: 0xffaf0a, rock: 0xad7670 },
  { grass: 0xf4ffff, edge: 0x75dcca, leaf: 0x1bafa0, tip: 0xc6ffff, rock: 0x7497bf },
] as const;
const rock = new T.DodecahedronGeometry(1);
// Share all six vertices across the eight faces of each grain or leaf.
// This keeps even the densest island within the 16-bit index range.
const leaf = new T.BufferGeometry();
leaf.setAttribute(
  'position',
  new T.Float32BufferAttribute([0, 1, 0, 0, -1, 0, 0, 0, 1, 1, 0, 0, 0, 0, -1, -1, 0, 0], 3),
);
leaf.setIndex([0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2, 1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5]);
leaf.computeVertexNormals();
const crown = new T.SphereGeometry(1, 5, 3);
const meadow = new T.RingGeometry(0, 2.93, 44, 12).rotateX(-Math.PI / 2);
const tau = Math.PI * 2;
const { sin, cos } = Math;

function cliffLight({ x, y, z }: T.Vector3) {
  // Vertical seams in the stone, with a deeper shadow under the grassy lip.
  const seam = sin(x * 13 + z * 9 + y * 2) * 0.14 + cos(z * 18 - x * 8) * 0.1;
  return 0.52 + Math.min(0.44, (y + 3.6) * 0.19) + seam - Math.max(0, y + 0.94) * 0.78;
}

function mill(b: Batch) {
  b.ring(cream, 0, 1.12, 0, 0.57, 0.83, 2.24, 28);
  b.ring(0xc89470, 0, 0.12, 0, 0.83, 0.87, 0.24);
  b.ring(wood, 0, 2.22, 0, 0.73, 0.73, 0.14, 24);
  for (let i = 0; i < 5; i++)
    b.ring(
      i % 2 ? 0xde3425 : red,
      0,
      2.35 + i * 0.13,
      0,
      0.62 - i * 0.14,
      0.79 - i * 0.14,
      0.15,
      24,
    );
  // Overlapping terracotta tiles and exposed rafters below the eaves.
  for (let row = 0; row < 4; row++) {
    const count = 24 - row * 5;
    for (let i = 0; i < count; i++) {
      const a = ((i + row * 0.5) * tau) / count;
      const radius = 0.735 - row * 0.14;
      b.add(
        leaf,
        i % 3 ? 0xff663a : 0xe54324,
        radius * sin(a),
        2.36 + row * 0.13,
        radius * cos(a),
        0.116,
        0.047,
        0.15,
        new T.Quaternion().setFromEuler(new T.Euler(0.72, a, 0, 'YXZ')),
      );
      if (!row && i % 2 === 0)
        b.box(wood, 0.63 * sin(a), 2.115, 0.63 * cos(a), 0.075, 0.115, 0.18, 0, 0, a);
    }
  }
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.21;
    const y = 0.37 + ((i * i) % 5) * 0.11;
    const radius = 0.83 - y * 0.116;
    b.box(
      i % 2 ? 0xeac399 : 0xffdaab,
      radius * sin(a),
      y,
      radius * cos(a),
      0.136,
      0.062,
      0.032,
      0,
      0,
      a,
    );
  }
  b.ball(gold, 0, 2.98, 0, 0.11);
  for (let i = -2; i <= 2; i++) {
    const x = sin(i * 0.78) * 0.67,
      z = cos(i * 0.78) * 0.67;
    b.box(wood, x, 1.47, z, 0.23, 0.42, 0.12, 0, 0, i * 0.78);
    b.box(navy, x * 1.09, 1.48, z * 1.09, 0.15, 0.33, 0.035, 0, 0, i * 0.78);
    b.box(cream, x * 1.13, 1.5, z * 1.13, 0.19, 0.035, 0.04, 0, 0, i * 0.78);
  }
  b.box(wood, 0, 0.44, 0.81, 0.64, 0.88, 0.22);
  b.box(0xcc6b31, 0, 0.41, 0.93, 0.47, 0.82, 0.04);
  for (let i = -2; i <= 2; i++)
    b.box(i % 2 ? honey : 0xd87a38, i * 0.09, 0.41, 0.955, 0.082, 0.8, 0.024);
  for (const y of [0.13, 0.67]) b.box(wood, -0.145, y, 0.97, 0.19, 0.05, 0.02);
  b.ball(gold, 0.15, 0.34, 0.98, 0.05);
  for (const side of [-1, 1]) b.box(red, side * 0.2, 0.97, 0.9, 0.57, 0.11, 0.56, -side * 0.49);
  const blades = new Batch();
  for (let i = 0; i < 4; i++)
    blades.frame(0, 0, 0, (i * Math.PI) / 2, () => {
      blades.box(wood, 0, 0.84, 0, 0.068, 1.68, 0.07);
      blades.box(cream, 0, 1.09, 0.045, 0.37, 1.08, 0.042);
      for (const side of [-1, 1]) blades.box(0xb55529, side * 0.19, 1.09, 0.08, 0.04, 1.17, 0.04);
      for (let j = 0; j <= 3; j++)
        blades.box(j % 3 ? honey : wood, 0, 0.55 + j * 0.36, 0.08, 0.46, 0.036, 0.035);
    });
  blades.rod(wood, [0, 0, -1.04], [0, 0, 0.15], 0.18);
  blades.ball(gold, 0, 0, 0.16, 0.135);
  return blades.mesh();
}

function tower(b: Batch) {
  for (let i = 0; i < 5; i++)
    b.ring(i % 2 ? red : cream, 0, i * 0.48 + 0.24, 0, 0.63 - i * 0.06, 0.69 - i * 0.06, 0.481, 24);
  b.ring(navy, 0, 2.42, 0, 0.61, 0.61, 0.14);
  b.ring(0xffd952, 0, 2.77, 0, 0.35, 0.35, 0.6);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    b.rod(navy, [sin(a) * 0.36, 2.48, cos(a) * 0.36], [sin(a) * 0.36, 3.04, cos(a) * 0.36], 0.03);
  }
  b.ring(red, 0, 3.21, 0, 0.07, 0.57, 0.38);
  b.ball(gold, 0, 3.43, 0, 0.11);
  for (const y of [0.53, 1.35, 1.96]) {
    const z = 0.69 - y * 0.125;
    b.ball(navy, 0, y, z, 0.16, 0.16, 0.07);
    b.ball(0x92edff, 0, y, z + 0.04, 0.115, 0.115, 0.06);
  }
}

function cottage(b: Batch) {
  b.box(cream, 0, 0.47, 0, 1.17, 0.94, 1.07);
  b.box(wood, -0.21, 0.35, 0.54, 0.4, 0.7, 0.07);
  b.box(honey, -0.21, 0.32, 0.59, 0.31, 0.64, 0.06);
  b.ball(gold, -0.12, 0.29, 0.63, 0.04);
  b.box(navy, 0.29, 0.53, 0.56, 0.34, 0.33, 0.045);
  b.box(0xffc433, 0.29, 0.53, 0.59, 0.25, 0.24, 0.025);
  b.box(wood, 0.29, 0.53, 0.61, 0.04, 0.26, 0.04);
  b.box(wood, 0.29, 0.53, 0.61, 0.26, 0.035, 0.04);
  b.box(wood, 0, 0.92, 0, 1.32, 0.11, 1.2);
  b.box(cream, 0, 0.86, 0, 0.81, 0.81, 1.06, Math.PI / 4);
  b.box(wood, 0.39, 1.34, -0.28, 0.2, 0.66, 0.24);
  b.box(honey, 0.39, 1.65, -0.28, 0.26, 0.12, 0.3);
  for (const side of [-1, 1]) {
    b.box(0xb13123, side * 0.35, 1.16, 0, 0.94, 0.12, 1.43, -side * 0.64);
    for (let i = 0; i < 10; i++)
      b.rod(
        i % 2 ? red : 0xff6039,
        [0, 1.5, i * 0.15 - 0.68],
        [side * 0.73, 0.95, i * 0.15 - 0.68],
        0.084,
      );
  }
  for (const side of [-1, 1]) {
    b.box(wood, side * 0.54, 0.44, 0.55, 0.079, 0.9, 0.091);
    b.box(honey, side * 0.4, 0.78, 0.55, 0.34, 0.06, 0.07, -side * 0.72);
    b.box(wood, side * 0.3, 1.15, 0.583, 0.78, 0.075, 0.106, -side * 0.64);
  }
  b.box(wood, 0.29, 0.35, 0.6, 0.43, 0.05, 0.16);
  b.rod(red, [0, 1.5, -0.8], [0, 1.5, 0.8], 0.105);
}

function bunting(b: Batch, x: number, z: number) {
  for (const side of [-1, 1]) {
    b.rod(wood, [x + side, 0, z], [x + side, 1.24, z], 0.036);
    b.ball(gold, x + side, 1.25, z, 0.074);
  }
  const rope = (i: number): Point => [x + i * 0.25, 0.94 + i * i * 0.015, z];
  for (let i = -4; i < 4; i++) {
    b.rod(wood, rope(i), rope(i + 1), 0.014);
    b.ring(
      [red, gold, 0x36c6de][(i + 4) % 3]!,
      x + (i + 0.5) * 0.25,
      0.84 + (i + 0.5) ** 2 * 0.015,
      z,
      0.112,
      0,
      0.21,
      4,
    );
  }
}

function wharf(b: Batch) {
  for (const side of [-1, 1]) {
    b.box(wood, side * 0.39, -0.13, 3.03, 0.14, 0.17, 1.89);
    for (const z of [2.35, 3.08, 3.81]) {
      b.ring(wood, side * 0.55, 0.04, z, 0.085, 0.085, 0.76, 9);
      b.ring(honey, side * 0.55, 0.41, z, 0.092, 0.092, 0.08, 9);
      b.ring(cream, side * 0.55, 0.29, z, 0.094, 0.094, 0.06, 9);
      if (z < 3.8) b.rod(honey, [side * 0.55, 0.26, z], [side * 0.55, 0.26, z + 0.73], 0.04);
    }
  }
  for (let i = 0; i < 10; i++)
    b.box(i % 2 ? honey : 0xf0aa59, 0, 0.034, 2.19 + i * 0.19, 1.17, 0.115, 0.179);
}

function cascade(b: Batch, x: number, z: number) {
  const blue = 0x439fda;
  const flow = (f: number) => 0.54 * Math.sqrt(f);
  const heights = [0, 0.04, 0.25, 0.58, 1];
  b.ball(blue, x, 0.008, z - 1.09, 0.62, 0.065, 1.35);
  const foam = new Batch();
  for (let i = -4; i <= 4; i++) {
    const px = x + i * 0.109,
      pz = Math.sqrt(9 - px * px) + 0.12;
    const c = i % 3 === 0 ? 0xa8f5ff : i % 2 ? blue : 0x7eeaff;
    b.rod(c, [px, 0.018, z - 0.61], [px, 0.018, pz], 0.098);
    b.ball(c, px, 0, pz, 0.1, 0.11, 0.14);
    const stream = (f: number): Point => [px + i * f * 0.022, -2.48 * f, pz + flow(f)];
    for (let j = 1; j < heights.length; j++) {
      const from = stream(heights[j - 1]!);
      const to = stream(heights[j]!);
      b.rod(c, from, to, 0.096 + j * 0.006);
      if (i % 2) {
        from[2] += 0.104;
        to[2] += 0.104;
        b.rod(0xe1ffff, from, to, 0.021);
      }
    }
    const [sx, sy, sz] = stream(1);
    b.ball(0xe1ffff, sx, sy + sin(i) * 0.06, sz, 0.24, 0.17, 0.25);
    if (i % 2 === 0) b.ball(0xf1ffff, sx, sy - 0.12 + cos(i) * 0.07, sz + 0.2, 0.18, 0.13, 0.16);
    b.ball(0xbcedff, sx, sy - 0.21, sz + 0.04, 0.14, 0.17 + 0.13 * sin(i), 0.13);
    for (let j = 0; j < 2; j++) {
      foam.ball(
        0xffffff,
        px + j * 0.027,
        0,
        pz + 0.144,
        0.024,
        0.06 + 0.11 * Math.abs(cos(i * 2 + j)),
        0.024,
      );
    }
  }
  // Scroll each streak independently, disappearing into spray at either end.
  const mesh = foam.mesh();
  const pos = mesh.geometry.getAttribute('position');
  const original = pos.array.slice();
  const phases = Array.from({ length: 18 }, randomSource(7726));
  const stride = pos.count / phases.length;
  mesh.geometry.boundingSphere = new T.Sphere(new T.Vector3(x, -1.24, z + 0.25), 1.8);
  return {
    mesh,
    animate(t: number) {
      for (let i = 0; i < phases.length; i++) {
        const age = (phases[i]! + t * 0.61) % 1;
        const f = age * age;
        const dx = (Math.floor(i / 2) - 4) * f * 0.022;
        const dz = flow(f);
        const scale = Math.min(1, f * 10, (1 - f) * 10);
        for (let j = i * stride; j < (i + 1) * stride; j++) {
          pos.setX(j, original[j * 3]! + dx);
          pos.setY(j, original[j * 3 + 1]! * scale - f * 2.48);
          pos.setZ(j, original[j * 3 + 2]! + dz);
        }
      }
      pos.needsUpdate = true;
    },
  };
}

function bridge(b: Batch) {
  const arch = (i: number) => 0.52 - 0.006 * i * i;
  for (let i = -8; i <= 8; i++) {
    b.box(i % 2 ? honey : 0xffbb65, i * 0.145, arch(i), 1.43, 0.146, 0.11, 0.84, -i * 0.08);
    for (const side of [-1, 1]) {
      const z = 1.43 + side * 0.37;
      if (i % 4 === 0) {
        b.rod(wood, [i * 0.145, arch(i) - 0.16, z], [i * 0.145, arch(i) + 0.41, z], 0.055);
        b.ball(gold, i * 0.145, arch(i) + 0.42, z, 0.074);
      }
      if (i < 8)
        for (const h of [-0.096, 0.33])
          b.rod(wood, [i * 0.145, arch(i) + h, z], [(i + 1) * 0.145, arch(i + 1) + h, z], 0.056);
    }
  }
}

export function makeIsland(theme: number, variant: number) {
  const s = seasons[theme] ?? seasons[0],
    main = variant === 0;
  const random = randomSource(650 + theme * 22 + variant);
  const b = new Batch(),
    shade = new Batch(true);
  const root = new T.Group();
  b.add(rock, s.rock, 0.18, -2.36, 0.09, 0.92, 1.2, 0.85, -0.27, 0, 0, cliffLight);
  b.ring(s.rock, 0, -1.44, 0, 2.87, 0.5, 2.33, 12);
  b.ring(s.edge, 0, -0.34, 0, 3, 2.84, 0.33, 32);
  b.ring(s.grass, 0, -0.15, 0, 2.91, 3.04, 0.28, 44);
  b.add(
    meadow,
    s.grass,
    0,
    0,
    0,
    1,
    1,
    1,
    0,
    0,
    0,
    ({ x, z }) =>
      0.87 + 0.1 * sin(x * 4 + z * 3) + 0.09 * cos(z * 7) - Math.max(0, x * x + z * z - 6) * 0.12,
  );
  for (let i = 0; i < 22; i++) {
    const a = (tau * i) / 22;

    const h = 0.91 + random() * 0.32;
    b.add(
      rock,
      i % 3 ? s.rock : 0xbfa195,
      sin(a) * 1.97,
      -1.32,
      cos(a) * 1.97,
      0.67,
      h,
      0.79,
      -sin(a) * 0.59,
      cos(a) * 0.59,
      a,
      cliffLight,
    );
    const rift = a + 0.14;
    b.add(
      rock,
      i % 2 ? 0xbca596 : s.rock,
      sin(rift) * 2.49,
      -0.98,
      cos(rift) * 2.49,
      0.21 + 0.096 * cos(i),
      0.62 + 0.26 * sin(i * 5),
      0.32,
      -sin(rift) * 0.42,
      cos(rift) * 0.42,
      rift,
      cliffLight,
    );
    b.ball(s.grass, 2.68 * sin(a), -0.24, 2.68 * cos(a), 0.49, 0.23, 0.49);
    if (i % 3 === 0)
      for (let j = 0; j < 7; j++) {
        const r = 3.08 - j * 0.045;
        b.ball(
          j % 2 ? s.edge : s.leaf,
          r * sin(a) + sin(j) * 0.05,
          -0.4 - j * 0.136,
          r * cos(a),
          0.14 - j * 0.012,
          0.14,
          0.13 - j * 0.009,
        );
      }
  }
  for (let i = 0; i < 6; i++)
    b.add(
      rock,
      s.rock,
      0.79 * sin(i),
      -2,
      0.79 * cos(i),
      0.67,
      0.68 + random() * 0.74,
      0.7,
      0.26 * i,
      0,
      0,
      cliffLight,
    );
  function tree(x: number, z: number, k: number, pine = false) {
    shade.shade(x, z, k * 0.91, k * 0.58);
    b.rod(wood, [x, 0, z], [x, 0.94 * k, z], 0.108 * k);
    if (pine) {
      for (let j = 0; j < 3; j++) {
        const r = (0.59 - j * 0.09) * k,
          y = (0.81 + j * 0.4) * k;
        b.ring(j === 0 ? s.edge : s.leaf, x, y, z, 0.06, r, 0.93 * k, 11);
        if (theme === 3) b.ring(s.grass, x, y + 0.13 * k, z, 0.035, r * 0.84, 0.8 * k, 11);
      }
    } else {
      for (let j = -1; j <= 1; j++) {
        const dx = j * k * 0.34,
          y = (1.21 - Math.abs(j) * 0.26) * k;
        b.rod(wood, [x, 0.45 * k, z], [x + dx, y, z], 0.065 * k);
        const cz = z + j * 0.13;
        b.ball(s.leaf, x + dx, y, cz, 0.46 * k, 0.42 * k, 0.43 * k);
        for (let n = 0; n < (main ? 7 : 4); n++) {
          const a = n * 2.4 + x;
          const rise = (0.35 - n * 0.075) * k;
          const r = k * (0.2 + 0.052 * sin(n * 5 + x));
          const cx = x + dx + sin(a) * k * 0.35;
          const cy = y + rise;
          const depth = cz + cos(a) * k * 0.34;
          b.add(crown, n < 3 ? s.tip : n < 6 ? s.leaf : s.edge, cx, cy, depth, r, r * 0.87, r);
          if (main)
            for (let m = -1; m <= 1; m++)
              b.add(
                leaf,
                m ? s.leaf : s.tip,
                cx + m * r * 0.57,
                cy + r * 0.62,
                depth + r * 0.52,
                r * 0.32,
                r * 0.63,
                r * 0.25,
                -m * 0.86 + sin(a) * 0.5,
              );
        }
      }
      b.ball(s.leaf, x - 0.1 * k, k, z + 0.27 * k, 0.35 * k, 0.34 * k, 0.34 * k);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = -1.38 + i * 0.359;
    tree(
      2.3 * sin(a),
      2.25 * -cos(a),
      0.68 + random() * 0.67,
      (i % 3 === 1 && theme !== 1) || theme === 3,
    );
  }
  let rotor: T.Mesh | undefined;
  if (main) {
    shade.shade(1.48, 1.29, 1.24, 0.82);
    const beacon = theme === 1 || theme === 3;
    b.frame(0.47, 0, -0.38, 0, () => {
      if (beacon) tower(b);
      else rotor = mill(b);
    });
    if (rotor) {
      rotor.position.set(0.47, 2.39, 1.03);
      rotor.rotation.z = 0.78;
      root.add(rotor);
    }
    shade.shade(0.5, -0.38, 1.71, 1.48);
    b.frame(-1.02, 0, 0.12, 0, () => cottage(b));
    shade.shade(-1, 0.13, 1.32, 1.28);
    bunting(b, 1.82, 0.37);
    wharf(b);
    for (let i = 0; i < 9; i++)
      b.ball(
        i % 2 ? 0xf5c784 : 0xf3ce95,
        0.27 * cos(i * 0.62),
        0,
        0.66 + i * 0.191,
        0.41,
        0.03,
        0.24,
      );
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 14; i++) {
        const x = 0.79 + i * 0.105;
        const z = 0.74 + j * 0.39 - i * 0.012 + 0.09 * sin(i * 0.23);
        b.ball(0x89942a, x, 0.045, z, 0.134, 0.086, 0.218);
        if (i % 2 === 0) b.box(0xd1ae83, x + 0.05, 0.048, z + 0.21, 0.206, 0.105, 0.085, 0, 0, 0.1);
        for (let n = 0; n < 3; n++) {
          const y = 0.29 + random() * 0.17 + (2 - j) * 0.056;
          const px = x + random() * 0.064;
          const pz = z + n * 0.105 - 0.096;
          const grain = theme === 1 ? s.leaf : theme === 3 ? s.grass : n % 2 ? gold : 0xffda37;
          const lean = 0.05 + random() * 0.085;
          b.add(leaf, 0xd7ba24, px, y / 2, pz, 0.023, y * 0.57, 0.019, -0.06);
          for (const side of [-1, 1])
            b.add(
              leaf,
              side > 0 ? 0xb6bd2c : 0xe2ce39,
              px + side * 0.048,
              y * 0.49,
              pz + 0.034,
              0.033,
              y * 0.39,
              0.025,
              -side * 0.47,
            );
          // The ear bends downwind, with alternating kernels on either side.
          for (let m = 0; m < 5; m++) {
            const f = m / 4;
            b.add(
              leaf,
              m % 2 ? grain : theme === 1 || theme === 3 ? s.tip : 0xffeb82,
              px + lean * f,
              y + 0.035 - f * f * 0.092,
              pz + (m % 2) * 0.026,
              0.032,
              0.057 - f * 0.022,
              0.03,
              -1.11 - f * 1.37,
            );
          }
        }
      }
    }
  } else if (variant === 1) {
    bridge(b);
    tree(-1.25, -0.43, 1.29);
    tree(1.67, 0.18, 1.31, true);
  } else {
    tower(b);
    shade.shade(0, 0, 1.38, 1.14);
    tree(-1.53, 0.55, 0.84);
    bunting(b, 1.13, 0.78);
  }
  const waterX = variant === 1 ? 0 : -1.34;
  const shore = Math.sqrt(9 - waterX * waterX);
  const foam = cascade(b, waterX, shore);
  for (const side of [-1, 1])
    for (let j = 0; j < 6; j++) {
      const x = waterX + side * (0.56 + 0.06 * cos(j));
      const z = shore - 0.49 - j * 0.24;
      if (x * x + z * z > 8.55) continue;
      b.ball(j % 2 ? s.edge : 0xc1b8b0, x, 0.068, z, 0.16, 0.113, 0.22);
    }
  for (let i = 0; i < (main ? 58 : 30); i++) {
    const a = random() * tau,
      x = sin(a) * 2.69,
      z = cos(a) * 2.69;
    if (z > 1.5 && (Math.abs(x - waterX) < 0.6 || (main && Math.abs(x) < 0.72))) continue;
    const r = 0.15 + random() * 0.21;
    b.ball(i % 3 ? s.edge : s.leaf, x, 0.04, z, r, r * 0.7, r);
    for (let n = -3; n <= 3; n++) {
      const a = n * 0.41;
      b.add(
        leaf,
        n % 2 ? s.leaf : s.tip,
        x + sin(a) * r * 0.74,
        r * 0.59,
        z + cos(a) * r * 0.78,
        r * 0.19,
        r * (0.32 + 0.14 * sin(i + n)),
        r * 0.12,
        -a,
        0.47,
      );
    }
    const c = i % 3 ? cream : gold;
    shade.shade(x, z, r * 1.46, r * 1.28);
    if (main && i % 4 === 0) {
      for (let j = 0; j < 6; j++)
        b.ball(
          c,
          x + 0.087 * sin((j * tau) / 6),
          r + 0.087 * cos((j * tau) / 6),
          z + 0.1,
          0.054,
          0.08,
          0.046,
          (-j * tau) / 6,
        );
      b.ball(0xff9218, x, r, z + 0.15, 0.065);
    } else b.ball(i % 4 ? c : 0xff6185, x, r * 0.74, z + 0.065, 0.081);
  }
  foam.animate(0);
  root.add(b.mesh(), shade.mesh(), foam.mesh);
  return {
    root,
    animate(t: number) {
      if (rotor) rotor.rotation.z = 0.78 - t * 0.39;
      foam.animate(t);
    },
  };
}

export function makeBalloon() {
  const root = new T.Group(),
    b = new Batch();
  const profile = [
    [0.23, -0.81],
    [0.34, -0.59],
    [0.78, -0.14],
    [1, 0.33],
    [0.95, 0.77],
    [0.7, 1.11],
    [0.36, 1.28],
    [0, 1.34],
  ].map(([r, y]) => new T.Vector2(r, y));
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    b.add(new T.LatheGeometry(profile, 4, a, tau / 16), i % 2 ? cream : red, 0, 0, 0);
    if (i % 4 === 0)
      b.rod(
        wood,
        [sin(a) * 0.28, -0.68, cos(a) * 0.28],
        [sin(a) * 0.2, -1.21, cos(a) * 0.2],
        0.016,
      );
  }
  b.ring(gold, 0, -0.78, 0, 0.29, 0.24, 0.14);
  b.ring(wood, 0, -1.22, 0, 0.25, 0.19, 0.28, 8);
  b.ring(honey, 0, -1.1, 0, 0.27, 0.27, 0.075, 8);
  root.add(b.mesh());
  return root;
}
