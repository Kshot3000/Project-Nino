import * as THREE from 'three';
import { rng } from '../util';
import { LAWN, NOISE, shared } from './materials';

/** Blades of grass in a patch that follows a walker. A small overhead picture of the lawn says where blades may grow. */
export class Grass {
  readonly mesh: THREE.Mesh; private rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, generateMipmaps: false }); private cam = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 100);
  private scene = new THREE.Scene(); private white = new THREE.MeshBasicMaterial({ color: 0xffffff }); private at = new THREE.Vector2(1e9, 0); private u = { mask: { value: null as THREE.Texture | null }, eye: { value: new THREE.Vector3() }, mid: { value: new THREE.Vector2() }, off: { value: new THREE.Vector2() } };

  /** count is the number of tufts, reach how far from the walker they grow, in metres. */
  constructor(count: number, reach: number) {
    const r = rng(3), g = new THREE.InstancedBufferGeometry(), a = new Float32Array(count * 4), pos: number[] = [];
    // A tuft: six bent blades, three corners each. The third number is only used to bend the tip.
    for (let i = 0; i < 6; i++) { const t = r() * 6.283, d = Math.sqrt(r()) * 0.075, x = Math.cos(t) * d, z = Math.sin(t) * d, f = r() * 6.283, w = 0.0035 + r() * 0.0025, h = 0.55 + r() * 0.45, b = 0.012 + r() * 0.03, u = r() * 6.283; pos.push(x - Math.cos(f) * w, 0, z - Math.sin(f) * w, x + Math.cos(f) * w, 0, z + Math.sin(f) * w, x + Math.cos(u) * b, h, z + Math.sin(u) * b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const S = reach * 2; for (let i = 0; i < count; i++) a.set([r() * S, r() * S, r() * 6.283, r()], i * 4); g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
    this.u.mask.value = this.rt.texture;
    const m = new THREE.MeshLambertMaterial({ color: LAWN, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: shared.uTime, uSnow: shared.uSnow }, this.u);
      sh.vertexShader = `attribute vec4 seed;uniform vec3 eye;uniform vec2 mid,off;uniform sampler2D mask;uniform float uTime,uSnow;varying vec3 vTint;\n${NOISE}` + sh.vertexShader.replace('#include <begin_vertex>', `
        const float S=${S.toFixed(1)}; vec2 c=eye.xz,p=mod(seed.xy-c,S)-S*.5; float far=length(p); p+=c; vec2 uv=(p+off-mid)/80.;
        float k=texture2D(mask,vec2(uv.x+.5,.5-uv.y)).r*(1.-smoothstep(S*.3,S*.5,far))*(1.-uSnow*.8);
        float co=cos(seed.z),si=sin(seed.z); vec3 q=position; q.xz*=1.+far*.07; q.y*=(.04+.04*seed.w)*k; if(q.y>0.) q.x+=.01*sin(uTime*1.8+p.x*.7+p.y);
        vec2 wp=p+off; vec3 transformed=vec3(wp.x+q.x*co+q.z*si,.085+q.y,wp.y-q.x*si+q.z*co); if(k<.06) transformed=vec3(0.,-50.,0.);
        float n1=vn(wp*.045),n2=vn(wp*.31+7.); vTint=vec3(1.+.3*((n1-.5)*1.1+(n2-.5)*.8))*mix(.72,1.45,position.y)*(.82+.36*fract(seed.w*7.3));
        vTint=mix(vTint,vTint*vec3(1.3,1.06,.8),smoothstep(.5,.85,n1)*.5+.25*step(.9,fract(seed.w*31.)));`);
      sh.fragmentShader = 'uniform float uSnow;varying vec3 vTint;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb*vTint,vec3(.8),uSnow*.6);')
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.cam.up.set(0, 0, -1);
  }

  update(renderer: THREE.WebGLRenderer, eye: THREE.Vector3, lawn: THREE.Mesh | undefined, show: boolean) {
    this.mesh.visible = show && !!lawn; if (!this.mesh.visible || !lawn) return;
    // Work relative to the neighborhood's corner, so the numbers stay small enough for the shader.
    const o = lawn.parent!.position; this.u.off.value.set(o.x, o.z); this.u.eye.value.set(eye.x - o.x, eye.y, eye.z - o.z);
    if (Math.hypot(eye.x - this.at.x, eye.z - this.at.y) < 10) return;
    this.at.set(eye.x, eye.z); this.u.mid.value.copy(this.at); this.cam.position.set(eye.x, 50, eye.z); this.cam.lookAt(eye.x, 0, eye.z);
    const parent = lawn.parent!, tone = renderer.toneMapping, auto = renderer.shadowMap.autoUpdate; this.scene.overrideMaterial = this.white; const clone = lawn.clone(); clone.position.copy(o); clone.updateMatrixWorld(); this.scene.clear(); this.scene.add(clone); void parent;
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; const old = new THREE.Color(), al = renderer.getClearAlpha(); renderer.getClearColor(old); renderer.setClearColor(0, 1);
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.cam); renderer.setRenderTarget(null); renderer.setClearColor(old, al); renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = auto;
  }
  reset() { this.at.x = 1e9; }
}
