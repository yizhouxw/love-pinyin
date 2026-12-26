import { Fleece } from './fleece';
import * as T from 'three';
import { group, Parts, type Point } from './model-kit';

const milk = 0xfff9ec,
  butter = 0xffdea1,
  gold = 0xffb62f,
  leather = 0x794029,
  ink = 0x351f24;
const sides = [-1, 1];
const { sin, cos, PI } = Math;

function goggles(p: Parts) {
  const band: Point[] = Array.from({ length: 32 }, (_, i) => {
    const a = (i * PI) / 16;
    return [0.657 * sin(a), 0.758, 0.657 * cos(a)];
  });
  p.path(leather, 0.079, band, true);
  p.path(
    0xc47c45,
    0.017,
    band.map(([x, y, z]) => [x * 1.059, y - 0.051, z * 1.059]),
    true,
  );
  for (const s of sides) {
    p.oval(leather, 0.298 * s, 0.884, 0.32, 0.297, 0.155, 0.269, 0, 0, 0.54, 20);
    const axis = new T.Vector3(0.267 * s, 0.787, 0.554).normalize();
    const point = (r: number): Point =>
      new T.Vector3(0.298 * s, 0.884, 0.32).addScaledVector(axis, r).toArray();
    p.rod(0xa76023, point(0.06), point(0.165), 0.243);
    p.rod(0x213760, point(0.155), point(0.179), 0.213);
    p.add(
      new T.TorusGeometry(0.218, 0.032, 8, 24).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis),
      ),
      gold,
      ...point(0.178),
    );
    const [x, y, z] = point(0.177);
    p.oval(
      0x7fbbfd,
      x - 0.065,
      y + 0.044,
      z - 0.061 + s * 0.031,
      0.071,
      0.018,
      0.035,
      0.25,
      -0.25,
      0.72,
    );
    p.oval(gold, s * 0.704, 0.744, 0.127, 0.062, 0.095, 0.085);
  }
  p.rod(gold, [-0.123, 0.972, 0.425], [0.123, 0.972, 0.425], 0.038);

  // A rolled brass bell, with a recessed amber throat.
  const profile = [
    [0.066, 0],
    [0.071, 0.17],
    [0.098, 0.28],
    [0.157, 0.386],
    [0.235, 0.444],
    [0.254, 0.464],
    [0.248, 0.485],
    [0.224, 0.487],
    [0.153, 0.43],
    [0.083, 0.34],
    [0.04, 0.21],
    [0, 0.18],
  ];
  const axis = new T.Vector3(-0.637, 0.62, 0.51).normalize();
  const start = new T.Vector3(-0.548, 0.894, -0.105);
  const mount = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis);
  p.add(
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      24,
    ).applyQuaternion(mount),
    gold,
    ...start.toArray(),
  );
  p.add(
    new T.TorusGeometry(0.236, 0.022, 8, 24).rotateX(-PI / 2).applyQuaternion(mount),
    0xffdf77,
    ...start.clone().addScaledVector(axis, 0.478).toArray(),
  );
  p.rod(
    0x904722,
    start.clone().addScaledVector(axis, 0.284).toArray(),
    start.clone().addScaledVector(axis, 0.32).toArray(),
    0.084,
    0.084,
  );
  p.oval(gold, -0.548, 0.884, -0.105, 0.119, 0.111, 0.117);
}

function wing(root: T.Group, s: number, mat: T.Material) {
  const pivot = group(root, 0.81 * s, 0.024, -0.077);
  const p = new Parts();
  const plumage = new Fleece(193);
  p.oval(0xffe1a2, 0.3 * s, 0, 0, 0.401, 0.258, 0.139, s * 0.25);
  for (let i = 0; i < 3; i++) {
    const x = 0.378 + i * 0.077,
      y = -0.164 + i * 0.198;
    plumage.oval(
      0xffefdc,
      425,
      0.067,
      [x * s, y, 0],
      [0.309 + i * 0.071, 0.132, 0.138],
      [s * 0.88, 0.34, 0.1],
      (i * 0.31 - 0.092) * s,
    );
    p.oval(
      0xffefd5,
      x * s,
      y,
      0,
      0.309 + i * 0.071,
      0.132,
      0.138,
      (i * 0.31 - 0.092) * s,
      0,
      0,
      16,
    );
    p.oval(
      milk,
      (x - 0.172) * s,
      y * 0.59,
      0.087,
      0.191 + i * 0.029,
      0.105,
      0.091,
      (i * 0.224 - 0.21) * s,
    );
  }
  p.shade((x) => 0.6 + 0.4 * Math.min(1, Math.abs(x) * 3));
  plumage.attach(pivot);
  p.finish(pivot, mat);
  return pivot;
}

// Local +Z faces the camera. Project the label at (0, -0.2, 0.98) on the unpainted belly.
export function makeFriend() {
  const root = new T.Group();
  const plush = new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x382d28 });
  const gloss = new T.MeshPhongMaterial({ vertexColors: true, shininess: 36, specular: 0x615042 });
  new Fleece(1570)
    .oval(0xfff4db, 14500, 0.091, [0, 0, 0], [1, 1, 1], [0.13, -0.63, -0.1])
    .attach(root);
  const cloud = new Parts();
  cloud.oval(milk, 0, 0, 0, 1, 1, 1, 0, 0, 0, 32);
  for (let i = 0; i < 24; i++) {
    const a = (2 * PI * i) / 24;
    const r = 0.171 + 0.017 * sin(i * 7);
    cloud.oval(
      milk,
      (1 - r + 0.022) * cos(a),
      (1 - r + 0.022) * sin(a),
      0.074,
      r,
      r + 0.029,
      0.181,
      a,
      0,
      0,
      8,
    );
  }
  for (const s of sides) {
    cloud.oval(
      0xff9792,
      s * 0.499,
      0.414,
      0.825,
      0.144,
      0.078,
      0.033,
      -0.13 * s,
      s * 0.57,
      -0.416,
      16,
    );
    cloud.oval(0xffc0ad, s * 0.509, 0.434, 0.842, 0.073, 0.019, 0.012, 0, s * 0.57, -0.416);
    cloud.oval(0xffb842, s * 0.374, -0.894, 0.026, 0.126, 0.212, 0.142, s * 0.31);
    cloud.oval(butter, s * 0.406, -1, 0.101, 0.103, 0.095, 0.079);
  }
  cloud.shade(
    (x, y, z) =>
      1.01 +
      0.28 * Math.max(0, -y) -
      0.39 * Math.exp(-(((y - 0.759) / 0.094) ** 2)) -
      0.19 * Math.exp(-(((Math.abs(x) - 0.89) / 0.19) ** 2 + (z / 0.35) ** 2)),
  );
  cloud.finish(root, plush);
  const cap = new Parts();
  goggles(cap);
  cap.finish(root, gloss);
  const face = group(root, 0, 0.56, 0.835);
  const smile = new Parts();
  smile.oval(0x6d211b, 0, -0.081, 0.114, 0.119, 0.111, 0.033, 0, 0, -0.51, 20);
  smile.oval(0xff7e77, 0, -0.113, 0.153, 0.081, 0.064, 0.021, 0, 0, -0.51, 16);
  const expression = new T.MeshLambertMaterial({ vertexColors: true });
  const mouth = group(root, 0, 0.56, 0.835);
  smile.finish(mouth, expression);
  const eyes = new Parts();
  for (const s of sides) {
    eyes.path(ink, 0.037, [
      [s * 0.186, -0.03, 0.041],
      [s * 0.226, 0.036, -0.016],
      [s * 0.285, 0.054, -0.048],
      [s * 0.351, 0.029, -0.056],
      [s * 0.39, -0.038, -0.019],
    ]);
  }
  eyes.finish(face, expression);
  const wings = sides.map((s) => wing(root, s, plush));
  function animate(t: number, joy: number) {
    const beat = sin(7.2 * t);
    wings.forEach((pivot, i) => {
      pivot.rotation.z = sides[i]! * (0.066 + 0.395 * beat + joy * (0.37 + 0.183 * sin(14.4 * t)));
      pivot.rotation.y = sides[i]! * 0.208 * cos(7.2 * t);
    });
    const blink = Math.max(0, cos(t * 2.1 - 1.13)) ** 112;
    face.scale.y = 1 - 0.58 * blink + 0.093 * joy;
    face.position.z = 0.835 + 0.018 * blink;
    mouth.scale.y = 1 + 0.134 * joy;
  }
  animate(0, 0);
  return { root, animate };
}
