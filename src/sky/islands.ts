import * as T from 'three';
import { Batch, randomSource, type Point } from './scenery-kit';

const cream = 0xffefcf,
  wood = 0x9a482d,
  honey = 0xe99341,
  red = 0xea4230,
  gold = 0xffb712,
  navy = 0x293755;
const seasons = [
  { grass: 0xa6db38, edge: 0x539531, leaf: 0x64b32b, tip: 0xbada28, rock: 0x908890 },
  { grass: 0xb9df65, edge: 0x5db76e, leaf: 0xff719e, tip: 0xffb2bd, rock: 0xb88a98 },
  { grass: 0xf3be46, edge: 0xc67621, leaf: 0xf76520, tip: 0xffaf0a, rock: 0xad7670 },
  { grass: 0xf4ffff, edge: 0x75dcca, leaf: 0x1bafa0, tip: 0xc6ffff, rock: 0x7497bf },
] as const;
const rock = new T.DodecahedronGeometry(1);
const tau = Math.PI * 2;
const { sin, cos } = Math;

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
  const blue = 0x50ceff;
  b.ball(blue, x, 0.008, z - 1.09, 0.62, 0.065, 1.35);
  const foam = new Batch();
  for (let i = -4; i <= 4; i++) {
    const px = x + i * 0.109,
      pz = Math.sqrt(9 - px * px) + 0.12;
    const c = i % 3 === 0 ? 0xa8f5ff : i % 2 ? blue : 0x7eeaff;
    b.rod(c, [px, 0.018, z - 0.61], [px, 0.018, pz], 0.098);
    b.ball(c, px, 0, pz, 0.1, 0.11, 0.14);
    b.rod(c, [px, 0, pz + 0.045], [px, -2.48, pz + 0.35], 0.094);
    b.ball(0xe1ffff, px, -2.47 + sin(i) * 0.06, pz + 0.35, 0.24, 0.17, 0.25);
    if (i % 2 === 0) b.ball(0xf1ffff, px, -2.58 + cos(i) * 0.07, pz + 0.55, 0.18, 0.13, 0.16);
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
        const f = (phases[i]! + t * 0.61) % 1;
        const scale = Math.min(1, f * 10, (1 - f) * 10);
        for (let j = i * stride; j < (i + 1) * stride; j++) {
          pos.setY(j, original[j * 3 + 1]! * scale - f * 2.48);
          pos.setZ(j, original[j * 3 + 2]! + f * 0.305);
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
  b.add(rock, s.rock, 0.18, -2.36, 0.09, 0.92, 1.2, 0.85, -0.27);
  b.ring(s.rock, 0, -1.44, 0, 2.87, 0.5, 2.33, 12);
  b.ring(s.edge, 0, -0.34, 0, 3, 2.84, 0.33, 32);
  b.ring(s.grass, 0, -0.14, 0, 2.91, 3.04, 0.28, 44);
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
        b.ball(j === 0 ? s.tip : s.leaf, x + dx, y, z + j * 0.13, 0.46 * k, 0.48 * k, 0.43 * k);
      }
      b.ball(s.tip, x - 0.1 * k, k, z + 0.27 * k, 0.35 * k, 0.34 * k, 0.34 * k);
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
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10; i++) {
        const x = 0.83 + i * 0.147,
          z = 0.78 + j * 0.41 - i * 0.017;
        b.ball(s.edge, x, 0.07, z, 0.2, 0.11, 0.24);
        for (let n = 0; n < 3; n++) {
          const y = 0.16 + random() * 0.18;
          b.ball(
            theme === 1 ? s.leaf : theme === 3 ? s.grass : n % 2 ? gold : 0xffdb37,
            x + random() * 0.09,
            y,
            z + n * 0.085,
            0.082,
            0.155,
            0.076,
            -0.28,
          );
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

export function makeCloud(seed: number) {
  const root = new T.Group(),
    b = new Batch(),
    random = randomSource(seed);
  b.ball(0xf2f4ff, 0, -0.3, 0, 2.86, 0.64, 1.04);
  for (let i = -3; i <= 3; i++) {
    const r = 1.29 - Math.abs(i) * 0.25;
    b.ball(0xfffaff, i * 0.8, r * 0.56 - 0.52, 0, r, r * (0.79 + random() * 0.51), r);
    b.ball(0xfafaff, i * 0.73, -0.29, 0.6, r * 0.76, r * 0.62, r * 0.63);
  }
  root.add(b.mesh());
  return root;
}
