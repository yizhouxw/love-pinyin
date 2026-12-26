import { grain } from './surfaces';
import { aircraft } from './aircraft';
import { Fleece, knit } from './fleece';
import * as T from 'three';
import { group, Parts, type Point } from './model-kit';

const butter = 0xffde93,
  white = 0xfff5de,
  gold = 0xffb635,
  bronze = 0xab5b22;
const fur = 0xe96929,
  coffee = 0x522a24,
  leather = 0x85432e,
  ink = 0x291820,
  aqua = 0x10bdb6;
const sides = [-1, 1];
const { cos, sin, PI } = Math;
function pilotFace(head: T.Group, mat: T.Material, enamel: T.Material) {
  const p = new Parts(),
    glass = new Parts();
  p.oval(fur, 0, 0, 0, 0.473, 0.429, 0.411, 0, 0, 0, 32);
  p.oval(white, 0, -0.135, -0.324, 0.251, 0.17, 0.144, 0, 0, 0, 24);
  const mouth = group(head, 0, -0.155, -0.456);
  const smile = new Parts();
  smile.oval(coffee, 0, -0.004, 0, 0.077, 0.044, 0.015);
  smile.oval(0xff7766, 0, -0.027, -0.008, 0.055, 0.023, 0.01);
  smile.finish(mouth, mat);
  p.path(coffee, 0.011, [
    [-0.115, -0.13, -0.449],
    [-0.071, -0.15, -0.458],
    [0, -0.16, -0.468],
    [0.071, -0.15, -0.458],
    [0.115, -0.13, -0.449],
  ]);
  p.oval(ink, 0, -0.087, -0.473, 0.062, 0.041, 0.039);
  p.oval(white, 0.016, -0.073, -0.506, 0.016, 0.009, 0.005);
  const hair = new Fleece();
  hair.oval(0xd95b20, 18500, 0.046, [0, 0, 0], [0.473, 0.429, 0.411], [0, -0.35, 0.63]);
  hair.oval(0xffeacc, 3300, 0.02, [0, -0.135, -0.324], [0.251, 0.17, 0.144], [0, -0.46, 0.12]);
  // Aviator bonnet, double piping, strap and buckle.
  p.oval(leather, 0, 0.064, 0.111, 0.465, 0.41, 0.353, 0, 0, 0, 52);
  p.oval(0x693320, 0, 0.247, 0.014, 0.438, 0.231, 0.33, 0, 0, 0, 36);
  for (const s of sides) {
    hair.oval(
      white,
      3700,
      0.05,
      [s * 0.39, 0.315, 0.046],
      [0.161, 0.222, 0.109],
      [s * 0.57, 0.66, -0.12],
      -s * 0.61,
      -s * 0.31,
    );
    hair.oval(
      fur,
      2600,
      0.045,
      [s * 0.38, 0.3, 0.077],
      [0.145, 0.183, 0.106],
      [s * 0.38, 0.49, 0.22],
      -s * 0.61,
      -s * 0.31,
    );
    hair.oval(
      0xac4325,
      1100,
      0.022,
      [s * 0.39, 0.312, -0.017],
      [0.105, 0.136, 0.079],
      [s * 0.4, 0.31, 0],
      -s * 0.61,
      -s * 0.31,
    );
    hair.oval(
      white,
      3400,
      0.044,
      [s * 0.304, -0.127, -0.225],
      [0.178, 0.145, 0.109],
      [s * 0.85, -0.36, 0.17],
      s * 0.24,
      -s * 0.6,
    );
    hair.oval(
      white,
      680,
      0.017,
      [s * 0.209, 0.127, -0.347],
      [0.093, 0.049, 0.035],
      [s * 0.81, 0.27, 0],
      -s * 0.12,
      -s * 0.46,
    );
    const seam: Point[] = Array.from({ length: 16 }, (_, i) => {
      const a = -0.58 + i * 0.136;
      return [0.086 * s, 0.064 + 0.405 * sin(a), 0.111 + 0.349 * cos(a)];
    });
    p.path(coffee, 0.012, seam);
    for (let i = 0; i < 15; i++) {
      const [x, y, z] = seam[i]!,
        [, y2, z2] = seam[i + 1]!;
      p.rod(
        0xffbf6b,
        [x, y, z + 0.012],
        [x, y * 0.39 + y2 * 0.61, z * 0.39 + z2 * 0.61 + 0.012],
        0.006,
      );
    }
    p.oval(white, s * 0.39, 0.315, 0.046, 0.161, 0.222, 0.109, -s * 0.61, -s * 0.31, 0, 20);
    p.oval(fur, s * 0.38, 0.3, 0.077, 0.145, 0.183, 0.106, -s * 0.61, -s * 0.31);
    p.oval(0x983d25, s * 0.39, 0.312, -0.017, 0.105, 0.136, 0.079, -s * 0.61, -s * 0.31);
    p.oval(0xffb287, s * 0.382, 0.306, -0.061, 0.077, 0.095, 0.051, -s * 0.61, -s * 0.31);
    p.path(coffee, 0.054, [
      [0, -0.09, 0.432],
      [s * 0.233, -0.092, 0.39],
      [s * 0.412, -0.062, 0.229],
      [s * 0.453, 0.04, 0.033],
      [s * 0.364, 0.222, -0.177],
      [s * 0.24, 0.297, -0.233],
    ]);
    p.path(0xa05831, 0.035, [
      [0, -0.09, 0.454],
      [s * 0.233, -0.092, 0.409],
      [s * 0.439, -0.062, 0.239],
      [s * 0.469, 0.04, 0.033],
      [s * 0.388, 0.222, -0.177],
      [s * 0.24, 0.297, -0.233],
    ]);
    for (const a of [-1, 1]) {
      p.rod(
        gold,
        [s * (0.134 + a * 0.038), -0.157, 0.471 - a * 0.012],
        [s * (0.134 + a * 0.038), -0.024, 0.471 - a * 0.012],
        0.012,
      );
      p.rod(
        gold,
        [s * 0.096, -0.09 + a * 0.063, 0.483],
        [s * 0.172, -0.09 + a * 0.063, 0.459],
        0.012,
      );
    }
    for (let k = 0; k < 8; k++) {
      const at = (u: number): Point => [
        s * 0.475 * sin(u),
        -0.09 + 0.045 * u * u,
        0.09 + 0.401 * cos(u),
      ];
      p.rod(0xe2a363, at(0.44 + k * 0.095), at(0.5 + k * 0.095), 0.0048);
    }
    p.oval(bronze, s * 0.476, 0.052, 0.029, 0.035, 0.079, 0.071);
    glass.oval(gold, s * 0.493, 0.052, 0.029, 0.028, 0.058, 0.054);
    p.oval(white, s * 0.304, -0.127, -0.225, 0.178, 0.145, 0.109, s * 0.24, -s * 0.6);
    p.oval(0xb63d1d, s * 0.227, -0.033, -0.336, 0.14, 0.142, 0.045, -s * 0.26, -s * 0.54);
    p.oval(white, s * 0.209, 0.127, -0.347, 0.093, 0.049, 0.035, -s * 0.12, -s * 0.46);
    p.oval(0xff9180, s * 0.301, -0.106, -0.338, 0.064, 0.035, 0.017, 0, -s * 0.6);
    const center = new T.Vector3(s * 0.18, 0.345, -0.249);
    const axis = new T.Vector3(s * 0.28, 0.67, -0.69).normalize();
    const point = (r: number): Point => center.clone().addScaledVector(axis, r).toArray();
    p.rod(coffee, point(-0.081), point(0.033), 0.174);
    glass.rod(bronze, point(0.025), point(0.087), 0.153);
    glass.add(
      new T.TorusGeometry(0.135, 0.023, 8, 24).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis),
      ),
      gold,
      ...point(0.088),
    );
    glass.rod(0x264171, point(0.084), point(0.096), 0.127);
    const shine = point(0.098);
    glass.oval(
      0x91cdff,
      shine[0] + 0.039,
      shine[1] + 0.029,
      shine[2] + s * 0.016 + 0.028,
      0.035,
      0.012,
      0.012,
      -0.48,
    );
  }
  glass.rod(gold, [-0.071, 0.371, -0.31], [0.071, 0.371, -0.31], 0.025);
  p.shade((x, y, z) => {
    const goggles = Math.exp(
      -(((Math.abs(x) - 0.18) / 0.19) ** 2 + ((y - 0.3) / 0.14) ** 2 + ((z + 0.25) / 0.18) ** 2),
    );
    const collar = Math.exp(-(((y + 0.4) / 0.12) ** 2));
    return (1 - 0.54 * goggles) * (1 - 0.36 * collar);
  });
  p.finish(head, mat);
  hair.attach(head);
  glass.finish(head, enamel);
  const eyes = group(head, 0, 0.002, -0.014);
  const e = new Parts();
  for (const s of sides) {
    e.oval(ink, s * 0.191, 0, -0.381, 0.084, 0.103, 0.043, 0, -s * 0.4, 0, 20);
    e.oval(white, s * 0.181 + 0.016, 0.033, -0.43 + s * 0.003, 0.024, 0.024, 0.009);
    e.oval(butter, s * 0.185 - 0.018, -0.036, -0.429 + s * 0.002, 0.009, 0.009, 0.005);
  }
  e.finish(eyes, enamel);
  return { eyes, mouth };
}

function arm(parent: T.Group, s: number, mat: T.Material) {
  // Keep the elbow outside the cheeks while the forearm swings upwards.
  const shoulder = group(parent, s * 0.34, 0.578, 0.122);
  const sleeve = new Parts();
  sleeve.oval(fur, 0.205 * s, 0, 0, 0.284, 0.096, 0.108);
  sleeve.finish(shoulder, mat);
  new Fleece(704)
    .oval(0xd65a25, 1900, 0.03, [0.205 * s, 0, 0], [0.284, 0.096, 0.108], [s * 0.64, -0.21, 0])
    .attach(shoulder);
  const elbow = group(shoulder, s * 0.416, 0, 0);
  const p = new Parts();
  p.oval(coffee, 0.119 * s, 0, 0, 0.164, 0.121, 0.113);
  p.oval(0xf19577, 0.135 * s, 0, -0.103, 0.058, 0.067, 0.017);
  for (let i = -1; i <= 1; i++) {
    p.oval(coffee, 0.214 * s, i * 0.068, 0, 0.069, 0.064, 0.084);
    p.oval(0xffaf92, 0.225 * s, i * 0.068, -0.079, 0.026, 0.022, 0.012);
  }
  p.finish(elbow, mat);
  new Fleece(705)
    .oval(coffee, 1400, 0.021, [0.119 * s, 0, 0], [0.164, 0.121, 0.113], [s * 0.86, 0, 0.02])
    .attach(elbow);
  return { shoulder, elbow, s };
}
// Elliptical cloth cross sections with a travelling wave and separated tassels.
function scarf(parent: T.Group) {
  const strips = Array.from({ length: 2 }, (_, i) => {
    const geo = new T.PlaneGeometry(1, 1, 12, 30);
    const pos = geo.getAttribute('position') as T.BufferAttribute;
    pos.setUsage(T.DynamicDrawUsage);
    const mesh = new T.Mesh(geo, knit(i ? 0x06a6ab : aqua));
    mesh.frustumCulled = false;
    parent.add(mesh);
    const fringe = new Parts();
    for (let j = -2; j <= 2; j++)
      fringe.oval(
        i ? 0x15bac0 : 0x46dfd1,
        0,
        j * 0.04,
        0,
        0.014,
        0.018,
        0.088 + 0.022 * cos(j * 4),
      );
    const end = group(parent);
    fringe.finish(end, new T.MeshLambertMaterial({ vertexColors: true }));
    return { geo, pos, end };
  });
  return (t: number, bank: number) => {
    strips.forEach(({ geo, pos, end }, i) => {
      for (let j = 0; j <= 30; j++) {
        const u = j / 30,
          phase = 11 * u - 6 * t + i * 0.9;
        const x = -0.14 - u * (0.62 - 0.235 * i + 0.28 * bank) + 0.118 * u * sin(phase * 0.75);
        const y = 0.59 + 0.24 * u - 0.201 * u * i + 0.087 * u * sin(phase);
        const z = 0.432 + u * (1.28 - 0.114 * i);
        const twist = 0.42 + 0.68 * sin(phase * 0.61);
        if (j === 30) {
          end.position.set(x, y, z + 0.04);
          end.rotation.set(-0.26 * cos(phase), -0.42, twist);
        }
        for (let k = 0; k <= 12; k++) {
          const a = (k * PI) / 6,
            w = 0.023 * cos(a),
            h = (0.098 + 0.014 * sin(phase)) * sin(a);
          pos.setXYZ(
            j * 13 + k,
            x + w * cos(twist) - h * sin(twist),
            y + h * cos(twist) + w * sin(twist),
            z,
          );
        }
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    });
  };
}

export function makePilot() {
  const root = new T.Group();
  const enamel = new T.MeshPhongMaterial({ vertexColors: true, shininess: 39, specular: 0x777062 });
  const mat = grain(
    new T.MeshPhongMaterial({ vertexColors: true, shininess: 21, specular: 0x644536 }),
    'hide',
  );
  const rotor = aircraft(root);
  const body = group(root);
  const coat = new Parts();
  coat.oval(coffee, 0, 0.42, 0.14, 0.319, 0.301, 0.292);
  coat.oval(0x008489, 0, 0.535, 0.135, 0.367, 0.105, 0.339);
  coat.oval(aqua, 0, 0.578, 0.147, 0.366, 0.081, 0.36);
  coat.oval(aqua, -0.14, 0.59, 0.449, 0.127, 0.103, 0.103);
  coat.finish(body, mat);
  const head = group(body, 0, 1.077, 0.15);
  head.scale.setScalar(1.18);
  new Fleece(321)
    .oval(aqua, 3400, 0.022, [0, 0.578, 0.147], [0.366, 0.081, 0.36], [0.73, 0.13, 0.16])
    .attach(body);
  const { eyes, mouth } = pilotFace(head, mat, enamel);
  const arms = sides.map((s) => arm(body, s, mat));
  const flutter = scarf(body);
  function animate(t: number, bank: number, burst: number, greeting: boolean, speech?: number) {
    mouth.scale.y = speech === undefined ? 1 : 0.36 + speech * 1.44;
    // The celebration timer counts down from one. Ease into the pose before settling back.
    const joy = greeting
      ? 0
      : T.MathUtils.smoothstep(burst, 0, 0.7) * (1 - T.MathUtils.smoothstep(burst, 0.75, 1));
    const turn = greeting ? 0 : bank;
    const sway = sin(2.27 * t);
    rotor.rotation.z = t * 48;
    body.position.y = 0.016 * sway + 0.1 * joy;
    head.rotation.set(
      0.088 + 0.037 * sin(3 * t) + 0.17 * joy,
      (1 - joy) * ((greeting ? 0.48 : 0.67 * sin(t * 1.36)) + 0.43 * turn) + 2.12 * joy,
      0.064 * sway - 0.16 * turn + 0.1 * joy,
      'YXZ',
    );
    eyes.scale.y = 1 - 0.958 * Math.max(0, cos(t * 2.04 - 2.3)) ** 96;
    arms.forEach(({ shoulder, elbow, s }, i) => {
      const hello = greeting && !i;
      const lift = hello ? 1 : joy;
      const swing = sin(7 * t + i * 0.45);
      const reach = hello ? -0.68 : 0;
      shoulder.rotation.set(
        0,
        s * (1.02 * (1 - lift) + reach * lift),
        s * (-0.035 + lift * (0.21 + 0.045 * swing)),
        'YZX',
      );
      elbow.rotation.z = s * lift * (0.72 + 0.24 * sin(7 * t - 0.45 + i * 0.45));
    });
    flutter(t, bank);
  }
  animate(0, 0, 0, false);
  return { root, animate, head, arms };
}
