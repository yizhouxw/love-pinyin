import * as T from 'three';
import { isles } from './course';
import { greeting, passage, type Shot } from './voyage';
import { makePilot } from './models';
import { cumulus, cloudBank } from './atmosphere';
import { makeIsland, makeBalloon } from './islands';
import { makeFriend } from './friend';

const { sin, cos, PI, min, max, exp } = Math;
const clamp = (n: number) => max(0, min(n, 1));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export type WorldState = {
  shot?: Shot;
  ring: number;
  level: number;
  ready: boolean;
  view: 'rings' | 'dock' | 'hunt' | 'glide' | 'finish';
  theme: number;
  step: number;
  count: number;
  tone: number;
  frozen: boolean;
  approach: number;
  highlight: number;
  joy: boolean;
};
export function altitude(tone: number, u: number) {
  switch (tone) {
    case 0:
      return 0.415;
    case 1:
      return 0.69 - 0.38 * u;
    case 2:
      return 0.435 + 0.285 * sin(u * PI) - 0.13 * u;
    default:
      return 0.3 + 0.405 * u;
  }
}
function clear(object: T.Object3D) {
  object.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
      o.geometry.dispose();
      const mats: T.Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.dispose();
    }
  });
  object.removeFromParent();
}

function ribbon(color: number, opacity: number, segments: number) {
  const geo = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3);
  geo.setAttribute('position', points);
  const index: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  geo.setIndex(index);
  const line = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  line.frustumCulled = false;
  function write(i: number, x: number, y: number, z: number, w: number) {
    points.setXYZ(i * 2, x, y + w, z);
    points.setXYZ(i * 2 + 1, x, y - w, z);
    if (i === segments) points.needsUpdate = true;
  }
  return { line, write };
}

function mountain(layer: number) {
  const geo = new T.BufferGeometry(),
    positions: number[] = [],
    colors: number[] = [];
  const color = new T.Color([0xa6d8f7, 0x84badd, 0x71adc5][layer]);
  const pale = new T.Color(0xe7f9ff);
  function ridge(x: number) {
    return (
      0.246 +
      sin(28 * x + layer) * 0.051 +
      sin(x * 59 + layer) * 0.028 +
      cos(119 * x) * 0.009 +
      cos(x * 503) * 0.002 -
      layer * 0.065
    );
  }
  for (let i = 0; i < 350; i++) {
    const x = i / 350,
      next = (i + 1) / 350,
      y = ridge(x);
    for (const [px, py] of [
      [x, y],
      [x, 0],
      [next, 0],
      [next, 0],
      [next, ridge(next)],
      [x, y],
    ] as const) {
      positions.push(px - 0.5, py - 0.5, 0);
      colors.push(
        ...color
          .clone()
          .lerp(pale, py ? 0 : 1)
          .toArray(),
      );
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
  );
}

export class SkyWorld {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(44, 1, 0.1, 125);
  private pilot = makePilot();
  private friends = Array.from({ length: 4 }, () => makeFriend());
  private land: ReturnType<typeof makeIsland>[] = [];
  private banks = [cumulus(1023), cumulus(718)];
  private clouds = Array.from({ length: 20 }, (_, i) => cloudBank(this.banks[i % 2]!, i * 3.531));
  private ridges = [0, 1, 2].map(mountain);
  private balloon = makeBalloon();
  private winds = [ribbon(0xffac29, 0.22, 64), ribbon(0xffec8c, 0.63, 64), ribbon(0xfffbd3, 1, 64)];
  private trails = [ribbon(0xffffff, 0.62, 20), ribbon(0xffffff, 0.62, 20)];
  private drops = Array.from(
    { length: 13 },
    () =>
      new T.Mesh(
        new T.SphereGeometry(1, 12, 8),
        new T.MeshPhongMaterial({
          color: 0xffcf23,
          emissive: 0xbf670c,
          specular: 0xfffcde,
          shininess: 18,
        }),
      ),
  );
  private sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xfff4ab }),
    60,
  );
  private halo = new T.Mesh(
    new T.TorusGeometry(1, 0.055, 8, 64),
    new T.MeshBasicMaterial({ color: 0xffdb42 }),
  );
  private resize: ResizeObserver;
  private reduce = matchMedia('(prefers-reduced-motion: reduce)');
  private w = 1;
  private h = 1;
  private frame = 0;
  private last = 0;
  private time = 0;
  private site = -1;
  private origin?: ReturnType<typeof makeIsland>;
  private lastView = '';
  private lastStep = -1;
  private x = 0.5;
  private y = 0.8;
  private yaw = 0;
  private roll = 0;
  private bank = 0;
  private u = 0;
  private goal = 0;
  private burst = 0;
  private launch = 0;
  private gate = new T.Group();
  private gateAge = 0;
  private following = false;
  private lastRing = -1;
  private ringX = 0.5;
  private ringY = 0.5;
  private velocity = 0;
  private travel = 0;
  private planeSize = 0;
  private direction: T.Vector2 | null = null;
  private anchors: { x: number; y: number; r: number }[] = [];
  private wasHappy = false;
  constructor(
    private canvas: HTMLCanvasElement,
    private state: () => WorldState,
    private reached: () => void,
    private note: () => void,
    private crossed: () => void,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.camera.position.set(0, 0, 9);
    this.scene.fog = new T.FogExp2(0xd4f2ff, 0.015);
    const key = new T.DirectionalLight(0xffedd2, 2.52);
    key.position.set(-5, 8, 5);
    const rim = new T.DirectionalLight(0xffe7bb, 1.49);
    rim.position.set(3, 4, -6);
    const trim = new T.MeshPhongMaterial({ color: 0xffb52a, emissive: 0xb45103, shininess: 36 });
    this.gate.add(new T.Mesh(new T.TorusGeometry(1, 0.083, 12, 72), trim));
    for (const radius of [0.89, 1.13])
      this.gate.add(
        new T.Mesh(
          new T.TorusGeometry(radius, 0.018, 6, 72),
          new T.MeshBasicMaterial({ color: 0xfff6b7 }),
        ),
      );
    for (let i = 0; i < 12; i++) {
      const jewel = new T.Mesh(
        new T.OctahedronGeometry(0.12),
        new T.MeshBasicMaterial({ color: i % 3 ? 0xfffeec : 0x06f8df }),
      );
      jewel.position.set(cos((i * PI) / 6), sin((i * PI) / 6), 0.065);
      this.gate.add(jewel);
    }
    this.scene.add(
      this.gate,
      new T.HemisphereLight(0xebf6ff, 0xafa2b1, 1.83),
      key,
      rim,
      this.pilot.root,
      this.balloon,
      this.halo,
      this.sparks,
      ...this.ridges,
      ...this.friends.map((f) => f.root),
      ...this.clouds,
      ...this.drops,
      ...this.winds.map((i) => i.line),
      ...this.trails.map((i) => i.line),
    );
    this.sparks.frustumCulled = false;
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
    this.fit();
    this.frame = requestAnimationFrame(this.draw);
  }
  private fit() {
    this.w = max(1, this.canvas.clientWidth);
    this.h = max(1, this.canvas.clientHeight);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      min(window.devicePixelRatio, 2, Math.sqrt(2200000 / (this.w * this.h))),
    );
    this.renderer.setSize(this.w, this.h, false);
  }
  private units(z: number) {
    return ((9 - z) * 0.80805) / this.h;
  }
  private place(o: T.Object3D, x: number, y: number, z: number, size: number) {
    const p = this.units(z);
    o.position.set((x - 0.5) * p * this.w, (0.5 - y) * p * this.h, z);
    o.scale.setScalar(size * p);
  }
  // React can expose a new control before the first WebGL frame for that step.
  // Reset once at the transition, even when the first observer is a tap.
  private syncNavigation(s: WorldState) {
    if (this.lastView !== s.view || this.lastStep !== s.step) {
      this.goal = 0;
      this.u = 0;
      this.release();
      if (this.lastView === 'dock' && s.view === 'hunt') this.launch = 1;
      this.lastView = s.view;
      this.lastStep = s.step;
    }
    const ring = s.view === 'rings' ? s.ring : -1;
    if (this.lastRing !== ring) {
      this.gateAge = 0;
      this.lastRing = ring;
      this.following = false;
    }
  }
  guide() {
    this.syncNavigation(this.state());
    this.following = true;
  }
  steer(x: number, y: number) {
    const s = this.state();
    this.syncNavigation(s);
    if (s.view === 'glide') {
      const u = clamp((x - 0.115) / 0.77);
      if (Math.abs(y - altitude(s.tone, u)) < 0.18) this.goal = max(this.goal, u > 0.94 ? 1 : u);
    } else this.direction = new T.Vector2(clamp(x), clamp(y));
  }
  release() {
    this.direction = null;
  }
  fly() {
    this.syncNavigation(this.state());
    this.goal = 1;
  }
  pick(x: number, y: number) {
    return this.anchors.findIndex(
      (a) => Math.hypot((x - a.x) * this.w, (y - a.y) * this.h) < a.r * 1.25,
    );
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    clear(this.scene);
    this.banks.forEach((bank) => bank.dispose());
    this.sparks.dispose();
    this.renderer.dispose();
  }
  // The ring approaches in depth and waits at a safe distance until the pilot lines up.
  private race(s: WorldState, dt: number, short: number, reduce: boolean) {
    this.gate.visible = s.view === 'rings';
    if (!this.gate.visible) return;
    if (!s.frozen) this.gateAge += dt;
    const side = (s.ring + s.level) % 2 === 0 ? -1 : 1;
    this.ringX = 0.5 + side * (0.19 + 0.046 * sin(this.time * 1.45 + s.level));
    this.ringY = 0.43 + 0.102 * cos(this.time * 0.87 + s.level * 1.36 + s.ring);
    const dist = Math.hypot((this.ringX - this.x) * this.w, (this.ringY - this.y) * this.h);
    const approach = reduce ? 1 : 1 - exp(-this.gateAge * 1.8);
    const passed = s.joy ? clamp((1 - this.burst) * 2) : 0;
    const z = lerp(-19, -1, approach) + 7 * passed;
    const size = short * (0.061 + 0.091 * approach + 0.7 * passed * passed);
    this.place(this.gate, this.ringX, this.ringY, z, size);
    this.gate.rotation.z = this.time * 0.68;
    const button = this.canvas.parentElement?.querySelector<HTMLElement>('.cloud-gate');
    if (button) {
      button.style.left = this.ringX * 100 + '%';
      button.style.top = this.ringY * 100 + '%';
      button.style.width = button.style.height = size * 1.85 + 'px';
      button.style.fontSize =
        Math.max(21, Math.min(size * 0.92, (size * 2) / (button.textContent?.length || 1))) + 'px';
      button.style.opacity = s.joy ? '0' : '1';
    }
    if (s.ready && (this.direction || this.following) && dist < short * 0.108) this.crossed();
  }
  private backdrop(s: WorldState, t: number) {
    const index = Math.floor(s.level / 3);
    const from = s.shot?.kind === 'travel' ? s.shot.from : undefined;
    if (this.origin && from === undefined) {
      clear(this.origin.root);
      this.origin = undefined;
    }
    if (index !== this.site) {
      if (from === this.site) this.origin = this.land.shift();
      this.land.forEach((i) => clear(i.root));
      this.land = [0, 1, 2].map((k) => makeIsland(s.theme, k, index));
      this.scene.add(...this.land.map((i) => i.root));
      this.site = index;
    }
    if (from !== undefined && !this.origin) {
      this.origin = makeIsland(isles[from]!.theme, 0, from);
      this.scene.add(this.origin.root);
    }
    const wide = this.w > this.h,
      short = min(this.w, this.h);
    const drift = sin(t * 0.24) * 0.013 - this.bank * 0.025;
    this.ridges.forEach((r, i) => {
      this.place(r, 0.5 + drift * (i + 1), 0.5, -58 + i * 4, this.h);
      r.scale.x *= Math.max(0.96, this.camera.aspect) * 1.22;
    });
    this.clouds.forEach((cloud, i) => {
      const near = i > 13;
      if (i >= 12 && i <= 16 && s.view !== 'dock' && s.view !== 'finish') {
        const d = (this.travel + i * 0.219) % 1;
        const sign = i % 2 ? 1 : -1;
        this.place(
          cloud,
          0.5 + sign * (0.19 + d * d * 0.55) - this.bank * 0.035,
          0.58 + d * d * 0.49 + 0.043 * cos(i),
          -24 + 24 * d,
          short * (0.015 + 0.087 * d * d),
        );
        return;
      }
      const x = ((i * 0.362 + (0.0025 + (i % 5) * 0.0015) * t) % 1) * 1.65 - 0.325;
      const y = near ? 0.93 + 0.042 * cos(i * 7) : 0.05 + ((i * 0.316) % 0.78);
      this.place(
        cloud,
        x,
        y + 0.014 * sin(t * 0.35 + i),
        near ? -5 : -26 - i,
        short * (near ? 0.128 : 0.038 + (i % 5) * 0.012),
      );
    });
    const dock = s.view === 'dock' || s.view === 'finish',
      glide = s.view === 'glide';
    this.land.forEach((island, i) => {
      const isLeft = i === 0 ? !glide : i === 1 ? glide : true;
      const x =
        i === 0
          ? glide
            ? 0.94
            : dock
              ? wide
                ? 0.22
                : 0.09
              : 0.035
          : i === 1
            ? glide
              ? 0.02
              : 0.988
            : wide
              ? dock
                ? 0.5
                : 0.884
              : 0.831;
      const y =
        i === 0
          ? dock
            ? 0.67
            : 0.48
          : i === 1
            ? dock
              ? 0.74
              : 0.6
            : wide
              ? dock
                ? 0.1
                : 0.586
              : 0.246;
      const size = i === 0 ? (dock ? 0.098 : 0.08) : i === 1 ? 0.082 : 0.027;
      this.place(
        island.root,
        x + drift,
        y + 0.013 * sin(t * 0.56 + i * 7),
        i === 2 ? -32 : -12 + i * 2,
        short * size,
      );
      island.root.rotation.set(
        0.22 + (y - 0.5) * 0.65,
        (isLeft ? 0.28 : -0.32) + drift * 3,
        -0.017,
        'XYZ',
      );
      island.animate(t);
    });
    this.land[2]!.root.visible = !s.shot;
    this.place(
      this.balloon,
      (dock ? 0.86 : wide ? 0.634 : 0.273) + drift * 2,
      (dock ? (wide ? 0.23 : 0.38) : wide ? 0.123 : 0.232) + sin(t * 0.6) * 0.022,
      -7,
      short * (wide ? 0.034 : 0.046),
    );
    this.balloon.rotation.z = sin(t * 0.6) * 0.08;
  }
  private crossing(shot: ReturnType<typeof passage>, t: number, short: number, wide: boolean) {
    const { u, departure, arrival } = shot;
    // Blend the last half second into the normal flying view. All objects
    // already have their in-game transforms from backdrop(), including drift.
    const settle = T.MathUtils.smoothstep(u, 0.81, 1);
    const position = new T.Vector3();
    const scale = new T.Vector3();
    const place = (o: T.Object3D, x: number, y: number, z: number, size: number) => {
      position.copy(o.position);
      scale.copy(o.scale);
      this.place(o, x, y, z, size);
      o.position.lerp(position, settle);
      o.scale.lerp(scale, settle);
    };
    const origin = this.origin!;
    this.place(
      origin.root,
      0.3 - 1.13 * departure,
      0.56 + 0.41 * departure,
      -15 + 17 * departure,
      short * (0.122 + 0.101 * departure),
    );
    origin.root.rotation.set(0.38 + 0.24 * departure, 0.24 - departure * 0.64, 0);
    origin.animate(t);
    const target = this.land[0]!.root;
    place(
      target,
      0.95 - (wide ? 0.36 : 0.46) * arrival,
      0.41 + (wide ? 0.158 : 0.068) * arrival,
      -43 + 34 * arrival,
      short * (0.019 + (wide ? 0.078 : 0.101) * arrival),
    );
    target.rotation.set(
      lerp(0.16 + 0.26 * arrival, target.rotation.x, settle),
      lerp(-0.88 + 0.73 * arrival, target.rotation.y, settle),
      0,
    );
    place(this.land[1]!.root, 1.23 - 0.32 * u, 0.76, -23, short * 0.039);
    const far = this.land[2]!.root;
    far.visible = settle > 0;
    far.scale.multiplyScalar(settle);
    place(
      this.balloon,
      0.91 - 0.78 * u,
      0.36 - 0.02 * Math.sin(u * Math.PI),
      -14,
      short * (0.03 + 0.018 * u),
    );
    // Foreground banks pass on alternating sides at different depths. Keep a
    // clear corridor through the middle for the plane and the approaching homes.
    for (let i = 0; i < 8; i++) {
      const p = (u * 1.18 + 0.131 * i) % 1;
      const side = i % 2 ? 1 : -1;
      const edge = 0.2 + p * p * 0.59;
      place(
        this.clouds[i + 12]!,
        0.5 + side * edge - 0.08 * shot.bank,
        0.64 + 0.16 * p + 0.135 * sin(i * 12.9),
        -29 + 33 * p,
        short * (0.028 + 0.18 * p * p),
      );
    }
    // Pass close to a bank of mist as the camera swings behind the plane.
    const rush = T.MathUtils.smoothstep(u, 0.2, 0.65);
    const mist = sin(PI * rush);
    for (const side of [-1, 1]) {
      const cloud = this.clouds[side + 10]!;
      place(
        cloud,
        0.5 + side * (0.14 + 0.67 * rush),
        0.67 - 0.07 * mist + side * 0.08,
        -13 + rush * 20,
        short * (0.001 + 0.19 * mist),
      );
    }
  }
  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    if (document.hidden || this.w < 2 || this.h < 2) return;
    const s = this.state();
    const reduce = this.reduce.matches;
    if (s.frozen && this.lastView === s.view && now - this.last < 170) return;
    const dt = min(0.06, (now - this.last) / 1000);
    this.last = now;
    this.time += s.frozen || reduce ? 0 : dt;
    const t = this.time;
    const dock = s.view === 'dock' || s.view === 'finish',
      glide = s.view === 'glide';
    const smooth = reduce ? 1 : 1 - exp(-dt * 7);
    const wide = this.w > this.h;
    const short = min(this.w, this.h);
    this.syncNavigation(s);
    if (s.joy && !this.wasHappy) this.burst = 1;
    this.wasHappy = s.joy;
    if (!s.frozen) {
      this.burst = max(0, this.burst - dt * 1.25);
      this.launch = max(0, this.launch - dt);
    }
    const race = s.view === 'rings';
    this.velocity = lerp(
      this.velocity,
      dock ? 0 : (race ? 0.205 : 0.086) + this.burst * 0.65 + this.launch * 0.75,
      smooth,
    );
    if (!s.frozen && !reduce) this.travel += dt * this.velocity;
    const pass = s.shot?.kind === 'travel' && !reduce ? passage(now - s.shot.at, wide) : undefined;
    const hello = s.shot?.kind === 'intro' ? greeting(s.shot, now, wide, reduce) : undefined;
    this.camera.position.z = 9 - (hello?.close ?? 0) * 0.28 + (pass ? sin(pass.u * PI) * 0.65 : 0);
    this.camera.rotation.z = pass ? pass.bank * 0.048 : 0;
    this.backdrop(pass ? { ...s, view: 'hunt' } : s, t);
    if (this.origin) this.origin.root.visible = !!pass;
    if (pass) this.crossing(pass, t, short, wide);
    if (hello) {
      const r = hello.reveal;
      const root = this.land[0]!.root;
      this.place(
        root,
        (wide ? 0.22 : 0.09) + r * (wide ? 0.09 : 0.235),
        0.67 - (wide ? 0.16 : 0.27) * r,
        -12 + 4 * r,
        short * (0.098 + (wide ? 0.018 : 0.034) * r),
      );
      root.rotation.y = 0.28 - 0.58 * r;
    }
    this.race(s, dt, short, reduce);
    this.anchors = [];
    this.halo.visible = false;
    this.friends.forEach((f, i) => {
      f.root.visible = s.view === 'hunt' && i < s.count;
      if (!f.root.visible) return;
      const x =
        0.5 +
        (i - (s.count - 1) / 2) * (s.count === 4 ? 0.221 : s.count === 3 ? 0.29 : 0.35) +
        0.012 * sin(t * 0.92 + i * 2.5);
      const y =
        (s.count === 4 && !wide
          ? i % 2
            ? 0.51
            : 0.34
          : (wide ? 0.342 : 0.412) + (i % 2 ? 0.068 : -0.036)) +
        0.013 * sin(2 * t + i);
      const r = min(
        this.w * (s.count === 4 ? 0.084 : 0.098),
        this.h * (wide ? (s.count === 4 ? 0.088 : 0.096) : 0.103),
      );
      this.anchors.push({ x, y, r });
      const active = i === s.approach;
      this.place(f.root, x, y, -2.5 + (i % 2) * 0.85, r * (active && s.joy ? this.burst : 1));
      f.root.rotation.set(0.035, 0.12 * sin(t * 1.5 + i), 0.035 * cos(t * 2.4 + i));
      f.animate(t + i, active && s.joy ? 1 : 0);
      if (s.highlight === i && !s.joy) {
        this.halo.visible = true;
        this.place(this.halo, x, y - 0.018, -4, r * (1.43 + 0.07 * sin(t * 5)));
      }
      const button = this.canvas.parentElement?.querySelector<HTMLElement>(
        '[data-friend="' + i + '"]',
      );
      if (button) {
        button.style.transform =
          'translate3d(' + x * this.w + 'px,' + y * this.h + 'px,0) translate(-50%,-50%)';
        button.style.width = max(48, r * 2.24) + 'px';
        button.style.height = max(48, r * 2.34) + 'px';
        button.style.fontSize =
          max(18, min(r * 1.09, (r * 2.75) / (button.textContent?.length || 1))) + 'px';
      }
    });
    if (hello?.friend) {
      const friend = this.friends[0]!;
      const a = hello.friend;
      friend.root.visible = true;
      this.place(
        friend.root,
        (wide ? 0.358 : 0.192) - 0.42 * (1 - a),
        0.38 + 0.034 * sin(t * 2),
        -0.8,
        short * (wide ? 0.124 : 0.114) * a,
      );
      friend.root.rotation.set(0.085, 0.2, 0.14 * sin(t * 3));
      friend.animate(t, a);
    }
    this.winds.forEach((w) => (w.line.visible = glide));
    const old = this.u;
    if (glide && !s.frozen && s.ready) {
      this.u = min(this.goal, this.u + (reduce ? 1 : dt * 0.51));
      if (Math.floor(this.u * 13) > Math.floor(old * 13)) this.note();
      if (this.u === 1 && old !== 1) this.reached();
    }
    this.drops.forEach((drop, i) => {
      const u = (i + 1) / 14;
      drop.visible = glide && this.u < u;
      if (!drop.visible) return;
      this.place(drop, 0.115 + 0.77 * u, altitude(s.tone, u), -1, short * 0.019);
      drop.scale.x *= 0.55;
      drop.rotation.z = 0.6 * sin(t * 2 + i);
    });
    if (glide)
      for (let i = 0; i <= 64; i++) {
        const u = i / 64;
        this.winds.forEach((band, k) => {
          const z = -1.4 + 0.035 * k,
            p = this.units(z);
          band.write(
            i,
            (0.115 + 0.77 * u - 0.5) * this.w * p,
            (0.5 - altitude(s.tone, u)) * this.h * p,
            z,
            (k === 0 ? 12 : k === 1 ? 6 : 2) * p,
          );
        });
      }
    const a = this.anchors[s.approach];
    const tx =
      race && this.following
        ? this.ringX
        : dock
          ? wide
            ? 0.665
            : 0.5
          : glide
            ? 0.115 + this.u * 0.77
            : (a?.x ?? this.direction?.x ?? 0.5);
    const ty =
      race && this.following
        ? this.ringY
        : dock
          ? wide
            ? 0.545
            : 0.53
          : glide
            ? altitude(s.tone, this.u)
            : a
              ? a.y + 0.114
              : (this.direction?.y ?? (wide ? 0.855 : 0.79));
    const bank = clamp((tx - this.x) * 4 + 0.5) * 2 - 1;
    this.bank = lerp(this.bank, bank, smooth * 0.72);
    this.x = lerp(this.x, tx, smooth);
    this.y = lerp(this.y, ty, smooth);
    const plane = this.pilot.root;
    const size = dock
      ? min(this.w * 0.212, this.h * 0.206)
      : race
        ? short * 0.083
        : glide
          ? short * 0.071
          : a
            ? short * 0.068
            : short * (wide ? 0.177 : 0.172);
    const yaw = dock ? 2.46 : glide ? -PI / 2 : -0.16 - this.bank * 0.45;
    this.yaw = lerp(this.yaw, yaw, smooth);
    this.roll = lerp(this.roll, dock ? -0.126 : glide ? 0 : -0.065 - this.bank * 0.52, smooth);
    let pitch = glide
      ? Math.atan(
          ((altitude(s.tone, this.u - 0.016) - altitude(s.tone, this.u + 0.016)) * this.h) /
            (this.w * 0.025),
        )
      : dock
        ? -0.13
        : 0.265 + (this.y - 0.5) * 0.18;
    this.planeSize = lerp(this.planeSize || size, size, smooth);
    const shot = pass ?? hello;
    if (shot) {
      this.x = shot.x;
      this.y = shot.y;
      this.yaw = shot.yaw;
      this.bank = pass?.bank ?? 0;
      this.roll = pass?.roll ?? -0.126;
      pitch = pass?.pitch ?? -0.13;
      this.planeSize = short * shot.size;
    }
    plane.rotation.set(pitch, this.yaw, this.roll + 0.033 * sin(t * 1.6), 'YXZ');
    this.place(plane, this.x, this.y + sin(t * 2) * 0.01, 1.5, this.planeSize);
    const joy = reduce ? 0 : this.burst;
    this.pilot.animate(t, this.bank, joy, dock && !pass, hello?.speech);
    this.trails.forEach(({ line, write }, i) => {
      line.visible = !reduce && (!dock || !!(pass && pass.u > 0.31)) && !glide;
      if (!line.visible) return;
      line.material.opacity = pass ? 0.62 * T.MathUtils.smoothstep(pass.u, 0.31, 0.46) : 0.62;
      const end = plane.localToWorld(new T.Vector3(i === 0 ? -1.86 : 1.86, 0.22, -0.29));
      for (let j = 0; j <= 20; j++) {
        const u = j / 20;
        write(
          j,
          end.x + u * u * (i === 0 ? -1 : 1) * this.planeSize * 0.002 - u * this.bank,
          end.y - u * (1.3 + 0.08 * sin(t * 5 + u)),
          end.z + u * 3,
          0.028 * (1 - u),
        );
      }
    });
    this.sparks.visible = joy > 0;
    if (joy > 0) {
      const matrix = new T.Matrix4();
      const p = 1 - joy;
      for (let i = 0; i < 60; i++) {
        const r = p * (1.3 + (i % 6) * 0.48),
          theta = i * 2.399;
        matrix.makeScale(0.047 * joy, 0.12 * joy, 0.04 * joy);
        matrix.setPosition(
          plane.position.x + r * cos(theta),
          plane.position.y + r * sin(theta) + p - p * p * 2,
          2 + (i % 8) * p * 0.33,
        );
        this.sparks.setMatrixAt(i, matrix);
      }
      this.sparks.instanceMatrix.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  };
}
