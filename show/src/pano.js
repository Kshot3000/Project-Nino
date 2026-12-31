// Shows a 360 photo as a room you look around in. Doors walk you to the next room: the picture moves toward the door while the next room opens around you.
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const FS = `#version 300 es
precision highp float;uniform vec2 res,mid;uniform vec3 a,b;uniform float k;uniform sampler2D A,B;out vec4 o;const float PI=3.14159265;
vec3 at(sampler2D T,vec3 v){vec2 p=((gl_FragCoord.xy-res*mid)*2.)/res.y*v.z;vec3 d=normalize(vec3(p.x,1.,p.y));float c=cos(v.y),s=sin(v.y);d=vec3(d.x,d.y*c-d.z*s,d.y*s+d.z*c);float q=atan(d.x,d.y)+v.x;return textureLod(T,vec2(fract(q/(2.*PI)),.5-asin(clamp(d.z,-1.,1.))/PI),0.).rgb;}
void main(){vec3 c=k<1.?at(A,a):vec3(0);if(k>0.)c=mix(c,at(B,b),k);o=vec4(c,1);}`;
const TAU = Math.PI * 2, rad = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => x * x * (3 - 2 * x);
export const calm = matchMedia('(prefers-reduced-motion:reduce)');

/** base is the folder with the pictures. Returns { load, draw, size } for a caller that decides every frame. */
export function painter(cv, base) {
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) return null;
  const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(pr, x); } gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr); gl.bindVertexArray(gl.createVertexArray());
  const U = Object.fromEntries(['res', 'mid', 'a', 'b', 'k', 'A', 'B'].map((n) => [n, gl.getUniformLocation(pr, n)])); gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1);
  const big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 && !navigator.connection?.saveData, tex = new Map();
  const put = async (name, file) => { const r = await fetch(`${base}${file}`); if (!r.ok) throw Error(file); const m = await createImageBitmap(await r.blob()), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m); m.close(); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const e = tex.get(name); if (e.t) gl.deleteTexture(e.t); e.t = t; e.fresh = true; };
  const load = (name) => { if (!tex.has(name)) { const e = { t: null }; tex.set(name, e); e.p = put(name, `${name}-s.webp`).catch((x) => { tex.delete(name); throw x; }); if (big) e.p.then(() => put(name, `${name}.webp`)).catch(() => {}); } return tex.get(name).p; };
  const v = (s) => [s.yaw * TAU, s.pitch * rad, Math.tan((s.fov * rad) / 2)];
  return {
    load, has: (n) => !!tex.get(n)?.t, fresh: () => { let f = false; for (const e of tex.values()) if (e.fresh) { f = true; e.fresh = false; } return f; },
    size(max = 1.75) { const d = Math.min(devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1.5 : max), w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); },
    draw(A, B = null, k = 0, mid = [0.5, 0.5]) { gl.uniform2f(U.res, cv.width, cv.height); gl.uniform2f(U.mid, ...mid); gl.uniform3f(U.a, ...v(A)); if (B) gl.uniform3f(U.b, ...v(B)); gl.uniform1f(U.k, B ? k : 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.get(A.pano)?.t ?? null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B ? tex.get(B.pano)?.t ?? null : null); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  };
}
/** a vertical field of view that keeps the room as wide on a tall phone as on a desk */
export const fit = (fov, cv) => { const r = cv.clientWidth / cv.clientHeight; return r > 1.2 ? fov : (2 * Math.atan(Math.tan((fov * rad) / 2) * Math.min(1.42, 1.2 / r))) / rad; };

/** box holds a canvas, .doors and any [data-room] buttons. rooms: [{pano, name, look, doors}] */
export function createRooms(box, rooms, base, onroom, ontouch) {
  const cv = box.querySelector('canvas'), P = painter(cv, base), layer = box.querySelector('.doors'); if (!P) return null;
  let at = 0, V = null, go = null, dirty = true, on = false, raf = 0, last = 0, vy = 0, idle = 0, touched = false, pan = null; const chips = [...box.querySelectorAll('[data-room]')];
  const start = (i) => { const r = rooms[i]; return { pano: r.pano, yaw: r.look[0], pitch: r.look[1], fov: fit(r.look[2], cv) }; };
  let doors = []; const setDoors = () => { layer.textContent = ''; doors = (rooms[at].doors ?? []).map(([yaw, pitch, to, say]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'door'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = say; b.onclick = () => { ontouch?.(); walk(to, yaw, pitch); }; layer.append(b); return { b, yaw, pitch }; }); };
  const mark = () => { chips.forEach((c, i) => c.setAttribute('aria-pressed', i === at)); onroom?.(rooms[at], at); };
  async function walk(to, yaw, pitch) { if (go || to === at) return; const mine = (go = { to, t: 0, from: { ...V }, yaw, pitch, wait: true }); box.classList.add('busy'); wake(); try { await P.load(rooms[to].pano); mine.wait = false; } catch { go = null; } box.classList.remove('busy'); }
  const place = () => { const W = cv.clientWidth, H = cv.clientHeight, tz = Math.tan((V.fov * rad) / 2), c = Math.cos(V.pitch * rad), s = Math.sin(V.pitch * rad); for (const d of doors) { let a = (d.yaw - V.yaw) * TAU; const e = d.pitch * rad, x = Math.sin(a) * Math.cos(e), y0 = Math.cos(a) * Math.cos(e), z0 = Math.sin(e), y = y0 * c + z0 * s, z = z0 * c - y0 * s; d.b.hidden = !!go || y < 0.2; if (!d.b.hidden) d.b.style.transform = `translate(${W / 2 + (x / y / tz) * (H / 2)}px,${H / 2 - (z / y / tz) * (H / 2)}px)`; } };
  const frame = (now) => {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!V) return; if (P.fresh()) dirty = true;
    if (go) {
      if (!go.wait) go.t = calm.matches ? 1 : Math.min(1, go.t + dt / 1.5); const e = ease(go.t), f = go.from; let dy = go.yaw == null ? 0 : go.yaw - f.yaw; dy -= Math.round(dy); const N = start(go.to), k = ease(clamp((go.t - 0.45) / 0.45, 0, 1)), A = { pano: f.pano, yaw: f.yaw + dy * ease(clamp(go.t * 1.8, 0, 1)), pitch: f.pitch + ((go.pitch ?? f.pitch) - f.pitch) * e, fov: f.fov * (1 - 0.62 * e) }, B = { ...N, fov: N.fov * (1.28 - 0.28 * ease(clamp((go.t - 0.4) / 0.6, 0, 1))) };
      V = go.t >= 1 ? N : A; go.t >= 1 ? P.draw(N) : P.draw(A, B, k); if (go.t >= 1) { at = go.to; go = null; pan = null; idle = 0; setDoors(); mark(); } dirty = true;
    } else {
      if (pan) { pan.t = calm.matches ? 1 : Math.min(1, pan.t + dt / 2.2); const e = ease(pan.t); V.yaw = pan.yaw + pan.dy * e + pan.on * 0.0035; V.pitch = pan.p0 + (pan.p1 - pan.p0) * e; if (!calm.matches && pan.t > 0.7) pan.on += dt; dirty = true; }
      if (Math.abs(vy) > 1e-5 && !pt.size) { V.yaw += vy; vy *= Math.exp(-dt * 4); dirty = true; }
      // a slow look round until someone takes over
      if (!touched && !calm.matches) { idle += dt; V.yaw = rooms[at].look[0] + Math.sin(idle * 0.16) * 0.045; dirty = true; }
      if (dirty) P.draw(V);
    }
    place(); const more = go || dirty || Math.abs(vy) > 1e-5 || !touched; dirty = false; if (on && more) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }; const touch = () => { touched = true; if (pan) { pan = null; ontouch?.(); } dirty = true; wake(); };
  const pt = new Map(); let pinch = 0;
  cv.onpointerdown = (e) => { pt.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); vy = 0; touch(); }; cv.onpointerup = cv.onpointercancel = (e) => { pt.delete(e.pointerId); pinch = 0; };
  cv.onpointermove = (e) => { const p = pt.get(e.pointerId); if (!p || !V || go) return; const k = (2 * Math.tan((V.fov * rad) / 2)) / cv.clientHeight; if (pt.size === 1) { vy = (-(e.clientX - p[0]) * k) / TAU; V.yaw += vy;  if (e.pointerType !== 'touch') V.pitch = clamp(V.pitch + ((e.clientY - p[1]) * k) / rad, -60, 60); } pt.set(e.pointerId, [e.clientX, e.clientY]); if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) V.fov = clamp((V.fov * pinch) / d, 35, 110); pinch = d; } touch(); };
  cv.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (d && V) { V.yaw += d; e.preventDefault(); touch(); } });
  const goto = (i) => { const d = rooms[at].doors?.find((d) => d[2] === i); return walk(i, d?.[0], d?.[1]); }; chips.forEach((c, i) => (c.onclick = () => { ontouch?.(); goto(i); }));
  new ResizeObserver(() => { P.size(); if (V && !touched && !go) V.fov = start(at).fov; dirty = true; wake(); }).observe(cv); new IntersectionObserver(([e]) => { on = e.isIntersecting; dirty = true; wake(); }).observe(box);
  P.load(rooms[0].pano).then(() => { V = start(0); setDoors(); mark(); box.classList.add('live'); wake(); rooms[0].doors?.forEach((d) => P.load(rooms[d[2]].pano).catch(() => {})); }).catch(() => {});
  return { goto, get at() { return at; }, get ready() { return !!V; }, get walking() { return !!go; }, face(yaw, pitch) { if (!V) return; let dy = yaw - V.yaw; dy -= Math.round(dy); touched = true; vy = 0; pan = { t: 0, on: 0, yaw: V.yaw, dy, p0: V.pitch, p1: pitch }; dirty = true; wake(); }, rest() { pan = null; } };
}
