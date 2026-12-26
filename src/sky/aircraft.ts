import * as T from 'three';
import { group, Parts, type Point } from './model-kit';

const red = 0xf03c37,
  darkRed = 0xba2823,
  butter = 0xffde93,
  white = 0xfff5de,
  gold = 0xffb635,
  bronze = 0xab5b22;
const coffee = 0x522a24,
  ink = 0x292331;
const sides = [-1, 1];
const { cos, sin, PI } = Math;
function ellipse(w: number, d: number, y: number, z = 0): Point[] {
  return Array.from({ length: 24 }, (_, i) => [
    w * cos((i * PI) / 12),
    y,
    z + d * sin((i * PI) / 12),
  ]);
}

// Approximate the sky and a bright cloud bank analytically in view space.
// Both finishes share the same shader and need no environment texture.
function gloss(brass: boolean) {
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: brass ? 0xffc36c : 0xa49794,
    shininess: brass ? 68 : 85,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <envmap_fragment>',
      `
      #include <envmap_fragment>
      vec3 eye = normalize(vViewPosition);
      vec3 ray = reflect(-eye, normal);
      float grazing = 1.0 - clamp(dot(normal, eye), 0., 1.);
      float cloud = 1.0 - smoothstep(.04, .18, abs(ray.y - .23 + .09 * ray.x));
      vec3 sky = vec3(.28,.57,1.) * smoothstep(-.05,.34,ray.y)
                 + vec3(1.,.93,.8) * cloud;
      outgoingLight += sky * (.055 + .58 * grazing * grazing) * specular;
    `,
    );
  };
  return mat;
}

function stud(parts: Parts, x: number, y: number, z: number) {
  parts.add(new T.IcosahedronGeometry(0.009), 0xffc185, x, y, z);
}

export function aircraft(root: T.Group) {
  const brass = gloss(true);
  const metal = new Parts();
  const rubber = new Parts();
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
  metal.path(bronze, 0.048, ellipse(0.383, 0.514, 0.387, 0.09), true);
  metal.path(gold, 0.033, ellipse(0.382, 0.514, 0.418, 0.09), true);
  for (const [z, w, h] of [
    [-0.77, 0.455, 0.438],
    [0.27, 0.41, 0.36],
    [0.84, 0.284, 0.261],
  ] as const) {
    const rim: Point[] = [];
    for (let i = 0; i < 32; i++) {
      const t = (i * PI) / 16;
      rim.push([w * cos(t), h * sin(t), z]);
      stud(metal, (w + 0.005) * cos(t), (h + 0.005) * sin(t), z - 0.019);
    }
    p.path(darkRed, 0.004, rim, true);
  }
  metal.rod(bronze, [0, 0, -1.262], [0, 0, -1.228], 0.362, 0.402);
  metal.rod(coffee, [0, 0, -1.274], [0, 0, -1.261], 0.317);
  metal.add(new T.TorusGeometry(0.351, 0.019, 8, 40), gold, 0, 0, -1.263);
  for (let i = 0; i < 12; i++) {
    const t = (i * PI) / 6;
    metal.rod(
      bronze,
      [0.145 * cos(t), 0.145 * sin(t), -1.273],
      [0.315 * cos(t), 0.315 * sin(t), -1.273],
      0.018,
    );
  }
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
      [0.31, 1, darkRed],
      [0.315, 1, red],
      [0.45, 1, darkRed],
      [0.456, 1, red],
      [0.577, 0.992, darkRed],
      [0.582, 0.992, red],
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
      // Match the 16-point airfoil sections, including the curved trailing edge.
      for (const rib of [0.31, 0.45, 0.577]) {
        for (let i = 1; i <= 7; i++) {
          const angle = (i * PI) / 8;
          stud(metal, s * (w * rib - 0.016), y + h * sin(angle), z - chord * cos(angle));
        }
      }
      p.rod(
        darkRed,
        [s * 0.9 * k, y + h * 0.72, z + (0.228 * chord) / 0.33],
        [s * 1.78 * k, y + h * 0.588, z + (0.228 * chord) / 0.33],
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
    metal.add(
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
      metal.rod(bronze, [s * 1.56, -0.23, z], [s * 1.51, 0.215, z - 0.141], 0.032);
      metal.rod(gold, [s * 1.56, -0.238, z], [s * 1.555, -0.179, z - 0.014], 0.048, 0.037);
      metal.rod(gold, [s * 1.513, 0.154, z - 0.124], [s * 1.51, 0.193, z - 0.136], 0.036, 0.05);
      metal.rod(gold, [s * 1.555, -0.192, z - 0.014], [s * 1.553, -0.162, z - 0.021], 0.04, 0.034);
      p.rod(coffee, [s * 0.45, -0.225, z], [s * 1.516, 0.21, z - 0.14], 0.007);
      p.rod(coffee, [s * 1.546, -0.219, z], [s * 0.44, 0.205, z - 0.14], 0.007);
    }
    metal.rod(gold, [s * 1.86, 0.22, -0.39], [s * 1.86, 0.22, -0.292], 0.044);
    p.rod(coffee, [s * 1.86, 0.22, -0.294], [s * 1.86, 0.22, -0.283], 0.03);
    for (const z of [-0.93, -0.24])
      metal.rod(bronze, [s * 0.263, -0.28, z], [s * 0.386, -0.604, -0.66], 0.036);
    const axle = s * 0.425;
    rubber.add(
      new T.TorusGeometry(0.148, 0.065, 12, 28).scale(1, 1, 1.3).rotateY(PI / 2),
      ink,
      axle,
      -0.592,
      -0.66,
    );
    for (const offset of [-0.032, 0, 0.032]) {
      rubber.add(
        new T.TorusGeometry(offset === 0 ? 0.209 : 0.204, 0.006, 5, 28).rotateY(PI / 2),
        0x413846,
        axle + offset,
        -0.592,
        -0.66,
      );
    }
    metal.rod(bronze, [s * 0.363, -0.592, -0.66], [s * 0.49, -0.592, -0.66], 0.107);
    metal.add(
      new T.TorusGeometry(0.099, 0.012, 6, 24).rotateY(PI / 2),
      gold,
      s * 0.49,
      -0.592,
      -0.66,
    );
    metal.rod(coffee, [s * 0.49, -0.592, -0.66], [s * 0.498, -0.592, -0.66], 0.081);
    metal.oval(gold, s * 0.499, -0.592, -0.66, 0.027, 0.047, 0.047);
    for (let i = 0; i < 6; i++)
      stud(metal, s * 0.5, -0.592 + 0.066 * cos((i * PI) / 3), -0.66 + 0.066 * sin((i * PI) / 3));
  }
  p.rod(coffee, [0, -0.073, 1.332], [0, -0.262, 1.45], 0.021);
  rubber.oval(ink, 0, -0.268, 1.45, 0.043, 0.076, 0.076);
  metal.rod(gold, [-0.049, -0.268, 1.45], [0.049, -0.268, 1.45], 0.032);
  p.rod(coffee, [-0.356, 0.54, -0.231], [0.356, 0.54, -0.231], 0.023);
  for (const s of sides) {
    metal.rod(bronze, [0.251 * s, 0.394, -0.283], [0.293 * s, 0.584, -0.217], 0.025);
    metal.oval(gold, s * 0.293, 0.604, -0.209, 0.045, 0.04, 0.044);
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
  p.finish(root, gloss(false));
  metal.finish(root, brass);
  rubber.finish(
    root,
    new T.MeshPhongMaterial({ vertexColors: true, specular: 0x27202a, shininess: 9 }),
  );
  const rotor = group(root, 0, 0, -1.347);
  const prop = new Parts();
  prop.oval(gold, 0, 0, -0.06, 0.158, 0.158, 0.202, 0, 0, 0, 20);
  prop.add(new T.TorusGeometry(0.148, 0.011, 6, 24), bronze, 0, 0, -0.115);
  prop.rod(gold, [0, 0, -0.27], [0, 0, -0.24], 0.036, 0.056);
  prop.finish(rotor, brass);
  const blades = new Parts();
  for (const s of sides) {
    blades.oval(coffee, 0, s * 0.387, 0, 0.083, 0.36, 0.037, 0, 0.36);
    blades.oval(butter, 0, s * 0.693, 0, 0.049, 0.066, 0.027, 0, 0.36);
  }
  blades.finish(
    rotor,
    new T.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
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
  const streaks = new Parts();
  for (const start of [0, PI]) {
    streaks.add(new T.RingGeometry(0.669, 0.726, 28, 1, start, 1.35), butter);
    streaks.add(new T.RingGeometry(0.738, 0.746, 32, 1, start - 0.34, 1.78), white);
  }
  const glint = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.22,
    side: T.DoubleSide,
    depthWrite: false,
  });
  glint.forceSinglePass = true;
  blur.material.forceSinglePass = true;
  streaks.finish(rotor, glint);
  return rotor;
}
