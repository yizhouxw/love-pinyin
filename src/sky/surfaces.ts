import * as T from 'three';

// Noise follows points on the model as it turns. Filter it to avoid moving
// speckles when the plane or the island recedes into the background.
export function grain<M extends T.MeshPhongMaterial | T.MeshLambertMaterial>(
  material: M,
  kind: 'hide' | 'stone',
): M {
  const leather = kind === 'hide';
  material.customProgramCacheKey = () => 'sky-surface-' + kind;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 grainSpace;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n grainSpace = position;',
      );
    shader.fragmentShader =
      `
      varying vec3 grainSpace;
      float speck(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.zyx+31.32);
        return fract((p.x+p.y)*p.z);
      }
      float fleck(vec3 p){
        vec3 at=floor(p);
        vec3 f=fract(p);f=f*f*(3.-2.*f);
        vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
        return mix(
         mix(mix(speck(at),speck(at+x),f.x),mix(speck(at+y),speck(at+y+x),f.x),f.y),
         mix(mix(speck(at+z),speck(at+z+x),f.x),mix(speck(at+z+y),speck(at+z+y+x),f.x),f.y),f.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       vec3 p=grainSpace*${leather ? '103.' : '29.'};
       float weight=1.-smoothstep(.65,2.1,length(fwidth(p)));
       float broad=fleck(p*.14)-.5;
       float fine=fleck(p)-.5;
       diffuseColor.rgb*=1.+broad*${leather ? '.22' : '.32'}+weight*fine*${leather ? '.45' : '.32'};
       ${
         leather
           ? `float join=abs(abs(grainSpace.x)-.086);
       diffuseColor.rgb*=1.-.35*(1.-smoothstep(.012,.035,join))*step(.14,grainSpace.z);`
           : ''
       }
    `,
      );
  };
  return material;
}
