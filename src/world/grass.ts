import * as THREE from 'three';
import { rng } from '../util';
import { shared } from './materials';

/** Blades of grass in a patch that follows a walker. A small overhead picture of the lawn says where blades may grow. */
export class Grass {
  readonly mesh: THREE.Mesh; private rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, generateMipmaps: false }); private cam = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 100);
  private scene = new THREE.Scene(); private white = new THREE.MeshBasicMaterial({ color: 0xffffff }); private at = new THREE.Vector2(1e9, 0); private u = { mask: { value: null as THREE.Texture | null }, eye: { value: new THREE.Vector3() }, mid: { value: new THREE.Vector2() }, off: { value: new THREE.Vector2() }, amb: { value: new THREE.Color() } };

  constructor(count: number) {
    const r = rng(3), g = new THREE.InstancedBufferGeometry(), a = new Float32Array(count * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    for (let i = 0; i < count; i++) a.set([r() * 44, r() * 44, r() * 6.283, r()], i * 4); g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
    this.u.mask.value = this.rt.texture;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, ...this.u },
      vertexShader: `attribute vec4 seed;uniform vec3 eye;uniform vec2 mid,off;uniform sampler2D mask;uniform float uTime,uSnow;varying float h;varying float tone;
        void main(){vec2 c=eye.xz;vec2 p=mod(seed.xy-c,44.)-22.;float d=length(p);p+=c;vec2 uv=(p+off-mid)/80.;float ok=texture2D(mask,vec2(uv.x+.5,.5-uv.y)).r*step(d,22.);
        float k=ok*(1.-smoothstep(13.,22.,d))*(1.-uSnow*.75);float s=sin(seed.z),co=cos(seed.z);vec3 q=vec3(position.x*.013*(1.+d*.09),position.y*(.05+.055*seed.w)*k,0.);
        float bend=position.y*position.y*(.02+.03*seed.w)*k;q=vec3(q.x*co+bend*s,q.y,-q.x*s+bend*co);q.x+=position.y*k*.012*sin(uTime*2.+p.x*.7+p.y);
        h=position.y;tone=seed.w;gl_Position=projectionMatrix*viewMatrix*vec4(vec3(p.x,.09,p.y)+vec3(off.x,0.,off.y)+q,1.);if(k<.05)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform vec3 uSunColor,amb,uSun;uniform float uSnow,uNight;varying float h;varying float tone;
        void main(){vec3 c=mix(vec3(.05,.085,.018),vec3(.2,.29,.06),h)*(.75+.5*tone);c=mix(c,vec3(.8),uSnow*.6*h);gl_FragColor=vec4(c*(uSunColor*(.9*max(uSun.y,.15)+.35)+amb*.55),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.cam.up.set(0, 0, -1);
  }

  update(renderer: THREE.WebGLRenderer, eye: THREE.Vector3, lawn: THREE.Mesh | undefined, show: boolean, sky: THREE.Color) {
    this.mesh.visible = show && !!lawn; if (!this.mesh.visible || !lawn) return;
    // Work relative to the neighborhood's corner, so the numbers stay small enough for the shader.
    const o = lawn.parent!.position; this.u.off.value.set(o.x, o.z); this.u.eye.value.set(eye.x - o.x, eye.y, eye.z - o.z); this.u.amb.value.copy(sky);
    if (Math.hypot(eye.x - this.at.x, eye.z - this.at.y) < 10) return;
    this.at.set(eye.x, eye.z); this.u.mid.value.copy(this.at); this.cam.position.set(eye.x, 50, eye.z); this.cam.lookAt(eye.x, 0, eye.z);
    const parent = lawn.parent!, tone = renderer.toneMapping, auto = renderer.shadowMap.autoUpdate; this.scene.overrideMaterial = this.white; const clone = lawn.clone(); clone.position.copy(o); clone.updateMatrixWorld(); this.scene.clear(); this.scene.add(clone); void parent;
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; const old = new THREE.Color(), al = renderer.getClearAlpha(); renderer.getClearColor(old); renderer.setClearColor(0, 1);
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.cam); renderer.setRenderTarget(null); renderer.setClearColor(old, al); renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = auto;
  }
  reset() { this.at.x = 1e9; }
}
