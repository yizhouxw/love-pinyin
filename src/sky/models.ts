import * as T from 'three';
import { group, Parts, type Point } from './model-kit';

const red = 0xf03c37,
  darkRed = 0xba2823,
  butter = 0xffde93,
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
function ellipse(w: number, d: number, y: number, z = 0): Point[] {
  return Array.from({ length: 24 }, (_, i) => [
    w * cos((i * PI) / 12),
    y,
    z + d * sin((i * PI) / 12),
  ]);
}

function aircraft(root: T.Group, enamel: T.Material) {
  const p = new Parts();
  p.hull(
    [
      [-1.26, 0, 0, coffee],
      [-1.25, 0.365, 0.365, gold],
      [-1.22, 0.405, 0.405, gold],
      [-1.13, 0.422, 0.42, bronze],
      [-1.116, 0.423, 0.421, red],
      [-1, 0.439, 0.43, red],
      [-0.77, 0.455, 0.438, red],
      [-0.48, 0.46, 0.43, red],
      [-0.1, 0.45, 0.4, red],
      [0.27, 0.41, 0.36, red],
      [0.56, 0.355, 0.316, butter],
      [0.68, 0.325, 0.294, red],
      [0.74, 0.31, 0.282, butter],
      [0.84, 0.284, 0.261, red],
      [1.31, 0.155, 0.156, red],
      [1.48, 0.115, 0.115, red],
      [1.56, 0.065, 0.065, red],
      [1.58, 0, 0, red],
    ],
    0,
    0,
  );
  p.oval(coffee, 0, 0.368, 0.09, 0.408, 0.11, 0.563, 0, 0, 0, 32);
  p.path(bronze, 0.048, ellipse(0.383, 0.514, 0.387, 0.09), true);
  p.path(gold, 0.033, ellipse(0.382, 0.514, 0.418, 0.09), true);
  for (const [y, z, w] of [
    [0.22, -0.56, 2],
    [-0.263, -0.412, 1.946],
    [0.012, 1.26, 0.936],
  ] as const) {
    const k = w / 2,
      chord = w < 1 ? 0.258 : 0.332,
      h = w < 1 ? 0.051 : 0.072;
    const stations = [
      [0, 1, red],
      [0.21, 1, red],
      [0.31, 1, red],
      [0.45, 1, darkRed],
      [0.456, 1, red],
      [0.626, 0.987, butter],
      [0.72, 0.973, red],
      [0.755, 0.965, butter],
      [0.844, 0.93, red],
      [0.9, 0.845, red],
      [0.955, 0.637, red],
      [0.985, 0.382, red],
      [1, 0, red],
    ] as const;
    const rows: [number, number, number, number][] = [];
    stations.forEach(([x, a, c], i) => {
      if (i) rows.unshift([-x * w, a * chord, h * a, stations[i - 1]![2]]);
      rows.push([x * w, a * chord, h * a, c]);
    });
    p.hull(rows, y, z, true);
    for (const s of sides) {
      p.rod(
        darkRed,
        [s * 0.9 * k, y + 0.049 * k, z + (0.228 * chord) / 0.33],
        [s * 1.78 * k, y + 0.04 * k, z + (0.228 * chord) / 0.33],
        0.005,
      );
    }
  }
  p.oval(red, 0, 0.21, 1.318, 0.077, 0.412, 0.287, 0, 0, 0.29, 24);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5,
      r = i % 2 ? 0.105 : 0.196;
    star[i ? 'lineTo' : 'moveTo'](r * sin(a), r * cos(a));
  }
  star.closePath();
  for (const s of sides) {
    p.add(
      new T.ExtrudeGeometry(star, {
        depth: 0.012,
        bevelThickness: 0.005,
        bevelSize: 0.006,
        bevelSegments: 2,
      }).rotateY((s * PI) / 2),
      gold,
      0.073 * s,
      0.326,
      1.347,
    );
    p.path(butter, 0.023, [
      [s * 0.406, 0.01, -1.19],
      [s * 0.454, 0.01, -0.84],
      [s * 0.46, 0.01, -0.41],
      [s * 0.441, 0.01, 0.014],
      [s * 0.366, 0.01, 0.5],
      [s * 0.237, 0.01, 1],
      [s * 0.153, 0.01, 1.31],
    ]);
    for (const z of [-0.608, -0.25]) {
      p.rod(bronze, [s * 1.56, -0.23, z], [s * 1.51, 0.215, z - 0.141], 0.032);
      p.rod(gold, [s * 1.56, -0.238, z], [s * 1.555, -0.179, z - 0.014], 0.048, 0.037);
      p.rod(coffee, [s * 0.45, -0.225, z], [s * 1.516, 0.21, z - 0.14], 0.007);
      p.rod(coffee, [s * 1.546, -0.219, z], [s * 0.44, 0.205, z - 0.14], 0.007);
    }
    p.rod(gold, [s * 1.86, 0.22, -0.39], [s * 1.86, 0.22, -0.292], 0.044);
    p.rod(coffee, [s * 1.86, 0.22, -0.294], [s * 1.86, 0.22, -0.283], 0.03);
    for (const z of [-0.93, -0.24])
      p.rod(bronze, [s * 0.263, -0.28, z], [s * 0.386, -0.604, -0.66], 0.036);
    p.oval(ink, s * 0.425, -0.592, -0.66, 0.088, 0.212, 0.212, 0, 0, 0, 20);
    p.rod(bronze, [s * 0.483, -0.592, -0.66], [s * 0.515, -0.592, -0.66], 0.122, 0.097);
    p.oval(gold, s * 0.515, -0.592, -0.66, 0.034, 0.061, 0.061);
    for (let j = 0; j < 7; j++)
      p.oval(0xff8470, s * (0.947 + 0.076 * j), 0.287, -0.558, 0.008, 0.008, 0.008);
  }
  p.rod(coffee, [0, -0.073, 1.332], [0, -0.262, 1.45], 0.021);
  p.oval(ink, 0, -0.268, 1.45, 0.043, 0.076, 0.076);
  p.rod(gold, [-0.049, -0.268, 1.45], [0.049, -0.268, 1.45], 0.032);
  p.rod(coffee, [-0.356, 0.54, -0.231], [0.356, 0.54, -0.231], 0.023);
  for (const s of sides) {
    p.rod(bronze, [0.251 * s, 0.394, -0.283], [0.293 * s, 0.584, -0.217], 0.025);
    p.oval(gold, s * 0.293, 0.604, -0.209, 0.045, 0.04, 0.044);
  }
  p.shade((x, y, z) => {
    const d = Math.abs(x);
    const cockpit = Math.exp(
      -((x / 0.42) ** 2 + ((y - 0.54) / 0.34) ** 2 + ((z - 0.08) / 0.62) ** 2),
    );
    const rootJoint = Math.exp(-(((d - 0.36) / 0.22) ** 2 + ((z + 0.5) / 0.43) ** 2));
    const lowerWing = Math.exp(-(((y + 0.206) / 0.124) ** 2 + ((z + 0.51) / 0.45) ** 2));
    return (1 - 0.51 * cockpit) * (1 - 0.42 * rootJoint) * (1 - 0.39 * lowerWing);
  });
  p.finish(root, enamel);
  const rotor = group(root, 0, 0, -1.347);
  const prop = new Parts();
  prop.oval(gold, 0, 0, -0.06, 0.158, 0.158, 0.202, 0, 0, 0, 20);
  prop.finish(rotor, enamel);
  const blades = new Parts();
  for (const s of sides) {
    blades.oval(coffee, 0, s * 0.387, 0, 0.083, 0.36, 0.037, 0, 0.36);
    blades.oval(butter, 0, s * 0.693, 0, 0.049, 0.066, 0.027, 0, 0.36);
  }
  blades.finish(
    rotor,
    new T.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.36 }),
  );
  const blur = new T.Mesh(
    new T.RingGeometry(0.15, 0.746, 64),
    new T.MeshBasicMaterial({
      color: white,
      transparent: true,
      opacity: 0.145,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  rotor.add(blur);
  return rotor;
}
function pilotFace(head: T.Group, mat: T.Material, enamel: T.Material) {
  const p = new Parts(),
    glass = new Parts();
  p.oval(fur, 0, 0, 0, 0.473, 0.429, 0.411, 0, 0, 0, 32);
  p.oval(white, 0, -0.135, -0.324, 0.251, 0.17, 0.144, 0, 0, 0, 24);
  p.oval(coffee, 0, -0.159, -0.456, 0.077, 0.044, 0.015);
  p.oval(0xff7766, 0, -0.182, -0.464, 0.055, 0.023, 0.01);
  p.path(coffee, 0.011, [
    [-0.115, -0.13, -0.449],
    [-0.071, -0.15, -0.458],
    [0, -0.16, -0.468],
    [0.071, -0.15, -0.458],
    [0.115, -0.13, -0.449],
  ]);
  p.oval(ink, 0, -0.087, -0.473, 0.062, 0.041, 0.039);
  p.oval(white, 0.016, -0.073, -0.506, 0.016, 0.009, 0.005);
  // Aviator bonnet, double piping, strap and buckle.
  p.oval(leather, 0, 0.064, 0.111, 0.465, 0.41, 0.353, 0, 0, 0, 32);
  p.oval(coffee, 0, 0.247, 0.014, 0.438, 0.231, 0.33, 0, 0, 0, 28);
  for (const s of sides) {
    const seam: Point[] = Array.from({ length: 16 }, (_, i) => {
      const a = -0.58 + i * 0.136;
      return [0.086 * s, 0.064 + 0.406 * sin(a), 0.111 + 0.348 * cos(a)];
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
  glass.finish(head, enamel);
  const eyes = group(head, 0, 0.002, 0);
  const e = new Parts();
  for (const s of sides) {
    e.oval(ink, s * 0.191, 0, -0.381, 0.073, 0.096, 0.039, 0, -s * 0.4, 0, 20);
    e.oval(white, s * 0.181 + 0.016, 0.033, -0.417 - s * 0.007, 0.021, 0.022, 0.009);
    e.oval(butter, s * 0.185 - 0.018, -0.036, -0.416 + s * 0.008, 0.009, 0.009, 0.005);
  }
  e.finish(eyes, enamel);
  return eyes;
}

function arm(parent: T.Group, s: number, mat: T.Material) {
  const shoulder = group(parent, s * 0.252, 0.527, 0.122);
  const p = new Parts();
  p.oval(fur, 0.148 * s, 0, 0, 0.213, 0.101, 0.113);
  p.oval(coffee, 0.342 * s, 0, 0, 0.14, 0.121, 0.113);
  p.oval(0xf19577, 0.345 * s, 0, -0.103, 0.058, 0.067, 0.017);
  for (let i = -1; i <= 1; i++) {
    p.oval(coffee, 0.424 * s, i * 0.068, 0, 0.069, 0.064, 0.084);
    p.oval(0xffaf92, 0.435 * s, i * 0.068, -0.079, 0.026, 0.022, 0.012);
  }
  p.finish(shoulder, mat);
  return shoulder;
}
// Elliptical cloth cross sections with a travelling wave and separated tassels.
function scarf(parent: T.Group) {
  const strips = Array.from({ length: 2 }, (_, i) => {
    const geo = new T.PlaneGeometry(1, 1, 12, 30);
    const pos = geo.getAttribute('position') as T.BufferAttribute;
    pos.setUsage(T.DynamicDrawUsage);
    const mesh = new T.Mesh(
      geo,
      new T.MeshPhongMaterial({ color: i ? 0x06a6ab : aqua, side: T.DoubleSide }),
    );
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
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  const rotor = aircraft(root, enamel);
  const body = group(root);
  const coat = new Parts();
  coat.oval(coffee, 0, 0.42, 0.14, 0.319, 0.301, 0.292);
  coat.oval(0x008489, 0, 0.535, 0.135, 0.367, 0.105, 0.339);
  coat.oval(aqua, 0, 0.578, 0.147, 0.366, 0.081, 0.36);
  coat.oval(aqua, -0.14, 0.59, 0.449, 0.127, 0.103, 0.103);
  coat.finish(body, mat);
  const head = group(body, 0, 0.91, 0.15);
  const eyes = pilotFace(head, mat, enamel);
  const arms = sides.map((s) => arm(body, s, mat));
  const flutter = scarf(body);
  function animate(t: number, bank: number, joy: number, greeting: boolean) {
    const sway = sin(2.27 * t);
    rotor.rotation.z = t * 48;
    body.position.y = 0.016 * sway + 0.1 * joy;
    head.rotation.set(
      0.088 + 0.037 * sin(3 * t) + 0.17 * joy,
      (1 - joy) * ((greeting ? 0.48 : 0.67 * sin(t * 1.36)) + 0.43 * bank) + 2.12 * joy,
      0.064 * sway - 0.16 * bank + 0.1 * joy,
      'YXZ',
    );
    eyes.scale.y = 1 - 0.958 * Math.max(0, cos(t * 2.04 - 2.3)) ** 96;
    arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      const wave = greeting && !i ? 1 : joy;
      a.rotation.set(
        0,
        (1 - wave) * s * 1.449,
        s * (-0.121 + wave * (1.02 + 0.22 * sin(8 * t))),
        'YZX',
      );
    });
    flutter(t, bank);
  }
  animate(0, 0, 0, false);
  return { root, animate };
}
