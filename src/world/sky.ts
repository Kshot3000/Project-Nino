import * as THREE from 'three';
import { clamp, smooth } from '../util';
import { shared } from './materials';
import { sunAt, type Season } from './sun';
import { skyPhoto } from './textures';

const c = (h: string) => new THREE.Color(h);
const DAY = { top: c('#3a78c9'), low: c('#cfe1ef') }, GOLD = { top: c('#4a74b4'), low: c('#ffc694') }, NIGHT = { top: c('#070d20'), low: c('#1c2b4a') };

/** Sky, sun and moon for a given hour. Also makes the reflections that windows and cars pick up. */
export class Sky {
  readonly mesh: THREE.Mesh; readonly sun = new THREE.DirectionalLight(0xffffff, 3); readonly fill = new THREE.HemisphereLight(0xffffff, 0x8a9270, 0.4);
  readonly horizon = new THREE.Color(); night = 0;
  private mat: THREE.ShaderMaterial; private envScene = new THREE.Scene(); private pmrem: THREE.PMREMGenerator; private env?: THREE.WebGLRenderTarget; private stale = 0;

  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, shadow: number) {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { top: { value: c('#fff') }, low: { value: c('#fff') }, sunDir: shared.uSun, sunCol: shared.uSunColor, night: shared.uNight, time: shared.uTime, clouds: { value: skyPhoto() }, turn: { value: 0 } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.9999;}',
      fragmentShader: `varying vec3 d;uniform vec3 top,low,sunDir,sunCol;uniform float night,time,turn;uniform sampler2D clouds;
        float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 col=mix(low,top,pow(1.-pow(1.-y,2.6),.75));
          float s=max(dot(v,sunDir),0.);col+=sunCol*(pow(s,900.)*14.+pow(s,60.)*.35+pow(s,7.)*.13)*(1.-night*.8);
          // Real clouds from a photo: red is how bright, green is how much. The hour gives them their colour.
          vec2 uv=vec2(atan(v.z,v.x)/6.28318+turn+time*.00012,1.-acos(clamp(v.y,0.,1.))/1.5708);vec3 ph=textureLod(clouds,uv,0.).rgb;
          float k=ph.g*smoothstep(0.,.05,v.y),br=ph.r*ph.r;vec3 lit=mix(low*.42+top*.1,sunCol*.85+low*.3,br);col=mix(col,mix(lit,low*.5+top*.4,night),k*.94);
          float st=step(.9975,h(floor(v.xz/(y+.3)*240.)))*night*(1.-k)*smoothstep(.05,.3,v.y);col+=st*.7;
          gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -100;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    // A plain ground half, so reflections under the horizon aren't sky.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -1.6, 0), new THREE.MeshBasicMaterial({ color: 0x5a6349 }));
    this.envScene.add(this.mesh.clone(), floor);
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(shadow, shadow); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; s.shadow.radius = 2.2;
    scene.add(this.mesh, s, s.target, this.fill); scene.fog = new THREE.FogExp2(0xffffff, 0.00022);
  }

  /** The sun stands where it really would over Palatine on that day, at that hour on the clock. */
  set(hour: number, season: Season) {
    const dir = new THREE.Vector3(...sunAt(season, hour)).normalize(), e = dir.y;
    const day = smooth(0.02, 0.55, e); this.night = 1 - smooth(-0.16, 0.05, e); shared.uNight.value = this.night;
    const mix = (k: 'top' | 'low') => GOLD[k].clone().lerp(DAY[k], day).lerp(NIGHT[k], this.night);
    this.mat.uniforms.top!.value = mix('top'); this.mat.uniforms.low!.value = mix('low'); this.horizon.copy(this.mat.uniforms.low!.value as THREE.Color);
    const up = smooth(-0.05, 0.1, e), col = c('#ff9348').lerp(c('#ffedd2'), smooth(0.05, 0.62, e));
    if (up < 0.12) { dir.set(-0.45, 0.72, 0.4).normalize(); this.sun.color.set('#a9c0ff'); this.sun.intensity = 0.95; shared.uSunColor.value.set('#8fa8e8').multiplyScalar(0.12); }
    else { this.sun.color.copy(col); this.sun.intensity = 6.4 * up; shared.uSunColor.value.copy(col).multiplyScalar(up); }
    shared.uSun.value.copy(dir); this.mat.uniforms.turn!.value = 0.61 - Math.atan2(dir.z, dir.x) / (Math.PI * 2);
    this.fill.color.copy(this.horizon); this.fill.intensity = 0.4 * (1 - this.night) + 0.3 + this.night * 1.9;
    (this.scene.fog as THREE.FogExp2).color.copy(this.horizon); this.stale = 1; this.scene.environmentIntensity = clamp(0.62 + this.night * 1.1, 0, 2);
  }

  /** Follow the point the camera cares about, in whole shadow pixels so edges don't crawl. */
  follow(focus: THREE.Vector3, extent: number) {
    const s = this.sun, cam = s.shadow.camera, d = shared.uSun.value, texel = (extent * 2) / s.shadow.mapSize.x;
    if (Math.abs(cam.right - extent) > extent * 0.02) { cam.left = cam.bottom = -extent; cam.right = cam.top = extent; cam.near = 1; cam.far = extent * 5 + 400; cam.updateProjectionMatrix(); s.shadow.normalBias = Math.max(0.03, texel * 0.9); }
    const step = texel * 8, f = new THREE.Vector3(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step);
    s.target.position.copy(f); s.position.copy(f).addScaledVector(d, extent * 2.4 + 150); s.target.updateMatrixWorld();
  }

  /** Make the reflections again, for when the cloud photo arrives. */
  redo() { this.stale = 1; }
  refresh() {
    if (!this.stale) return; this.stale = 0;
    const next = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, { size: 128 }); this.scene.environment = next.texture; this.env?.dispose(); this.env = next;
  }
}
