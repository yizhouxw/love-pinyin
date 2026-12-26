import * as T from 'three';
import { randomSource } from './scenery-kit';

const width = 112,
  height = 56,
  depth = 48;
const size = width * height * depth;
const index = (x: number, y: number, z: number) => x + width * (y + height * z);

// Precompute a small three-dimensional density field and the distance that
// sunlight travels through each billow. The camera still samples it in 3D.
export function cumulus(seed: number) {
  const random = randomSource(seed);
  const field = new Float32Array(size).fill(-1);
  function puff(cx: number, cy: number, cz: number, r: number) {
    const extent = r + 4;
    for (let z = Math.max(0, Math.floor(cz - extent)); z < Math.min(depth, cz + extent); z++)
      for (let y = Math.max(0, Math.floor(cy - extent)); y < Math.min(height, cy + extent); y++)
        for (let x = Math.max(0, Math.floor(cx - extent)); x < Math.min(width, cx + extent); x++) {
          const p = index(x, y, z);
          const d = r - Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2);
          field[p] = Math.max(field[p]!, d * 0.22);
        }
  }
  for (let i = -3; i <= 3; i++) {
    const radius = 15.8 - 2.8 * Math.abs(i) + random() * 1.7;
    const x = width * 0.49 + i * 13,
      y = 10.5 + radius * (0.71 + random() * 0.47),
      z = 22 + random() * 4;
    puff(x, y, z, radius);
    for (let j = 0; j < 10; j++) {
      const a = random() * Math.PI * 2;
      puff(
        x + Math.cos(a) * radius * 0.91,
        Math.max(11, y + Math.sin(a) * radius * 0.72 - 1),
        z + (random() - 0.5) * radius * 1.56,
        radius * (0.22 + 0.31 * random()),
      );
    }
  }
  // Several scales of turbulence keep edges irregular without a per-frame noise loop.
  for (const cell of [9, 4, 2, 1]) {
    const stepX = Math.ceil(width / cell) + 1,
      row = stepX * (Math.ceil(height / cell) + 1);
    const lattice = Float32Array.from(
      { length: row * (Math.ceil(depth / cell) + 1) },
      () => random() - 0.5,
    );
    const strength = 0.205 * Math.sqrt(cell);
    for (let z = 0, p = 0; z < depth; z++) {
      const zw = (z / cell) % 1;
      for (let y = 0; y < height; y++) {
        const yw = (y / cell) % 1;
        const offset = Math.floor(z / cell) * row + Math.floor(y / cell) * stepX;
        for (let x = 0; x < width; x++, p++) {
          if (field[p]! < -0.84) continue;
          const xw = (x / cell) % 1;
          const at = offset + Math.floor(x / cell);
          const mixX = (i: number) => lattice[i]! * (1 - xw) + lattice[i + 1]! * xw;
          const mixY = (i: number) => mixX(i) * (1 - yw) + mixX(i + stepX) * yw;
          field[p] = field[p]! + strength * (mixY(at) * (1 - zw) + mixY(at + row) * zw);
        }
      }
    }
  }
  const bytes = new Uint8Array(size * 2);
  for (let z = 1; z < depth - 1; z++)
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        const p = index(x, y, z);
        const fade = Math.max(
          0,
          Math.min(1, Math.min(x, y, z, width - 1 - x, height - 1 - y, depth - 1 - z) / 4),
        );
        const d = Math.min(1, Math.max(0, field[p]! + 0.18)) * fade;
        if (!d) continue;
        let shadow = 0;
        for (let t = 1; t < 22 && x >= t && y + t < height; t += 2) {
          const q = index(x - t, y + t, Math.min(depth - 1, z + (t >> 1)));
          shadow += Math.min(1, Math.max(0, field[q]! + 0.18));
        }
        bytes[p * 2] = Math.round(d * 255);
        bytes[p * 2 + 1] = Math.round(255 * (0.18 + 0.82 * Math.exp(-0.36 * shadow)) * d);
      }
  const volume = new T.Data3DTexture(bytes, width, height, depth);
  volume.format = T.RGFormat;
  volume.minFilter = volume.magFilter = T.LinearFilter;
  volume.needsUpdate = true;
  return volume;
}

export function cloudBank(volume: T.Data3DTexture, seed: number) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      bank: { value: volume },
      shape: { value: new T.Vector3(6.65, 2.62 + 0.39 * Math.sin(seed), 2.72) },
    },
    vertexShader: `
      varying vec3 front;
      varying vec3 ray;
      uniform vec3 shape;
      void main(){
        vec3 p=position*shape;
        front=position+.5;
        vec4 view=modelViewMatrix*vec4(p,1.);
        ray=normalize(view.xyz)/shape;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D bank;
      varying vec3 front;
      varying vec3 ray;
      void main(){
        vec3 step3=ray/(-ray.z*16.);
        vec3 pos=front+.48*step3;
        float total=0.;
        float light=0.;
        for(int i=0;i<16;i++){
          vec2 d=texture(bank,pos).rg;
          float through=(1.-total)*.73;
          light+=d.y*through;
          total+=d.x*through;
          if(total>.988)break;
          pos+=step3;
        }
        float c=light/max(.01,total);
        vec3 haze=mix(vec3(.32,.52,.79),vec3(.99,.97,1.),smoothstep(.08,.75,pos.y));
        vec3 shade=mix(haze,vec3(1.,.956,.865),smoothstep(.29,.94,c));
        gl_FragColor=vec4(shade,total*.97);
        #include <colorspace_fragment>
      }`,
  });
  const geo = new T.BoxGeometry();
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 4);
  return new T.Mesh(geo, material);
}
