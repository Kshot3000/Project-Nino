// Trees where the government's laser scan found them, at the height it measured.
import { BufferAttribute, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './mesh.js';

function blob(seed, detail, sx, sy, y) {
  const g = new IcosahedronGeometry(1, detail), p = g.attributes.position, R = (x, y0, z) => 1 + 0.16 * Math.sin(x * 5 + seed) * Math.cos(z * 4 + y0 * 3 + seed);
  for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i), k = R(v.x, v.y, v.z); p.setXYZ(i, v.x * k * sx, v.y * k * sy + y, v.z * k * sx); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new Vector3(p.getX(i) / sx, (p.getY(i) - y) / sy, p.getZ(i) / sx).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
}
const tint = (g, lo, hi) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); g.computeBoundingBox(); const { min, max } = g.boundingBox; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - min.y) / (max.y - min.y), k = lo + (hi - lo) * t; c.set([k, k, k], i * 3); } g.setAttribute('color', new BufferAttribute(c, 3)); return g.index ? g.toNonIndexed() : g; };
export function trees(d, mat, depth, share, near) {
  const trunk = () => tint(new CylinderGeometry(0.22, 0.3, 3, 5, 1, true).translate(0, 1.5, 0), 0.42, 0.42);
  const leafy = mergeGeometries([trunk(), tint(blob(1, near ? 2 : 1, 3.1, 2.9, 5.4), 0.74, 1.08), ...(near ? [tint(blob(4, 1, 2, 1.9, 7).translate(1.2, 0, 0.7), 0.82, 1.1)] : [])]);
  const fir = mergeGeometries([trunk(), ...[[2.6, 4.4, 3.4], [2, 3.8, 5.8], [1.3, 3, 8]].map(([r, h, y]) => tint(new ConeGeometry(r, h, 7, 1, true).translate(0, y, 0), 0.6, 1))]);
  const greens = ['#7fb95a', '#93c566', '#6aa955', '#a3cd70', '#8abd5f'].map((c) => new Color(c)), firs = ['#549471', '#5fa178'].map((c) => new Color(c)), groups = [[], []];
  d.t.forEach((t, i) => { if ((i * 0.61803) % 1 < share) groups[t[2] === 3 ? 1 : 0].push([t, i]); });
  const M = new Matrix4(), Q = new Quaternion(), up = new Vector3(0, 1, 0);
  return [leafy, fir].map((g, k) => {
    const list = groups[k], mesh = new InstancedMesh(g, mat, list.length); mesh.customDepthMaterial = depth;
    list.forEach(([t, i], n) => { const R = rng(i + 5), s = t[3] / (k ? 9.5 : near ? 9 : 8.3), pal = k ? firs : greens; mesh.setMatrixAt(n, M.compose(new Vector3(t[0], 0, t[1]), Q.setFromAxisAngle(up, R() * 6.3), new Vector3(s, s, s * (0.94 + R() * 0.12)))); mesh.setColorAt(n, pal[Math.floor(R() * pal.length)]); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
  }).filter((m) => m.count);
}
