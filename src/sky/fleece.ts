import * as T from 'three';

// Each strand is attached to the actual moving part. Its base and tip rotate
// in model space. Only the width vector faces the viewer, so the profile stays
// soft when a strand turns edge-on. No texture cards or transparency sorting.
const strandVertex = `
  attribute vec3 strand;
  attribute vec2 blade;
  varying vec3 tint;
  void main() {
    vec3 n=normalize(normalMatrix*normal);
    vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
    vec3 delta=mat3(modelViewMatrix)*strand;
    vec3 axis=normalize(delta+vec3(0.0000001,0.,0.));
    float t=blade.y;
    float width=length(modelViewMatrix[0].xyz)*blade.x;
    vec2 w=vec2(-axis.y,axis.x);
    p.xy += w*inversesqrt(max(.025,dot(w,w)))*width;
    p+=delta*t;
    vec3 view=normalize(-p);
    vec3 sun=normalize(vec3(-.76,.81,.48));
    float key=clamp(.42+.58*dot(n,sun),0.,1.);
    float edge=pow(1.-max(0.,dot(view,n)),3.);
    float glint=max(0.,dot(n,normalize(vec3(-.7,.6,-.4))));
    vec3 scatter=vec3(1.,.8,.47)*(.04+.56*glint)*edge;
    vec3 bounce=mix(vec3(.34,.298,.35),vec3(.49,.54,.63),.5+.5*n.y);
    vec3 light=bounce+vec3(.98,.80,.58)*key;
    tint=color*light*mix(.70,1.14,t)+scatter*(.44+t*.82);
    gl_Position=projectionMatrix*vec4(p,1.);
  }`;
const strandFragment = `
  varying vec3 tint;
  void main(){
    gl_FragColor=vec4(tint,1.);
    #include <colorspace_fragment>
  }`;

export class Fleece {
  private roots: number[] = [];
  private normals: number[] = [];
  private shade: number[] = [];
  private strands: number[] = [];
  private blades: number[] = [];
  constructor(private seed = 3409) {}
  private sample() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  // Comb the cheek, ear and body coats in different directions. A field of
  // longer guard hairs breaks the silhouette of the denser short undercoat.
  oval(
    paint: number,
    count: number,
    length: number,
    center: T.Vector3Tuple,
    radii: T.Vector3Tuple,
    comb: T.Vector3Tuple,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const color = new T.Color(paint);
    const turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    const [cx, cy, cz] = center,
      [w, h, d] = radii;
    const n = new T.Vector3(),
      r = new T.Vector3(),
      curl = new T.Vector3(),
      flow = new T.Vector3(...comb);
    for (let i = 0; i < count; i++) {
      const y = this.sample() * 2 - 1,
        a = this.sample() * 2 * Math.PI;
      const q = Math.sqrt(1 - y * y),
        x = q * Math.cos(a),
        z = q * Math.sin(a);
      n.set(x / w, y / h, z / d)
        .normalize()
        .applyMatrix4(turn);
      r.set(x * w, y * h, z * d).applyMatrix4(turn);
      const wave = Math.sin(16 * r.y + 7 * r.x + 5 * r.z);
      const len = length * (0.54 + 0.49 * this.sample() + 0.42 * this.sample() ** 9 + 0.07 * wave);
      const width = length * (0.051 + 0.067 * this.sample());
      const hue = 0.76 + this.sample() * 0.37 + 0.08 * wave;
      const bend = flow.dot(n);
      curl
        .set(
          0.68 * (this.sample() - 0.5),
          0.52 * (this.sample() - 0.5),
          0.5 * (this.sample() - 0.5),
        )
        .add(flow)
        .addScaledVector(n, 0.8 - bend)
        .normalize()
        .multiplyScalar(len);
      r.addScaledVector(n, -0.074 * len);
      for (let k = 0; k < 3; k++) {
        this.roots.push(r.x + cx, r.y + cy, r.z + cz);
        this.normals.push(n.x, n.y, n.z);
        this.strands.push(curl.x, curl.y, curl.z);
        this.blades.push(k === 0 ? -width : k === 1 ? width : 0, k === 2 ? 1 : 0);
        this.shade.push(color.r * hue, color.g * hue, color.b * hue);
      }
    }
    return this;
  }
  attach(parent: T.Object3D) {
    const geo = new T.BufferGeometry();
    // Compact the two bounded attributes, avoiding a float per colour/normal.
    geo.setAttribute('position', new T.Float32BufferAttribute(this.roots, 3));
    geo.setAttribute(
      'normal',
      new T.Int8BufferAttribute(
        this.normals.map((n) => Math.round(n * 127)),
        3,
        true,
      ),
    );
    geo.setAttribute(
      'color',
      new T.Uint8BufferAttribute(
        this.shade.map((c) => Math.min(255, Math.round(255 * c))),
        3,
        true,
      ),
    );
    geo.setAttribute('strand', new T.Float32BufferAttribute(this.strands, 3));
    geo.setAttribute('blade', new T.Float32BufferAttribute(this.blades, 2));
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius *= 1.35;
    const wool = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        vertexShader: strandVertex,
        fragmentShader: strandFragment,
      }),
    );
    wool.name = 'Combed coat';
    parent.add(wool);
    return wool;
  }
}

// A tubular scarf has continuous UVs around each section. Filter the knitted
// stitches when the scarf recedes, leaving broad folds at a distance.
export function knit(yarn: number) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { wool: { value: new T.Color(yarn) } },
    vertexShader: `
      varying vec2 stitch;
      varying vec3 face;
      void main(){
        stitch=uv;
        face=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 stitch;
      varying vec3 face;
      uniform vec3 wool;
      void main(){
        vec2 cell=stitch*vec2(16.,42.);
        float detail=1.-smoothstep(.3,1.,max(fwidth(cell.x),fwidth(cell.y)));
        float chevron=abs(fract(cell.x)-.5);
        float knit=.22*cos(6.283*(cell.y-chevron))+.14*cos(6.283*cell.x);
        vec3 n=normalize(face);
        if(!gl_FrontFacing)n=-n;
        vec3 sun=normalize(vec3(-.74,.82,.41));
        float diff=clamp(.66+.58*dot(n,sun),.23,1.15);
        vec3 color=wool*(1.+knit*detail+.09*cos(stitch.x*62.83))*diff;
        color+=vec3(.1,.19,.22)*pow(1.-abs(n.z),3.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
}
