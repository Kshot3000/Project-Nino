import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pick, rng } from '../util';
import type { Materials } from './materials';
import { textTexture } from './textures';

export interface Stop { name: string; x: number; z: number; yaw: number }

/**
 * A furnished sample interior, used until a listing brings its own photos or scan.
 * It isn't the inside of the house on the map, and the site says so.
 */
export class Interior {
  readonly scene = new THREE.Scene(); readonly stops: Stop[] = [
    { name: 'Living', x: -0.6, z: 3.1, yaw: 0.72 }, { name: 'Kitchen', x: 0.6, z: 2.6, yaw: -0.75 }, { name: 'Dining', x: 5.2, z: -3.2, yaw: 2.75 }, { name: 'Bedroom', x: 7.0, z: 3.3, yaw: -0.62 },
  ];
  readonly walls = { x0: -5.6, x1: 10.6, z0: -3.7, z1: 3.7 };

  constructor(seed: number, m: Materials, env: THREE.Texture | null, q: { shadow: number }) {
    const s = this.scene, r = rng(seed), S = m.surfaces; s.background = new THREE.Color('#dfe9ef'); s.environment = env; s.environmentIntensity = 0.55;
    const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
    const rep = (t: THREE.Texture, x: number, y: number) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
    const oak = pick(r, ['#c79f6f', '#a87c4f', '#d3b78e']), wallC = pick(r, ['#efeae0', '#e6e8e3', '#ece4d8']), accent = pick(r, ['#4f6b62', '#8a5a3c', '#3f566b', '#a8763e']), cab = pick(r, ['#f2f0ea', '#41564d', '#dfe0da']);
    const floor = mat(oak, { map: rep(S.wood.map, 4, 2), normalMap: rep(S.wood.normalMap, 4, 2), roughness: 0.42 }), wall = mat(wallC, { roughness: 0.95 }), white = mat('#f7f5f0', { roughness: 0.55 });
    const wood = mat(oak, { map: rep(S.wood.map, 0.3, 0.3), roughness: 0.5 }), dark = mat('#2a2b2c', { roughness: 0.4 }), steel = mat('#b9bdbf', { roughness: 0.28, metalness: 0.9 }), brass = mat('#c59a4e', { roughness: 0.3, metalness: 0.9 });
    const cloth = (c: string) => mat(c, { map: rep(S.fabric.map, 2, 2), normalMap: rep(S.fabric.normalMap, 2, 2), roughness: 1 }), stone = mat('#f1efea', { roughness: 0.2 }), glow = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffdca8', emissiveIntensity: 3.2 });

    const put = (g: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = mt !== glow; o.receiveShadow = true; s.add(o); return o; };
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mt: THREE.Material) => put(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mt, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const soft = (w: number, h: number, d: number, mt: THREE.Material, x: number, y: number, z: number, ry = 0, rad = 0.07) => put(new RoundedBoxGeometry(w, h, d, 4, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), mt, x, y, z, ry);
    const cyl = (a: number, b: number, h: number, mt: THREE.Material, x: number, y: number, z: number, n = 20) => put(new THREE.CylinderGeometry(a, b, h, n), mt, x, y, z);
    const H = 2.75, { x0, x1, z0, z1 } = this.walls, T = 0.16;

    // Shell. Outer walls are built around their windows, so daylight and shadows are real.
    box(x0, -0.1, z0, x1, 0, z1, floor); box(x0, H, z0, x1, H + 0.1, z1, white);
    const holeWall = (along: 'x' | 'z', at: number, a: number, b: number, holes: [number, number, number, number][]) => {
      const W = (u0: number, y0: number, u1: number, y1: number, mt: THREE.Material = wall, p = 0) => (along === 'x' ? box(u0, y0, at - T / 2 - p, u1, y1, at + T / 2 + p, mt) : box(at - T / 2 - p, y0, u0, at + T / 2 + p, y1, u1, mt));
      let u = a; for (const [h0, h1, y0, y1] of holes) {
        W(u, 0, h0, H); if (y0 > 0) W(h0, 0, h1, y0); W(h0, y1, h1, H); u = h1;
        const t = 0.07; W(h0 - t, y1, h1 + t, y1 + t, white, 0.03); W(h0 - t, Math.max(0, y0 - t), h0, y1, white, 0.03); W(h1, Math.max(0, y0 - t), h1 + t, y1, white, 0.03);
        if (y0 > 0) { W(h0 - t, y0 - t, h1 + t, y0, white, 0.07); const n = Math.max(1, Math.round((h1 - h0) / 1)); for (let i = 1; i < n; i++) W(h0 + ((h1 - h0) * i) / n - 0.025, y0, h0 + ((h1 - h0) * i) / n + 0.025, y1, white, -0.05); W(h0, (y0 + y1) / 2 - 0.02, h1, (y0 + y1) / 2 + 0.02, white, -0.05); }
      } W(u, 0, b, H);
      W(a, 0, a, 0.12, white, 0.02);
    };
    holeWall('x', z0, x0, x1, [[-4.7, -1.5, 0.45, 2.3], [2.05, 3.45, 1.12, 2.25], [7.2, 9.4, 0.6, 2.3]]); holeWall('x', z1, x0, x1, [[-3.9, -1.9, 0.6, 2.3], [3.2, 5.2, 0.6, 2.3]]);
    holeWall('z', x0, z0, z1, []); holeWall('z', x1, z0, z1, [[-0.9, 0.9, 0.6, 2.3]]); holeWall('z', 6.0, z0, z1, [[2.3, 3.2, 0, 2.1]]);
    for (const [a, b, z] of [[x0, x1, z0 + 0.09], [x0, 6, z1 - 0.09]] as const) box(a, 0, z - 0.012, b, 0.13, z + 0.012, white); box(x0 + 0.08, 0, z0, x0 + 0.1, 0.13, z1, white);

    // What you see through the windows
    const yard = textTexture(1024, 384, (c) => { const g = c.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, '#a9cbe6'); g.addColorStop(0.55, '#e8f0ee'); g.addColorStop(0.56, '#8fae62'); g.addColorStop(1, '#6d9444'); c.fillStyle = g; c.fillRect(0, 0, 1024, 384); c.filter = 'blur(3px)'; const k = rng(seed + 5); for (let i = 0; i < 420; i++) { const x = k() * 1024, tree = Math.sin(x * 0.012) * 30; c.fillStyle = `hsl(${85 + k() * 25} ${35 + k() * 15}% ${24 + k() * 22}%)`; c.beginPath(); c.arc(x, 165 + tree + k() * 45, 10 + k() * 22, 0, 7); c.fill(); } });
    for (const [z, ry] of [[z0 - 7, 0], [z1 + 7, Math.PI]] as const) { const o = put(new THREE.PlaneGeometry(44, 15), new THREE.MeshBasicMaterial({ map: yard, color: '#ffffff' }), 2, 2.4, z, ry); o.castShadow = false; } put(new THREE.PlaneGeometry(40, 15), new THREE.MeshBasicMaterial({ map: yard }), x1 + 7, 2.4, 0, -Math.PI / 2).castShadow = false;

    // Curtains
    const drape = (x: number, z: number, w: number, mt: THREE.Material) => { const g = new THREE.PlaneGeometry(w, 2.42, 40, 1), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 42) * 0.045); g.computeVertexNormals(); const o = put(g, mt, x, 1.24, z); (mt as THREE.MeshStandardMaterial).side = THREE.DoubleSide; return o; };
    const linen = cloth('#f0ebe0'); for (const x of [-5.0, -1.2]) drape(x, z0 + 0.19, 0.62, linen); for (const x of [6.9, 9.7]) drape(x, z0 + 0.19, 0.6, linen);
    for (const [a, b] of [[-5.4, -0.8], [6.5, 10.1]] as const) { const o = cyl(0.014, 0.014, b - a, brass, (a + b) / 2, 2.48, z0 + 0.19, 10); o.rotation.z = Math.PI / 2; }

    // Living
    const sofa = cloth(pick(r, ['#8d9a94', '#c9bda9', '#6f7f8c'])), pillow = cloth(accent), cream = cloth('#ece4d4');
    soft(3.3, 0.02, 2.5, cloth('#d9cfbd'), -3.1, 0.012, -0.4, 0, 0.01); soft(2.9, 0.012, 2.1, cream, -3.1, 0.022, -0.4, 0, 0.005);
    soft(2.35, 0.26, 0.95, sofa, -3.1, 0.3, -2.0); soft(2.35, 0.6, 0.24, sofa, -3.1, 0.6, -2.38, 0, 0.1); for (const x of [-4.2, -2.0]) soft(0.22, 0.46, 0.95, sofa, x, 0.42, -2.0, 0, 0.09);
    for (const x of [-3.62, -2.58]) { soft(1.0, 0.18, 0.78, sofa, x, 0.5, -1.92, 0, 0.08); soft(0.98, 0.44, 0.2, sofa, x, 0.76, -2.22, 0, 0.09).rotation.x = -0.16; }
    for (const [x, c, a] of [[-3.95, pillow, 0.2], [-2.3, cream, -0.25], [-3.55, cream, 0.1]] as const) { const o = soft(0.44, 0.44, 0.15, c, x, 0.8, -2.03, a, 0.07); o.rotation.x = -0.3; }
    for (const x of [-4.1, -2.1]) for (const z of [-2.35, -1.62]) cyl(0.022, 0.016, 0.18, wood, x, 0.09, z, 8);
    soft(1.25, 0.05, 0.66, wood, -3.1, 0.42, -0.55, 0, 0.02); for (const x of [-3.62, -2.58]) for (const z of [-0.8, -0.3]) cyl(0.022, 0.018, 0.4, dark, x, 0.2, z, 8);
    box(-3.4, 0.445, -0.72, -3.08, 0.475, -0.5, mat(accent)); box(-3.37, 0.475, -0.7, -3.11, 0.5, -0.52, mat('#e9e2d2')); cyl(0.09, 0.06, 0.13, white, -2.75, 0.51, -0.5);
    const chair = cloth(accent); for (const [x, z, a] of [[-4.75, -0.1, 1.25], [-1.35, 0.15, -1.2]] as const) { const g = new THREE.Group(), p = (o: THREE.Mesh) => g.add(o); p(soft(0.74, 0.2, 0.7, chair, 0, 0.38, 0, 0, 0.08)); const bk = soft(0.74, 0.56, 0.16, chair, 0, 0.72, -0.3, 0, 0.08); bk.rotation.x = -0.18; p(bk); for (const u of [-0.38, 0.38]) p(soft(0.09, 0.3, 0.62, wood, u, 0.45, 0, 0, 0.03)); for (const u of [-0.32, 0.32]) for (const v of [-0.28, 0.28]) p(cyl(0.02, 0.014, 0.28, wood, u, 0.14, v, 8)); g.position.set(x, 0, z); g.rotation.y = a; s.add(g); }
    // Fireplace wall
    box(x0 + 0.08, 0, 0.75, x0 + 0.42, H, 2.75, mat('#ffffff', { map: rep(S.brick.map, 1.6, 2.2), normalMap: rep(S.brick.normalMap, 1.6, 2.2) })); box(x0 + 0.4, 0.28, 1.25, x0 + 0.45, 1.0, 2.25, dark); box(x0 + 0.4, 1.28, 0.65, x0 + 0.64, 1.38, 2.85, wood); put(new THREE.PlaneGeometry(0.8, 0.22), glow, x0 + 0.456, 0.42, 1.75, Math.PI / 2);
    for (const [z, h] of [[0.95, 0.3], [1.1, 0.2], [2.55, 0.26]] as const) cyl(0.05, 0.07, h, z > 2 ? mat(accent) : white, x0 + 0.53, 1.38 + h / 2, z);
    const art = (x: number, y: number, z: number, w: number, h: number, ry: number, k: number) => { const t = textTexture(256, 256, (c) => { const g = rng(seed + k); c.fillStyle = '#efe7d8'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 6; i++) { c.fillStyle = [accent, '#d8b26a', '#27424a', '#c97b57', '#8fa394'][Math.floor(g() * 5)]!; c.globalAlpha = 0.85; c.beginPath(); c.ellipse(40 + g() * 176, 40 + g() * 176, 20 + g() * 70, 15 + g() * 50, g() * 3, 0, 7); c.fill(); } }); put(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03), wood, x, y, z, ry); const o = put(new THREE.PlaneGeometry(w, h), mat('#fff', { map: t }), x + Math.sin(ry) * 0.018, y, z + Math.cos(ry) * 0.018, ry); o.castShadow = false; };
    art(x0 + 0.44, 1.95, 1.75, 1.0, 0.7, Math.PI / 2, 1); art(5.9, 1.6, -1.2, 1.1, 0.8, -Math.PI / 2, 2); art(8.3, 1.75, z1 - 0.1, 1.2, 0.7, Math.PI, 3); art(-0.2, 1.65, z0 + 0.1, 0.7, 0.9, 0, 4);
    cyl(0.13, 0.15, 0.03, brass, -5.0, 0.015, -2.6); cyl(0.012, 0.012, 1.5, brass, -5.0, 0.76, -2.6, 8); cyl(0.15, 0.22, 0.27, new THREE.MeshStandardMaterial({ color: '#f7ecd6', emissive: '#ffcf8f', emissiveIntensity: 0.7, side: THREE.DoubleSide }), -5.0, 1.6, -2.6);
    const plant = (x: number, z: number, h: number) => { cyl(0.2, 0.15, 0.36, white, x, 0.18, z); const g = new THREE.PlaneGeometry(0.17, 0.5, 2, 5).translate(0, 0.25, 0), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 0.5; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(0.97, t * 0.9 + 0.08))); p.setZ(i, -t * t * 0.2); } g.computeVertexNormals(); const leaf = mat('#4d7a3c', { side: THREE.DoubleSide, roughness: 0.55 }), k = rng(Math.round(x * 100)); for (let i = 0; i < 34; i++) { const o = put(g, leaf, x + (k() - 0.5) * 0.12, 0.4 + (i / 34) * h, z + (k() - 0.5) * 0.12); o.rotation.set(0.35 + k() * 0.8, i * 2.4, 0, 'YXZ'); o.scale.setScalar(0.7 + k() * 0.5); } };
    plant(-0.75, -3.1, 0.95); plant(9.95, -3.05, 0.8);

    // Kitchen: cabinets along the back, an island in front
    const cabM = mat(cab, { roughness: 0.5 }), door = (a: number, b: number, y0: number, y1: number, z: number, out = 1) => { box(a + 0.01, y0 + 0.01, z, b - 0.01, y1 - 0.01, z + 0.02 * out, cabM); for (const [p, q, u, v] of [[a + 0.01, a + 0.07, y0, y1], [b - 0.07, b - 0.01, y0, y1], [a + 0.01, b - 0.01, y0, y0 + 0.07], [a + 0.01, b - 0.01, y1 - 0.07, y1]] as const) box(p, u + 0.01, z + 0.018 * out, q, v - 0.01, z + 0.03 * out, cabM); box((a + b) / 2 - 0.06, y1 - 0.1, z + 0.04 * out, (a + b) / 2 + 0.06, y1 - 0.085, z + 0.055 * out, brass); };
    const kz = z0 + 0.08, kd = kz + 0.6; box(0.7, 0.1, kz, 4.75, 0.88, kd, cabM); box(0.68, 0.88, kz, 4.77, 0.92, kd + 0.03, stone); box(0.7, 0, kz, 4.75, 0.1, kd - 0.06, dark);
    for (let i = 0; i < 7; i++) if (i !== 1) door(0.7 + i * 0.58, 1.28 + i * 0.58, 0.1, 0.86, kd);
    box(1.28, 0.1, kd, 1.86, 0.86, kd + 0.025, steel); box(1.33, 0.25, kd + 0.02, 1.81, 0.66, kd + 0.032, dark); box(1.33, 0.73, kd + 0.05, 1.81, 0.755, kd + 0.075, steel); box(1.3, 0.92, kz + 0.06, 1.84, 0.935, kd - 0.05, dark);
    const tile = mat('#ffffff', { map: rep(S.brick.map, 3.2, 0.5), normalMap: rep(S.brick.normalMap, 3.2, 0.5), roughness: 0.15, color: '#f6f4ee' }); box(0.7, 0.92, kz, 2.0, 1.45, kz + 0.02, tile); box(3.5, 0.92, kz, 4.75, 1.45, kz + 0.02, tile); box(2.0, 0.92, kz, 3.5, 1.05, kz + 0.02, tile);
    box(1.3, 1.62, kz, 1.84, 1.78, kz + 0.48, steel); box(1.45, 1.78, kz, 1.69, H, kz + 0.28, steel); for (const [a, b] of [[0.7, 1.28], [3.6, 4.18], [4.18, 4.75]] as const) { box(a, 1.45, kz, b, 2.3, kz + 0.34, cabM); door(a, b, 1.45, 2.3, kz + 0.34); }
    box(4.8, 0, kz, 5.72, 1.82, kz + 0.68, steel); box(5.25, 0.62, kz + 0.68, 5.27, 1.8, kz + 0.685, dark); for (const x of [5.2, 5.32]) box(x - 0.012, 0.85, kz + 0.71, x + 0.012, 1.55, kz + 0.735, steel); box(4.76, 1.86, kz, 5.76, 2.3, kz + 0.6, cabM);
    cyl(0.014, 0.014, 0.3, brass, 2.75, 1.07, kz + 0.12, 10); const tap = put(new THREE.TorusGeometry(0.09, 0.013, 8, 16, Math.PI), brass, 2.75, 1.22, kz + 0.21, -Math.PI / 2); tap.castShadow = false;
    box(1.5, 0.08, -1.5, 3.9, 0.88, -0.72, mat(accent, { roughness: 0.5 })); box(1.36, 0.88, -1.56, 4.04, 0.94, -0.42, stone);
    for (const x of [1.95, 2.7, 3.45]) { cyl(0.17, 0.16, 0.06, wood, x, 0.66, -0.25); for (let i = 0; i < 4; i++) { const o = cyl(0.013, 0.013, 0.68, dark, x + Math.cos(i * 1.57 + 0.78) * 0.15, 0.32, -0.25 + Math.sin(i * 1.57 + 0.78) * 0.15, 8); o.rotation.set(Math.sin(i * 1.57 + 0.78) * -0.12, 0, Math.cos(i * 1.57 + 0.78) * 0.12); } }
    for (const x of [2.05, 3.35]) { cyl(0.006, 0.006, 0.95, dark, x, 2.28, -1.05, 6); put(new THREE.SphereGeometry(0.13, 24, 16), glow, x, 1.75, -1.05); cyl(0.05, 0.09, 0.08, brass, x, 1.86, -1.05); const l = new THREE.PointLight('#ffd9a6', 1.6, 6, 2); l.position.set(x, 1.6, -1.05); s.add(l); }
    cyl(0.17, 0.09, 0.09, wood, 2.45, 0.985, -1.0); for (let i = 0; i < 6; i++) put(new THREE.SphereGeometry(0.043, 14, 10), mat(i % 2 ? '#d98a2b' : '#7f9f3a', { roughness: 0.5 }), 2.45 + Math.cos(i) * 0.075, 1.045, -1.0 + Math.sin(i) * 0.075);

    // Dining
    soft(1.9, 0.05, 0.95, wood, 3.9, 0.74, 1.85, 0, 0.02); for (const x of [3.15, 4.65]) for (const z of [1.5, 2.2]) box(x - 0.03, 0, z - 0.03, x + 0.03, 0.72, z + 0.03, wood);
    for (const x of [3.4, 4.4]) for (const [z, d] of [[1.15, -1], [2.55, 1]] as const) { soft(0.46, 0.06, 0.44, cream, x, 0.46, z, 0, 0.025); soft(0.44, 0.4, 0.04, wood, x, 0.8, z + d * 0.21, 0, 0.02); for (const u of [-0.19, 0.19]) for (const v of [-0.18, 0.18]) cyl(0.016, 0.013, 0.45, wood, x + u, 0.22, z + v, 8); }
    cyl(0.07, 0.05, 0.22, mat(accent), 3.9, 0.87, 1.85); for (let i = 0; i < 9; i++) put(new THREE.SphereGeometry(0.045, 10, 8), mat(i % 3 ? '#f1e6d6' : '#d98b74'), 3.9 + Math.cos(i * 2.4) * 0.085, 1.06 + (i % 3) * 0.05, 1.85 + Math.sin(i * 2.4) * 0.085);
    cyl(0.006, 0.006, 0.8, dark, 3.9, 2.35, 1.85, 6); cyl(0.12, 0.34, 0.2, brass, 3.9, 1.88, 1.85, 28); const dl = new THREE.PointLight('#ffd9a6', 2, 5, 2); dl.position.set(3.9, 1.65, 1.85); s.add(dl);

    // Bedroom
    const duvet = cloth('#f3efe6'); soft(2.6, 0.02, 2.4, cloth('#cfc6b6'), 8.4, 0.012, -0.7, 0, 0.01); soft(1.75, 0.28, 2.1, wood, 8.4, 0.24, -1.9, 0, 0.03); soft(1.7, 0.26, 2.05, duvet, 8.4, 0.48, -1.88, 0, 0.1); soft(1.78, 0.1, 1.3, duvet, 8.4, 0.6, -1.5, 0, 0.05); soft(1.8, 0.05, 0.5, cloth(accent), 8.4, 0.66, -1.12, 0, 0.025); soft(1.85, 1.0, 0.12, cloth(accent), 8.4, 0.75, -2.98, 0, 0.06);
    for (const x of [8.0, 8.8]) { const o = soft(0.68, 0.42, 0.17, white, x, 0.8, -2.72, 0, 0.085); o.rotation.x = -0.5; const o2 = soft(0.5, 0.34, 0.14, cream, x, 0.78, -2.5, 0, 0.07); o2.rotation.x = -0.6; }
    for (const x of [7.15, 9.65]) { soft(0.48, 0.5, 0.42, wood, x, 0.27, -2.7, 0, 0.02); box(x - 0.2, 0.3, -2.485, x + 0.2, 0.44, -2.47, white); cyl(0.05, 0.075, 0.2, mat('#d9d2c4'), x, 0.62, -2.7); cyl(0.1, 0.15, 0.18, new THREE.MeshStandardMaterial({ color: '#f7ecd6', emissive: '#ffcf8f', emissiveIntensity: 0.9 }), x, 0.82, -2.7); }
    soft(1.6, 0.8, 0.45, wood, 8.3, 0.42, z1 - 0.34, 0, 0.02); for (const x of [7.9, 8.7]) for (const y of [0.22, 0.46, 0.7]) box(x - 0.37, y - 0.1, z1 - 0.585, x + 0.37, y + 0.1, z1 - 0.57, white);

    const sun = new THREE.DirectionalLight('#fff0d6', 5.5); sun.position.set(-5.5, 6.2, -10); sun.target.position.set(1.6, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); const c = sun.shadow.camera; c.left = -10; c.right = 10; c.top = 8; c.bottom = -8; c.near = 1; c.far = 30; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    s.add(sun, sun.target, new THREE.HemisphereLight('#f3f6fa', '#b99f7e', 1.55)); for (const [x, z] of [[-3.1, -2.6], [2.8, 2.6], [8.3, -2.6]] as const) { const l = new THREE.PointLight('#eaf2ff', 3.4, 9, 1.8); l.position.set(x, 1.9, z); s.add(l); }
  }

  clampTo(x: number, z: number): [number, number] { return [Math.min(this.walls.x1 - 0.5, Math.max(this.walls.x0 + 0.7, x)), Math.min(this.walls.z1 - 0.4, Math.max(this.walls.z0 + 0.9, z))]; }
  dispose() { this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.dispose(); } if (o instanceof THREE.Light) o.dispose(); }); }
}
