import * as THREE from 'three';
import { leafTexture, makeSurfaces, type Surfaces } from './textures';

/** Values every material shares. Changing one here changes the whole scene. */
export const shared = {
  uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  /** the chosen home, and how far trees in front of it have faded */
  uPeek: { value: new THREE.Vector4(0, 0, 0, 0) },
};

type Shader = THREE.WebGLProgramParametersWithUniforms;
const UNIFORMS = 'uniform float uTime,uNight,uSnow;uniform vec3 uSun,uSunColor;uniform vec4 uPeek;\n';
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;

function patch(m: THREE.MeshStandardMaterial, key: string, edit?: (s: Shader) => void, snow = 1) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = 'varying vec3 vWP;\n' + UNIFORMS + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wpp=instanceMatrix*wpp;
      #endif
      vWP=(modelMatrix*wpp).xyz;`);
    s.fragmentShader = 'varying vec3 vWP;\n' + UNIFORMS + NOISE + s.fragmentShader;
    if (snow) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 wn=inverseTransformDirection(normal,viewMatrix);
        float sn=uSnow*smoothstep(.3,.62,wn.y+vn(vWP.xz*1.7)*.16)*${snow.toFixed(2)};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.94),sn); }`);
    edit?.(s);
  };
  m.customProgramCacheKey = () => key + snow;
  return m;
}

/** Trees between the camera and the chosen home fade away, so the home is never hidden. */
const peek = (s: Shader) => {
  s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if(uPeek.w>.01){ vec3 b=uPeek.xyz-cameraPosition; float L=length(b); b/=L; vec3 q=vWP-cameraPosition; float t=dot(q,b), r=mix(2.,12.,t/L);
      if(uPeek.w*(1.-smoothstep(r*.8,r,length(q-b*t)))*step(t,L-6.)>h21(gl_FragCoord.xy*.73)) discard; }`);
};

/** Mixes the photo with a turned, larger copy of itself, so the eye finds no repeating tile. The photos sit around 0.5. */
const UNTILE = `#ifdef USE_MAP
  { vec2 q=mat2(.8,.6,-.6,.8)*vMapUv*.47+.31; vec3 a=texture2D(map,vMapUv).rgb,b=texture2D(map,q).rgb;
    diffuseColor.rgb*=mix(a,b,smoothstep(.3,.7,vn(vWP.xz*.55)))*2.; }
#endif`;
/** Break up the repeat of a ground texture with slow colour changes in world space. */
const ground = (amount: number, extra = '', scan = false) => (s: Shader) => {
  if (scan) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', UNTILE);
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float a=vn(vWP.xz*.045),b=vn(vWP.xz*.31+7.),c=vn(vWP.xz*1.9);
      diffuseColor.rgb*=1.+(${amount.toFixed(2)})*((a-.5)*1.1+(b-.5)*.8+(c-.5)*.4); ${extra} }`);
};

const GLASS = `
  vec3 V=normalize(vWP-cameraPosition), N=normalize(vWN), T=normalize(cross(vec3(0.,1.,0.),N));
  float seed=vWin.x, ww=vWin.y, hh=vWin.z;
  vec3 d=vec3(dot(V,T),V.y,max(.02,-dot(V,N))), p=vec3(vGUv,0.);
  vec3 lo=vec3(-1.1,-.9,0.), hi=vec3(ww+1.1,hh+.45,3.8);
  vec3 tt=(mix(lo,hi,step(0.,d))-p)/(d+vec3(1e-5)*sign(d)+1e-6);
  float tm=min(tt.x,min(tt.y,tt.z)); vec3 hit=p+d*tm;
  float r1=fract(seed*17.3), r2=fract(seed*41.7), r3=fract(seed*91.1);
  vec3 wall=mix(vec3(.82,.76,.66),vec3(.66,.72,.74),r1), room;
  if(tm==tt.y) room=d.y>0.?vec3(.9):mix(vec3(.38,.24,.14),vec3(.5,.45,.4),r2);
  else { room=wall; vec2 q=tm==tt.z?hit.xy:hit.zy;
    float pic=step(abs(q.x-ww*.5-(r3-.5)),.42)*step(abs(q.y-.75),.3); room=mix(room,mix(vec3(.2,.3,.38),vec3(.55,.3,.2),r2),pic*.8);
    room=mix(room,vec3(.25,.2,.17),step(q.y,-.25+r2*.35)*step(abs(q.x-ww*(.2+.6*r1)),.9)); }
  room*=mix(1.,.45,hit.z/3.8);
  float blind=step(.42,r1)*(.12+.5*r2); float cover=step(hh*(1.-blind),vGUv.y);
  room=mix(room,vec3(.88,.85,.78)*(.86+.14*sin(vGUv.y*70.)),cover);
  float side=min(vGUv.x,ww-vGUv.x); room=mix(room,mix(vec3(.8,.78,.74),vec3(.45,.5,.55),r3)*(.85+.15*sin(side*60.)),step(side,.16*step(.5,r3)*ww));
  float bar=min(abs(vGUv.y-hh*.5),ww>1.7?min(abs(vGUv.x-ww/3.),abs(vGUv.x-ww*2./3.)):10.); float sash=1.-smoothstep(.022,.03,bar);
  float lit=step(.38,fract(seed*7.77))*uNight;
`;

export interface Materials {
  wall: THREE.MeshStandardMaterial; brick: THREE.MeshStandardMaterial; roof: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial; glow: THREE.MeshStandardMaterial; road: THREE.MeshStandardMaterial; walk: THREE.MeshStandardMaterial;
  drive: THREE.MeshStandardMaterial; lawn: THREE.MeshStandardMaterial; pitch: THREE.MeshStandardMaterial; water: THREE.MeshStandardMaterial;
  ballast: THREE.MeshStandardMaterial; paint: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial; metal: THREE.MeshStandardMaterial;
  leaf: Record<'broad' | 'needle' | 'small', THREE.MeshStandardMaterial>; car: THREE.MeshStandardMaterial;
  /** gives a loaded model the site's snow and shared light */
  dress(m: THREE.MeshStandardMaterial): THREE.Material;
  leafFrom(t: THREE.Texture): THREE.Material; barkFrom(map: THREE.Texture, normalMap: THREE.Texture | null): THREE.Material;
  model: THREE.MeshStandardMaterial; region: THREE.MeshStandardMaterial; surfaces: Surfaces;
}

/** Mown bluegrass in linear light. The blades of grass use the same colour. */
export const LAWN = new THREE.Color(0.088, 0.148, 0.032);

export function makeMaterials(): Materials {
  const s = makeSurfaces();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const n = (v: number) => new THREE.Vector2(v, v);

  const glass = patch(std({ color: 0xffffff, roughness: 0.06, metalness: 0.28, envMapIntensity: 1.5 }), 'glass', (sh) => {
    sh.vertexShader = 'attribute vec3 aWin;varying vec3 vWin;varying vec2 vGUv;varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvWin=aWin;vGUv=uv;vWN=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = 'varying vec3 vWin;varying vec2 vGUv;varying vec3 vWN;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', GLASS + 'diffuseColor.rgb=mix(room*.3,vec3(.86),sash);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.7,sash);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=room*vec3(1.,.72,.42)*lit*(1.-sash)*1.5;');
  }, 0);

  const leafFrom = (t: THREE.Texture) => {
    return patch(std({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 }), 'leaf', (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          { vec3 o=instanceMatrix[3].xyz; float k=max(0.,position.y)*.012;
            transformed.x+=k*sin(uTime*1.1+o.x*.3+position.y*.5)+.05*sin(uTime*3.1+position.x*3.+o.z);
            transformed.z+=k*cos(uTime*.9+o.z*.3)+.05*cos(uTime*2.7+position.z*3.+o.x); }
        #endif`);
      peek(sh); sh.fragmentShader = sh.fragmentShader
        // The normals describe the round crown, not the flat card, so don't flip them on the back.
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
        .replace('#include <emissivemap_fragment>', `{ vec3 V=normalize(vWP-cameraPosition); float b=pow(max(0.,dot(V,uSun)),3.);
          totalEmissiveRadiance+=diffuseColor.rgb*uSunColor*(b*.6+.16); }`);
    }, 0.75);
  };

  return {
    surfaces: s,
    wall: patch(std({ map: s.siding.map, normalMap: s.siding.normalMap, normalScale: n(0.7), vertexColors: true, roughness: 0.75 }), 'wall'),
    brick: patch(std({ map: s.brick.map, normalMap: s.brick.normalMap, normalScale: n(1), vertexColors: true, roughness: 0.95 }), 'brick', (sh) => {
      // The photo's red says brick or mortar, so each house's colour goes on the bricks alone. Every brick is a little different.
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
        { vec3 t=texture2D(map,vMapUv).rgb; float slow=vn(vWP.xz*.5+vWP.y*.7); vec3 face=vColor.rgb*(.78+.5*pow(t.g*2.,1.6))*(.9+.2*slow);
          float grey=dot(face,vec3(.33)); face=mix(vec3(grey),face,.86); diffuseColor.rgb=mix(vec3(.33,.31,.28)*t.g*2.,face,t.r); }`);
    }),
    roof: patch(std({ map: s.shingle.map, normalMap: s.shingle.normalMap, normalScale: n(1), vertexColors: true, roughness: 0.95 }), 'roof', ground(0.25)),
    trim: patch(std({ vertexColors: true, roughness: 0.6 }), 'trim'),
    glass,
    glow: patch(std({ color: 0xfff2d8, roughness: 0.4 }), 'glow', (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.74,.42)*uNight*7.;');
    }),
    road: patch(std({ map: s.asphalt.map, normalMap: s.asphalt.normalMap, normalScale: n(0.8), color: 0x7a7872, roughness: 0.92 }), 'scan', ground(0.3, '', true), 0.35),
    walk: patch(std({ map: s.concrete.map, normalMap: s.concrete.normalMap, normalScale: n(0.7), color: 0xb7b2a7, roughness: 0.95 }), 'scan', ground(0.26, '', true), 0.7),
    drive: patch(std({ map: s.asphalt.map, normalMap: s.asphalt.normalMap, normalScale: n(0.8), color: 0x66645f, roughness: 0.9 }), 'scan', ground(0.36, '', true), 0.6),
    lawn: patch(std({ map: s.grass.map, normalMap: s.grass.normalMap, normalScale: n(0.9), color: LAWN, roughness: 1 }), 'lawn', ground(0.3,
      'float st=smoothstep(-.25,.25,sin(vWP.x*3.4+sin(vWP.z*.03)*2.)); diffuseColor.rgb*=mix(.975,1.025,st); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.3,1.06,.8),smoothstep(.5,.85,a)*.5);', true)),
    pitch: patch(std({ map: s.grass.map, color: 0x9a8157, roughness: 1 }), 'lawn2', ground(0.3, '', true)),
    water: patch(std({ color: 0x2b5a66, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.4 }), 'water', (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        { vec2 q=vWP.xz*.9; float e=.1,t=uTime*.6; float a=vn(q+t)+vn(q*2.3-t);
          vec3 w=normalize(vec3(a-vn(q+vec2(e,0)+t)-vn((q+vec2(e,0))*2.3-t),2.2,a-vn(q+vec2(0,e)+t)-vn((q+vec2(0,e))*2.3-t)));
          normal=normalize((viewMatrix*vec4(w,0.)).xyz); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.92),uSnow*.85); }`);
    }, 0),
    ballast: patch(std({ map: s.gravel.map, normalMap: s.gravel.normalMap }), 'road', ground(0.2), 0.5),
    paint: patch(std({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'paint', undefined, 0.2),
    bark: patch(std({ vertexColors: true, roughness: 1 }), 'trim'),
    metal: patch(std({ vertexColors: true, roughness: 0.35, metalness: 0.7 }), 'trim'),
    car: patch(std({ vertexColors: true, roughness: 0.28, metalness: 0.35, envMapIntensity: 1.3 }), 'car', undefined, 0.8),
    region: patch(std({ roughness: 1, depthTest: false, depthWrite: false }), 'region', (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.86+.2*vn(vWP.xz*.0016)+.12*vn(vWP.xz*.009);');
    }),
    model: patch(std({ vertexColors: true, roughness: 0.85 }), 'model'),
    leaf: { broad: leafFrom(leafTexture('broad')), needle: leafFrom(leafTexture('needle')), small: leafFrom(leafTexture('small')) },
    dress: (x) => patch(x, 'dress', undefined, 0.8), leafFrom, barkFrom: (map, normalMap) => patch(std({ map, normalMap, vertexColors: true, roughness: 1 }), 'bark', peek, 0.7),
  };
}
