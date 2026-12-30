// The opening: from space down to one neighborhood, over real public-domain imagery (USGS, NASA, USDA).
import { BackSide, BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, NoColorSpace, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, TextureLoader, Vector3 } from 'three';
import { mix, smooth } from './sky.js';

const R = 6371000;
const uv = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const picture = (soft) => new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, a: { value: 0 } }, vertexShader: uv, fragmentShader: `uniform sampler2D map; uniform float a; varying vec2 vUv; void main(){ vec2 e = min(vUv, 1. - vUv); float f = ${soft ? 'smoothstep(0., .14, min(e.x, e.y))' : '1.'}; gl_FragColor = vec4(texture2D(map, vUv).rgb, a * f); }` });

export class Dive {
  constructor(base, small) { this.base = base; this.small = small; this.scene = new Scene(); this.camera = new PerspectiveCamera(32, 1, 0.01, 100); this.camera.position.set(0, 1, 0); this.camera.up.set(0, 0, -1); this.camera.lookAt(0, 0, 0); }
  async load() {
    const info = await (await fetch(`${this.base}dive/sizes.json`)).json(), loader = new TextureLoader(), get = async (n) => { const t = await loader.loadAsync(`${this.base}dive/${n}${this.small ? '-s' : ''}.webp`); t.colorSpace = NoColorSpace; t.anisotropy = 4; return t; };
    const [globe, ...maps] = await Promise.all(['globe', ...info.sizes.keys()].map(get));
    this.globe = new Mesh(new SphereGeometry(1, 96, 64), picture(false)); this.globe.material.uniforms.map.value = globe; this.globe.material.depthTest = this.globe.material.depthWrite = true;
    const rad = Math.PI / 180, basis = (lon, lat) => { const [so, co, sa, ca] = [Math.sin(lon * rad), Math.cos(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad)]; const E = new Vector3(-so, 0, -co), P = new Vector3(ca * co, sa, -ca * so), N = new Vector3(-sa * co, ca, sa * so); return new Matrix4().makeBasis(E, P, N.negate()).transpose(); };
    this.turn = (away) => this.globe.quaternion.setFromRotationMatrix(basis(info.lon - away * 48, info.lat - away * 14));
    this.air = new Mesh(new SphereGeometry(1.022, 64, 48), new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, uniforms: { a: { value: 1 } }, vertexShader: 'varying float k; void main(){ vec3 n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); k = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float a; varying float k; void main(){ gl_FragColor = vec4(.45, .74, 1., a * smoothstep(0., .34, k) * .85); }' }));
    const stars = new Float32Array(900); for (let i = 0; i < stars.length; i += 3) { stars[i] = (Math.random() - 0.5) * 70; stars[i + 1] = -60; stars[i + 2] = (Math.random() - 0.5) * 50; }
    this.stars = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(stars, 3)), new PointsMaterial({ color: '#cfe2ff', size: 2, sizeAttenuation: false, transparent: true }));
    this.maps = maps.map((t, i) => { const p = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), picture(i < maps.length - 1)); p.material.uniforms.map.value = t; p.renderOrder = 10 + i; p.userData.size = info.sizes[i]; this.scene.add(p); return p; });
    this.stars.renderOrder = -2; this.air.renderOrder = -1; this.scene.add(this.globe, this.air, this.stars); this.photo = maps.at(-1); return this;
  }
  /** t from 0 (space) to 1 (landing height, in metres). "end" fades the photographs away. */
  set(t, land, end = 0) {
    const h = Math.exp(mix(Math.log(2.45e7), Math.log(land), t)), wide = 2 * h * 0.2867 * Math.max(1, this.camera.aspect);
    this.space = 1 - smooth(0.12, 0.5, t); const s = R / h; this.globe.visible = this.air.visible = h > 220000;
    for (const g of [this.globe, this.air]) { g.scale.setScalar(s); g.position.y = -s; }
    this.turn(1 - smooth(0, 0.3, t)); this.globe.material.uniforms.a.value = 1; this.air.material.uniforms.a.value = smooth(1.5e6, 6e6, h); this.stars.material.opacity = this.space; this.stars.visible = this.space > 0;
    this.maps.forEach((p) => { const k = p.userData.size / wide; p.scale.setScalar(p.userData.size / h); p.material.uniforms.a.value = smooth(0.12, 0.5, k) * (1 - end); p.visible = k > 0.12 && k < 40 && end < 1; });
  }
}
