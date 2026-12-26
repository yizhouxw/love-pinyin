import * as T from 'three';
import { Batch } from './scenery-kit';

const cream = 0xffefcf,
  wood = 0x763b2f,
  honey = 0xd18137,
  navy = 0x263450,
  gold = 0xffbf3a;
const { sin, cos, PI } = Math;
const tau = 2 * PI;

function cottage(b: Batch, roof: number, snow: boolean) {
  b.box(cream, 0, 0.47, 0, 1.17, 0.94, 1.07);
  b.box(0x814532, 0, 0.07, 0, 1.21, 0.14, 1.11);
  for (const side of [-1, 1]) {
    for (const z of [-0.26, 0.26]) {
      b.box(wood, side * 0.59, 0.53, z, 0.04, 0.41, 0.28);
      b.box(gold, side * 0.61, 0.53, z, 0.025, 0.31, 0.19);
    }
    b.box(wood, side * 0.57, 0.43, -0.51, 0.08, 0.86, 0.09);
  }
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
    b.box(0x642d29, side * 0.35, 1.16, 0, 0.94, 0.12, 1.43, -side * 0.64);
    for (let i = 0; i < 10; i++)
      b.rod(
        snow ? 0xf5ffff : roof,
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
  b.rod(snow ? 0xffffff : roof, [0, 1.5, -0.8], [0, 1.5, 0.8], 0.105);
}

// Angled cottages leave a clear view of the central landmark from the air.
function cottages(b: Batch, shade: Batch, snow: boolean, roof: number) {
  return (x: number, z: number, scale: number, yaw: number, tile = roof) => {
    shade.shade(x, z, scale * 1.43, scale * 1.22);
    b.site(x, z, yaw, scale, () => cottage(b, tile, snow));
  };
}

function millWheel(b: Batch) {
  for (const x of [-2.19, -0.49]) {
    b.rod(wood, [x, 0, 0.94], [-1.34, 1.05, 0.94], 0.085);
  }
  const rotor = new Batch();
  const hoop = new T.TorusGeometry(0.92, 0.075, 6, 32);
  for (const z of [-0.19, 0.19]) {
    rotor.add(hoop, wood, 0, 0, z);
    for (let i = 0; i < 5; i++) rotor.box(honey, 0, 0, z, 0.069, 1.86, 0.075, (i * PI) / 5);
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20;
    rotor.box(i % 2 ? 0xb85b28 : 0xe28b36, 0.93 * sin(a), 0.93 * cos(a), 0, 0.17, 0.19, 0.57, -a);
  }
  rotor.rod(wood, [0, 0, -1.3], [0, 0, 0.38], 0.16);
  rotor.rod(gold, [0, 0, 0.33], [0, 0, 0.44], 0.107);
  const mesh = rotor.mesh();
  mesh.position.set(-1.34, 1.02, 1);
  return mesh;
}

function peaks(b: Batch, frost: boolean) {
  // The two slopes share a ridgeline between the snow and exposed rock.
  for (const [x, z, r, h] of [
    [-0.99, -1, 1.24, 3.15],
    [0.43, -1.28, 1.18, 3.68],
    [1.44, -0.77, 0.87, 2.48],
  ] as const) {
    const cap = frost ? 0.43 : 0.26;
    const stone = frost ? 0x758ebc : 0x96535d;
    b.ring(stone, x, (h * (1 - cap)) / 2, z, r * cap, r, h * (1 - cap), 7);
    b.ring(0xf5fbff, x, h * (1 - cap / 2), z, 0, r * cap, h * cap, 7);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      b.ring(
        i % 2 ? stone : 0x78657c,
        x + 0.57 * r * sin(a),
        0.21 * h,
        z + 0.57 * r * cos(a),
        0,
        r * 0.48,
        (0.58 + 0.17 * cos(i)) * h,
        5,
      );
    }
  }
}

function pearl(b: Batch) {
  b.ball(0x38bbd1, 0, 0.02, 0.56, 1.71, 0.073, 1.49);
  // Hinged scallop with nacre ridges, opening toward the pier.
  for (let i = -5; i <= 5; i++) {
    const angle = i * 0.208;
    const tint = i % 2 ? 0xd781be : 0xb56bb9;
    b.ball(tint, 1.34 * sin(angle), 1.41 * cos(angle) + 0.3, -0.58, 0.276, 1.4, 0.36, -angle);
    b.ball(0xffd2e8, 1.29 * sin(angle), 1.32 * cos(angle) + 0.3, -0.453, 0.238, 1.31, 0.37, -angle);
    b.ball(tint, 1.1 * sin(angle), 0.17, 1.15 * cos(angle) - 0.19, 0.54, 0.25, 0.5);
  }
  b.ball(0xb8ebfa, 0, 1.07, 0.5, 0.83);
  b.ball(0xffffff, -0.29, 1.48, 1.138, 0.19);
  b.ball(0xffffff, -0.46, 1.19, 1.15, 0.08);
}

function melonPatch(b: Batch) {
  // Hinged awnings of the open-sided produce stall.
  for (const x of [-1, 1])
    for (const z of [-0.88, 0.36]) b.box(wood, x, 0.82, z, 0.088, 1.64, 0.088);
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.28,
      color = i % 2 ? cream : 0x149883;
    for (const side of [-1, 1])
      b.box(color, x, 1.89, -0.31 + side * 0.47, 0.284, 0.12, 1.14, 0, side * 0.57);
    b.ball(color, x, 1.51, 0.63, 0.147, 0.17, 0.053);
  }
  b.box(wood, 0, 0.33, -0.48, 1.74, 0.67, 0.63);
  for (let i = -5; i <= 5; i++)
    b.box(i % 2 ? honey : 0xbf6625, i * 0.15, 0.34, -0.16, 0.139, 0.65, 0.06);
  b.box(honey, 0, 0.68, -0.42, 1.88, 0.12, 0.83);
  for (let i = 0; i < 7; i++) {
    const x = 0.61 + (i % 3) * 0.69 + (i % 2) * 0.076;
    const z = i < 3 ? 0.32 : i < 6 ? 1.13 : 1.81;
    const r = i === 0 ? 0.53 : i === 5 ? 0.28 : 0.39;
    b.ball(0x84b82c, x, r, z, r, r * 1.1, r);
    for (let j = 0; j < 7; j++) {
      const angle = (j * tau) / 7;
      b.add(melonStripe, 0x145e3e, x, r, z, r * 1.02, r * 1.12, r * 1.02, 0, 0, angle);
    }
    b.rod(wood, [x, r * 1.95, z], [x + 0.086, r * 2.42, z], 0.039);
    b.ball(0x338538, x + 0.13, r * 2.07, z, 0.23, 0.056, 0.14, 0.22);
  }
}
const melonStripe = new T.SphereGeometry(1, 2, 8, 0, 0.31);

// Two curved panels wrap around the mast. Preserve the fabric silhouette from either side.
function sail(b: Batch, side: number, color: number, cloth: number) {
  const point = (u: number, v: number): [number, number, number] => [
    side * (0.1 + u * (1 - v) * 1.46),
    1 + (side === 1 ? 1.72 : 2.22) * v + u * 0.14 * (1 - v),
    0.28 * sin(v * PI) + 0.095 * sin(u * PI) * (1 - v),
  ];
  for (let i = 0; i < 9; i++) {
    const seam = new T.PlaneGeometry(1, 1, 5, 1);
    const pos = seam.getAttribute('position');
    for (let j = 0; j < pos.count; j++) {
      const [x, y, z] = point(0.5 + pos.getX(j), (i + 0.5 + pos.getY(j)) / 9);
      pos.setXYZ(j, x, y, z);
    }
    seam.computeVertexNormals();
    const tint = i === 1 || i === 7 ? color : cloth;
    b.add(seam, tint, 0, 0, 0);
    seam.index!.array.reverse();
    seam.computeVertexNormals();
    b.add(seam, tint, 0, 0, 0);
  }
}

export function aurora() {
  const geometry = new T.PlaneGeometry(1, 1, 64, 6);
  const p = geometry.getAttribute('position');
  const colors: number[] = [];
  const tint = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 5.64;
    const v = p.getY(i) + 0.5;
    const y = 1.89 + sin(x * 1.44) * 0.46;
    const top = 1.69 + sin(x * 1.96 + 0.93) * 0.21;
    const alpha =
      (1 - v ** 3) *
      Math.min(1, v * 6) *
      (0.79 + cos(x * 34) * 0.17) *
      Math.min(1, 2.82 - Math.abs(x));
    p.setXYZ(i, x - v * 0.23, y + v * top, -1.56 + cos(x * 1.39) * 0.61);
    tint.setHex(v < 0.6 ? 0x2deccb : v < 0.8 ? 0x3978fc : 0xbf94fe);
    colors.push(tint.r, tint.g, tint.b, alpha);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  return new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );
}

// Keep the gunwale, deck and planking on the same lifted bow and stern profile.
function hull(b: Batch, color: number, top: number, base: number, y: number, h: number) {
  const shell = new T.CylinderGeometry(top, base, h, 32);
  const vertices = shell.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const lift = 0.31 * (vertices.getX(i) / top) ** 4;
    vertices.setY(i, vertices.getY(i) + lift);
  }
  shell.computeVertexNormals();
  b.add(shell, color, 0, y, 0, 1.69, 1, 0.67);
}

function ship(b: Batch, polar: boolean) {
  b.ball(0x2782a7, 0, 0.01, 0.23, 1.78, 0.081, 1.24);
  // A small landing joins the boats to the timber houses at the waterline.
  for (let i = 0; i < 9; i++) {
    b.box(i % 2 ? 0xc88147 : honey, -2.31 + i * 0.134, 0.105, 0.803, 0.126, 0.075, 0.62);
  }
  for (const x of [-2.3, -1.23]) {
    b.ring(wood, x, 0.14, 1.08, 0.054, 0.054, 0.37, 7);
    b.ring(cream, x, 0.31, 1.08, 0.055, 0.055, 0.045, 7);
  }
  const color = polar ? 0x206ba5 : 0xd24362;
  hull(b, color, 1, 0.58, 0.31, 0.66);
  hull(b, navy, 1.012, 1, 0.675, 0.07);
  hull(b, honey, 1.016, 1.012, 0.747, 0.074);
  hull(b, wood, 0.89, 0.9, 0.82, 0.025);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.36;
    const z = 0.61 * Math.sqrt(1 - (x / 1.51) ** 2);
    const y = 0.47 + 0.31 * (x / 1.69) ** 4;
    b.ball(gold, x, y, z, 0.096);
    b.ball(navy, x, y, z + 0.054, 0.063);
  }
  b.rod(wood, [0, 0.66, 0], [0, 3.55, 0], 0.065);
  for (const side of [-1, 1]) {
    sail(b, side, color, polar ? 0xf1ffff : cream);
    b.rod(wood, [0, 3.34, 0], [1.61 * side, 1.06, 0], 0.012);
    b.rod(wood, [0, 1, 0], [1.56 * side, 1.12, 0], 0.025);
  }
  b.box(color, 0.31, 3.4, 0, 0.61, 0.28, 0.09, 0.13);
  if (!polar) {
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      b.ball(0xf23671, -0.54 + 0.23 * sin(a), 1.66 + 0.23 * cos(a), 0.38, 0.138, 0.21, 0.08, -a);
    }
    b.ball(gold, -0.54, 1.66, 0.45, 0.13);
  }
}

function camp(b: Batch) {
  b.ring(0xf0892f, 0, 1.23, 0, 0.04, 1.34, 2.46, 12);
  b.ring(cream, 0, 1.95, 0, 0.22, 0.41, 0.37, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    b.rod(wood, [1.34 * sin(a), 0, 1.34 * cos(a)], [-0.18 * sin(a), 2.81, -0.18 * cos(a)], 0.043);
  }
  b.ball(0x502e2f, 0, 0.46, 1.036, 0.43, 0.76, 0.33);
  for (let i = 0; i < 31; i++) {
    const a = i * 2.4;
    const y = 1.82 + 1.06 * sin(i * 4.1);
    b.ball(0xfff984, 1.74 * sin(a), y, 0.91 + 0.95 * cos(a), 0.072);
  }
}

function clock(b: Batch) {
  b.box(0xe4a660, 0, 1.14, 0, 1.12, 2.28, 1.12);
  for (const s of [-1, 1]) {
    b.box(wood, s * 0.49, 1.13, 0.57, 0.094, 2.26, 0.11);
    b.box(wood, 0, 1.79 + s * 0.49, 0, 1.31, 0.096, 1.31);
  }
  b.box(wood, 0, 0.53, 0.59, 0.67, 1.06, 0.11);
  b.rod(navy, [0, 1.8, 0.59], [0, 1.8, 0.66], 0.415);
  b.rod(cream, [0, 1.8, 0.67], [0, 1.8, 0.68], 0.358);
  b.rod(navy, [0, 1.8, 0.71], [0.145, 2.05, 0.71], 0.03);
  b.rod(navy, [0, 1.8, 0.71], [-0.17, 1.94, 0.71], 0.03);
  b.ring(0x27675d, 0, 2.97, 0, 0, 0.94, 1.39, 4);
  b.ball(gold, 0, 3.7, 0, 0.098);
}

export function village(
  b: Batch,
  shade: Batch,
  index: number,
  tree: (x: number, z: number, k: number, pine?: boolean) => void,
  mill: (b: Batch) => T.Mesh,
  tower: (b: Batch) => void,
) {
  const house = cottages(
    b,
    shade,
    index >= 11,
    index < 3 ? 0xc83522 : index < 7 ? 0x285985 : index < 11 ? 0x97392b : 0x185369,
  );
  shade.shade(0, -0.23, 1.86, 1.59);
  switch (index) {
    case 0: {
      const rotor = b.frame(0.36, 0, -0.41, 0, () => mill(b));
      rotor.position.set(0.36, 2.39, 1);
      house(-1.14, 0.15, 0.98, 0.14);
      house(-2.14, -0.18, 0.57, 0.44, 0xc37030);
      house(1.93, 0.29, 0.81, -0.32);
      return rotor;
    }
    case 1:
    case 7:
      if (index === 7) {
        peaks(b, false);
        tree(-1.84, -0.42, 1.24);
        tree(1.65, -0.73, 1.41);
      } else {
        tree(-0.64, -0.89, 1.56, true);
        tree(0.62, -0.69, 1.29, true);
      }
      house(-1.38, 0.38, 1.08, 0.31);
      house(1.46, 0.31, 1.02, -0.24, 0x305c70);
      house(2.21, 0.87, 0.59, -0.64);
      break;
    case 2:
      house(-0.42, -0.51, 1.68, 0.03, 0xab422b);
      house(1.39, 0.21, 0.97, -0.15);
      house(2.26, 0.58, 0.5, -0.56);
      return millWheel(b);
    case 3:
      b.frame(0.27, 0, -0.38, 0, () => tower(b));
      house(-1.31, 0.03, 1.04, 0.27);
      house(1.68, 0.32, 1.08, -0.23, 0xa73935);
      house(1.25, 1.39, 0.63, -0.46);
      break;
    case 4:
      melonPatch(b);
      house(-1.67, 0.04, 1.03, 0.19);
      house(1.89, -0.27, 0.84, -0.38);
      break;
    case 5:
      pearl(b);
      house(-1.83, 0.36, 0.86, 0.27);
      house(1.67, 0.94, 0.85, -0.35, 0x007f81);
      break;
    case 6:
    case 13:
      ship(b, index === 13);
      house(-1.91, 0.33, 0.72, 0.17);
      house(1.92, 0.42, 0.83, -0.42);
      house(1.25, 1.43, 0.67, -0.54);
      break;
    case 8:
      camp(b);
      house(-1.74, 0.11, 0.75, 0.24);
      house(1.67, 0.56, 0.88, -0.35, 0x357783);
      tree(1.28, -0.79, 1.51, true);
      break;
    case 9:
      b.rod(wood, [0, 0, 0], [0, 2.36, 0], 0.28);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10;
        const x = sin(a) * 1.26;
        const y = 2.34 + cos(3 * a) * 0.22;
        const z = cos(a) * 0.77;
        b.rod(wood, [0, 1.27, 0], [x, y, z], 0.13);
        b.ball(i % 2 ? 0x88ab21 : 0x57972c, x, y, z, 0.76);
        b.ball(0xff980f, x, y - 0.16, z + 0.61, 0.327);
        b.ball(0x487226, x + 0.098, y + 0.12, z + 0.84, 0.176, 0.066, 0.09, 0.46);
        b.ball(0xffdd65, x - 0.14, y - 0.03, z + 0.879, 0.051);
      }
      b.ball(0x8cb632, 0, 2.91, 0, 1.08, 0.77, 0.81);
      house(-1.27, 0.23, 0.94, 0.27);
      house(1.65, 0.23, 0.89, -0.3);
      break;
    case 10:
      b.site(-0.32, -0.13, 0.23, 1, () => clock(b));
      house(-1.58, 0.03, 1.12, 0.19);
      house(1.24, -0.15, 1.21, -0.15);
      house(1.16, 1.18, 0.82, -0.62, 0x296966);
      house(2.05, 0.47, 0.69, -0.4, 0xe5772f);
      break;
    case 11:
      tree(-1.56, -0.13, 1.74, true);
      house(0.18, -0.27, 1.65, 0.1);
      house(1.77, 0.2, 0.86, -0.34);
      house(1.27, 1.31, 0.74, -0.36);
      tree(-1.91, 0.68, 0.95, true);
      break;
    case 12:
      peaks(b, true);
      house(-1.31, 0.18, 0.81, 0.22);
      house(0.23, 0.48, 1, -0.12);
      tree(1.65, 0.46, 1.33, true);
      tree(1.53, 1.48, 0.81, true);
      break;
  }
}
