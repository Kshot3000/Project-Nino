// The walk: a round Earth built from public aerial pictures, and real streets rebuilt from 360 street photos with a distance for every point.
// Each place in cities.json works the same way, so a new city is a new folder of pictures and one new entry.
// Made for the street walk page first, then fitted into any box on any page here.
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const FS = `#version 300 es
precision highp float;uniform vec2 res;uniform float tz,f;uniform mat3 V,R0,R1;uniform vec3 C0,C1;uniform sampler2D I0,I1,D0,D1;uniform float dmax,al;out vec4 o;const float PI=3.14159265;
vec2 uvOf(vec3 d){return vec2(.5+atan(d.x,d.y)/(2.*PI),.5-atan(d.z,length(d.xy))/PI);}
float inv(sampler2D D,vec2 u){float q=textureLod(D,u,0.).r;return max(q*q*dmax,.0025);}
float gap(vec3 X,mat3 R,sampler2D D){return length(X)-1./inv(D,uvOf(R*X));}
vec3 look(vec3 d,vec3 c,mat3 R,sampler2D I,sampler2D D,out float e){ // follow the line of sight to the first surface; e says how stretched the photo is there
 const int K=34;float lo=.5,hi=400.;
 for(int k=0;k<=K;k++){float t=float(k)/float(K),s=1./mix(.42,.0025,1.-(1.-t)*(1.-t));if(gap(c+d*s,R,D)>=0.){hi=s;break;}lo=s;}
 for(int k=0;k<8;k++){float m=2./(1./lo+1./hi);if(gap(c+d*m,R,D)>=0.)hi=m;else lo=m;}
 vec2 u=uvOf(R*(c+d*hi)),h=vec2(1.6/1024.,1.6/512.);float a=inv(D,u-vec2(h.x,0)),b=inv(D,u+vec2(h.x,0)),p=inv(D,u-vec2(0,h.y)),q=inv(D,u+vec2(0,h.y));
 e=max(abs(a-b)/(a+b),max(0.,abs(p-q)/(p+q)-.12));e*=e;return textureLod(I,u,0.).rgb;}
void main(){vec2 p=(gl_FragCoord.xy*2.-res)/res.y*tz;vec3 d=normalize(V*vec3(p.x,1.,p.y));float e0,e1;
 vec3 a=look(d,C0,R0,I0,D0,e0),b=look(d,C1,R1,I1,D1,e1);float k=smoothstep(.22,.78,f),w0=(1.-k+.002)/(.004+e0),w1=(k+.002)/(.004+e1);o=vec4((a*w0+b*w1)/max(w0+w1,1e-6),al);}`;
const FA=`#version 300 es
precision highp float;uniform vec2 res,cam,uv0,usa;uniform float tz,h,lat0,sky;uniform mat3 V;uniform float w[9];uniform sampler2D T0,T1,T2,T3,T4,T5,T6,T7,T8;out vec4 o;const float R=6378137.,PI=3.14159265;
float ath(float x){return .5*log((1.+x)/(1.-x));}
vec3 pick(int k,vec2 q){if(k==1)return texture(T1,q).rgb;if(k==2)return texture(T2,q).rgb;if(k==3)return texture(T3,q).rgb;if(k==4)return texture(T4,q).rgb;if(k==5)return texture(T5,q).rgb;if(k==6)return texture(T6,q).rgb;if(k==7)return texture(T7,q).rgb;return texture(T8,q).rgb;}
void main(){vec2 p=(gl_FragCoord.xy*2.-res)/res.y*tz;vec3 d=normalize(V*vec3(p.x,1.,p.y));float b=(R+h)*d.z,c=h*(2.*R+h),D=b*b-c;
 vec3 air=mix(vec3(.012,.02,.05),vec3(.86,.91,.95),sky);
 if(D<0.||b>0.){float m=sqrt(max(dot(vec2(length(d.xy)*(R+h)),vec2(.5)),0.));float near=length(cross(vec3(0,0,R+h),d))/R-1.;o=vec4(air+vec3(.25,.45,.8)*exp(-max(near,0.)*28.)*(1.-sky),1);return;}
 float t=c/(-b+sqrt(D));vec2 e=d.xy*t;float dz=-dot(e,e)/(R+sqrt(max(R*R-dot(e,e),0.)));if(R+h+t*d.z<0.)dz=-2.*R-dz;
 float s0=sin(lat0),c0=cos(lat0),ds=(e.y*c0+dz*s0)/R,s1=clamp(s0+ds,-.9999,.9999),lon=atan(e.x,(R+dz)*c0-e.y*s0);
 vec2 m=cam+vec2(lon,ath(clamp(ds/(1.-s0*(s0+ds)),-.99999,.99999)))/(2.*PI);                    // map position measured from the place, in whole-Earth widths
 vec2 g=uv0+vec2(m.x,-m.y);vec3 col=textureGrad(T0,vec2(g.x,clamp(g.y,.004,.996)),dFdx(m)*vec2(1,-1),dFdy(m)*vec2(1,-1)).rgb;float z=1.;
 for(int k=1;k<9;k++){z*=4.;vec2 q=(k==1?m-usa:m)*z;float edge=1.-smoothstep(.36,.495,max(abs(q.x),abs(q.y))),a=edge*w[k];vec3 x=pick(k,vec2(.5+q.x,.5-q.y));col=mix(col,x,a);}
 float rim=pow(1.-clamp(-d.z*0.+dot(normalize(vec3(e,R+dz)),-d),0.,1.),3.);col=mix(col,mix(vec3(.45,.65,.95),air,sky),rim*mix(.75,.9,sky)*(sky>.5?smoothstep(.2,1.,rim):1.));o=vec4(col,1);}`;
const rad = Math.PI / 180, lerp = (a, b, f) => a + (b - a) * f, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => x * x * (3 - 2 * x), num = (i) => String(i).padStart(3, '0');
const mx = (l) => l / 360, my = (l) => Math.asinh(Math.tan(l * rad)) / (2 * Math.PI), turnTo = (a, b, t) => a + ((((b - a + 540) % 360) + 360) % 360 - 180) * t;
const FAR = 1.35e7, HOME = { lon: -96, lat: 38.3 }, USA = [0.234375, 0.375]; // the middle of usa.webp, which covers a quarter of the map's width

/** box holds a canvas, buttons with data-do (fwd, back, auto, up) and elements with data-say (title, note). opts: base, cities, start, onplace */
export function createWalk(box, opts) {
  const cv = box.querySelector('canvas'), gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const find = (k) => box.querySelector(`[data-do=${k}]`), say = (k, t) => { const e = box.querySelector(`[data-say=${k}]`); if (e && e.textContent !== t) e.textContent = t; };
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, small = matchMedia('(pointer:coarse)').matches, saver = navigator.connection?.saveData;
  const compile = (fs) => { const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); gl.useProgram(p); return p; };
  const pr = compile(FS), U = Object.fromEntries(['res', 'tz', 'f', 'V', 'R0', 'R1', 'C0', 'C1', 'I0', 'I1', 'D0', 'D1', 'dmax', 'al'].map((k) => [k, gl.getUniformLocation(pr, k)])); [U.I0, U.I1, U.D0, U.D1].forEach((u, i) => gl.uniform1i(u, i));
  const pa = compile(FA), Q = Object.fromEntries(['res', 'cam', 'uv0', 'usa', 'tz', 'h', 'lat0', 'sky', 'V', 'w'].map((k) => [k, gl.getUniformLocation(pa, k)])); for (let k = 0; k < 9; k++) gl.uniform1i(gl.getUniformLocation(pa, `T${k}`), k);
  gl.bindVertexArray(gl.createVertexArray()); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); const big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;

  // ---- Pictures
  const packs = new Map(), pack = (u) => { if (!packs.has(u)) packs.set(u, fetch(u).then((r) => { if (!r.ok) throw Error(u); return r.blob(); }).catch((e) => { packs.delete(u); throw e; })); return packs.get(u); };
  const upload = (m, unit, data, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, data ? gl.R8 : gl.RGBA8, data ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, m); m.close(); if (mip) gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_WRAP_S, mip === 'edge' ? gl.CLAMP_TO_EDGE : gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const RAW = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  // small pictures come eight to a file, stacked
  const photo = async (url, data, k) => { if (k != null) return upload(await createImageBitmap(await pack(url), 0, k * 512, 1024, 512, RAW), 7, data); const r = await fetch(url); if (!r.ok) throw Error(url); return upload(await createImageBitmap(await r.blob(), RAW), 7, data); };
  const S = { lo: new Map(), hi: new Map(), d: new Map() }, busy = new Set(), near = small ? 1 : 4; let jobs = 0, gen = 0;
  const need = (k, i, url, data, at) => { const G = gen, id = `${G}${k}${i}`; if (i < 0 || i >= N || S[k].has(i) || busy.has(id) || jobs > 5) return; busy.add(id); jobs++; photo(url, data, at).then((t) => { if (G === gen) S[k].set(i, t); else gl.deleteTexture(t); }).catch((e) => console.warn(e)).finally(() => { jobs--; setTimeout(() => busy.delete(id), S[k].has(i) || G !== gen ? 0 : 1500); }); };
  const drop = (k, at, r) => { for (const [i, t] of S[k]) if (Math.abs(i - at) > r) { gl.deleteTexture(t); S[k].delete(i); } };
  const stream = (i) => { if (!street) return; for (let q = 0; q <= 14; q++) for (const j of q ? [i + q * dir, i - q * dir] : [i]) { const g = String(j >> 3).padStart(2, '0'); need('d', j, `${street.base}p/d${g}.png`, 1, j & 7); need('lo', j, `${street.base}p/lo${g}.webp`, 0, j & 7); if (big && !saver && q <= near) need('hi', j, `${street.base}hi/${num(j)}.webp`); } drop('hi', i, near + 1); drop('lo', i, 24); drop('d', i, 24); };

  // ---- The street being walked
  const places = opts.cities.map((c) => ({ ...c, base: `${opts.base}streets/${c.id}/`, name: `${c.town}, ${c.state}` }));
  let sc, N = 0, T, L, A, A0, Z, SIDE, street = null, s = 0, side = 0, dir = 1, pitch = 0, fov = 68, vs = 0, vx = 0, auto = 0, yaw = 0, shown = 0, land = 0;
  const seg = (s) => { let i = 0; while (i < N - 2 && L[i + 1] < s) i++; return i; }, head = (s) => { const a = Math.max(0, seg(s) - 1), b = Math.min(N - 1, a + 3); return Math.atan2(T[b][0] - T[a][0], T[b][1] - T[a][1]); };
  const pic = (i) => S.hi.get(i) || S.lo.get(i), have = (i) => pic(i) && S.d.has(i);
  const enter = (P) => {
    if (P === street) return; street = P; gen++; for (const k in S) { for (const t of S[k].values()) gl.deleteTexture(t); S[k].clear(); }
    sc = P.sc; N = sc.photos.length; T = sc.photos.map((p) => p.t); L = [0]; for (let i = 1; i < N; i++) L.push(L[i - 1] + Math.hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1]));
    // the first and last photos have neighbours on one side only, so stay inside them
    A = L[Math.min(3, N - 2)]; A0 = sc.land ? L[sc.land] : A; Z = L[Math.min(sc.end || N, N - 2)]; SIDE = sc.side; s = A0; side = 0; dir = 1; vs = vx = 0; shown = 0; yaw = head(s); gl.useProgram(pr); gl.uniform1f(U.dmax, sc.dmax);
  };
  const ready = (P) => (P.ready ??= (async () => {
    P.sc = await (await fetch(`${P.base}scene.json`)).json(); P.tex = [];
    for (let k = 2; k < P.levels; k++) P.tex[k] = await pack(`${P.base}air/${k}.webp`).then((b) => createImageBitmap(b)).then((m) => upload(m, 15, 0, 'edge')).catch((e) => (console.warn(e), null));
  })().catch((e) => { P.ready = null; throw e; }));
  let usa = null, w1 = 0; pack(`${opts.base}streets/usa.webp`).then((b) => createImageBitmap(b)).then((m) => { usa = upload(m, 15, 0, 'edge'); wake(); }).catch(() => {});
  let world = null; const space = pack(`${opts.base}streets/world.webp`).then((b) => createImageBitmap(b)).then((m) => { world = upload(m, 15, 0, 'wrap'); });

  // ---- The view from above
  let mode = 'air', cur = places[0], fly = null; let roam = false; const E = { ...HOME, h: FAR, yaw: 0, pitch: -90, fov: 45 };
  const view = (y, p) => { const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p); return [cy, -sy, 0, sy * cp, cy * cp, sp, -sy * sp, -cy * sp, cp]; };
  const layer = box.querySelector('.pins'), pins = places.map((P, i) => { const b = document.createElement('button'); b.className = 'pin'; b.type = 'button'; const nm = document.createElement('span'); nm.className = 'pinname'; nm.textContent = P.town; b.setAttribute('aria-label', P.name); b.append(nm); b.hidden = true; b.onclick = () => visit(i); layer.append(b); return b; });
  // high enough to fit the whole country on this screen, from coast to coast
  const home = () => { const a = cv.clientWidth / Math.max(1, cv.clientHeight); return a < 0.95 ? 6.3e6 : clamp(6.2e6 / a, 4.45e6, 6.3e6); };
  const wideFix = () => Math.tan((E.fov * rad) / 2) * Math.max(1, E.h > 2e6 ? (cv.height / cv.width) * 0.95 : 1);
  const show = () => {
    const w = mode === 'walk', where = w ? 'walk' : fly ? 'fly' : 'air'; box.dataset.mode = where; const P = w ? street : fly?.to ?? null;
    say('title', w ? P.name : fly?.to ? P.name : fly ? 'Back to the map' : 'Pick a city'); say('note', w ? `${P.photos} real street photos${P.taken ? `, taken ${P.taken}` : ''}. Drag to look around.` : fly?.to ? 'Flying there' : fly ? '' : 'Pick one by name and you fly down to its street.');
    opts.onplace?.(P?.id ?? null, where);
  };
  const go = (v) => { auto = v; const b = find('auto'); if (b) { b.textContent = v ? 'Stop' : 'Walk for me'; b.setAttribute('aria-pressed', !!v); } };
  async function visit(i) {
    const P = places[i]; go(0); keys.clear(); mode = 'air'; land = 0; const mine = (fly = { to: P, t: 0, wait: 1, a: { ...E }, dur: 10 }); show(); wake();
    try { await ready(P); } catch { if (fly === mine) { fly = null; show(); say('note', 'That street could not load. Check the connection and try again.'); } return; } if (fly === mine) { enter(P); fly.wait = 0; }
  }
  const up = () => { roam = false; go(0); keys.clear(); mode = 'air'; fly = { to: null, t: 0, wait: 0, a: { ...E }, dur: 5 }; show(); wake(); };
  const drawAir = () => {
    const P = cur, vh = E.h * 2 * Math.tan((E.fov * rad) / 2), co = Math.cos(E.lat * rad), w = [1]; if (usa && !w1) w1 = performance.now(); const fade = clamp((performance.now() - w1) / 500, 0, 1); for (let k = 1; k < 9; k++) { const z = (40075016 * co) / 4 ** k; w[k] = (k > 1 ? P.tex?.[k] : usa) ? ease(clamp((1.9 * z - vh) / z, 0, 1)) : 0; }
    gl.useProgram(pa); gl.disable(gl.BLEND); gl.uniform2f(Q.res, cv.width, cv.height); gl.uniform2f(Q.cam, mx(E.lon) - mx(P.lon), my(E.lat) - my(P.lat)); gl.uniform2f(Q.uv0, 0.5 + mx(P.lon), 0.5 - my(P.lat)); gl.uniform2f(Q.usa, USA[0] - 0.5 - mx(P.lon), 0.5 - USA[1] - my(P.lat)); w[1] *= fade; gl.uniform1f(Q.tz, wideFix()); gl.uniform1f(Q.h, E.h); gl.uniform1f(Q.lat0, E.lat * rad); gl.uniform1f(Q.sky, 1 - ease(clamp((Math.log(E.h) - 9) / 4, 0, 1))); gl.uniformMatrix3fv(Q.V, false, view(E.yaw * rad, E.pitch * rad)); gl.uniform1fv(Q.w, w);
    for (let k = 0; k < 9; k++) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, (k > 1 ? P.tex?.[k] : k ? usa : world) || null); } gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const placePins = () => {
    const V = view(E.yaw * rad, E.pitch * rad), R = 6378137, tz = wideFix(), on = mode === 'air' && !fly && world, W = cv.clientWidth, H = cv.clientHeight, put = [];
    places.forEach((P, i) => {
      const b = pins[i], a = P.lat * rad, f = E.lat * rad, l = (P.lon - E.lon) * rad, x = R * Math.cos(a) * Math.sin(l), y = R * (Math.sin(a) * Math.cos(f) - Math.cos(a) * Math.cos(l) * Math.sin(f)), z = R * (Math.sin(a) * Math.sin(f) + Math.cos(a) * Math.cos(l) * Math.cos(f)), q = z - R - E.h, X = V[0] * x + V[1] * y + V[2] * q, F = V[3] * x + V[4] * y + V[5] * q, up = V[6] * x + V[7] * y + V[8] * q, vis = on && F > 0 && z > (R * R) / (R + E.h); b.hidden = !vis; if (!vis) return;
      put.push({ b, lat: P.lat, lon: P.lon, x: W / 2 + (X / F / tz) * (H / 2), y: H / 2 - (up / F / tz) * (H / 2) });
    });
    // names of nearby cities fan out down a column beside their dots, so none covers another
    // a phone has no room for them all, so one name shows at a time
    if (W < 700) { const n = still ? 0 : Math.floor(performance.now() / 2600) % places.length; for (const p of put) { p.b.style.transform = `translate(${p.x}px,${p.y}px)`; p.b.style.setProperty('--dy', '0px'); p.b.style.setProperty('--dx', '0px'); p.b.classList.toggle('left', p.x > W / 2 + 20); p.b.classList.toggle('lit', p.b === pins[n]); } layer.classList.add('one'); return; } layer.classList.remove('one');
    put.sort((a, b) => b.lat - a.lat); const groups = []; for (const p of put) { const g = groups.find((g) => Math.abs(g[0].x - p.x) < 130 && Math.abs(g[g.length - 1].y - p.y) < 48); if (g) g.push(p); else groups.push([p]); }
    for (const g of groups) { for (let i = 0; i + 1 < g.length; i += 2) if (g[i].lon < g[i + 1].lon) [g[i], g[i + 1]] = [g[i + 1], g[i]]; const mid = g.reduce((n, p) => n + p.y, 0) / g.length; g.forEach((p, i) => { const right = i % 2 === 0 || g.length < 2, row = Math.floor(i / 2), rows = Math.ceil(g.length / 2), dy = (row - (rows - 1) / 2) * 50 + mid - p.y; p.b.style.transform = `translate(${p.x}px,${p.y}px)`; p.b.style.setProperty('--dy', `${dy}px`); p.b.style.setProperty('--dx', `${right ? Math.max(...g.map((o) => o.x)) - p.x : p.x - Math.min(...g.map((o) => o.x))}px`); p.b.classList.toggle('left', !right); }); }
  };
  const airStep = (dt) => {
    if (fly && !fly.wait) {
      fly.t = still ? 1 : Math.min(1, fly.t + dt / fly.dur); const t = fly.t, P = fly.to, a = fly.a;
      if (!P) { const q = ease(t); E.h = Math.exp(lerp(Math.log(a.h), Math.log(home()), q)); E.pitch = lerp(a.pitch, -90, ease(clamp(t * 2.5, 0, 1))); E.yaw = turnTo(a.yaw, 0, ease(clamp(t * 1.6, 0, 1))); E.fov = lerp(a.fov, 45, clamp(t * 3, 0, 1)); const k = ease(clamp(t * 1.4 - 0.4, 0, 1)); E.lat = lerp(a.lat, HOME.lat, k); E.lon = lerp(a.lon, HOME.lon, k); }
      else {
        const far = Math.hypot(P.at[0] - a.lon, P.at[1] - a.lat) * 1e5, top = Math.max(a.h, Math.min(home(), far * 2.2)), k = top > a.h * 1.01 ? 0.3 : 0, u = k && t < k ? 0 : ease((t - k) / (1 - k)); E.h = t < k ? Math.exp(lerp(Math.log(a.h), Math.log(top), ease(t / k))) : Math.exp(lerp(Math.log(top), Math.log(60), u));
        const g = ease(clamp((t - k * 0.7) / (k ? 0.32 : 0.42), 0, 1)); if (cur !== P && (g > 0.5 || E.h > 4.3e6)) cur = P; const low = 1 - ease(clamp((Math.log(E.h) - Math.log(60)) / (Math.log(1100) - Math.log(60)), 0, 1)), hd = head(A0) / rad, turn = 1 - ease(clamp((Math.log(E.h) - 7) / 4, 0, 1));
        E.yaw = k && t < k ? turnTo(a.yaw, 0, t / k) : turnTo(0, hd, turn); E.pitch = k && t < k ? lerp(a.pitch, -90, t / k) : lerp(-90, -24, low); E.fov = lerp(45, 68, low);
        const bk = (E.h / Math.tan(-E.pitch * rad)) * 0.55, y = E.yaw * rad, la = P.at[1] - (Math.cos(y) * bk) / 110900, lo = P.at[0] - (Math.sin(y) * bk) / (111320 * Math.cos(P.at[1] * rad)); E.lat = lerp(a.lat, la, g); E.lon = lerp(a.lon, lo, g);
      }
      if (t >= 1) { if (!P) { fly = null; show(); } else if (have(seg(A0)) && have(seg(A0) + 1)) { fly = null; mode = 'walk'; s = A0; side = 0; yaw = head(s); pitch = -0.2; land = 1; shown = 1; show(); if (!still) setTimeout(() => mode === 'walk' && !keys.size && go(1), 1400); } }
    }
    drawAir(); placePins();
  };

  // ---- Hands on
  const keys = new Set(), map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  cv.addEventListener('keydown', (e) => { const k = map[e.code]; if (k && mode === 'walk' && !e.ctrlKey && !e.metaKey && !e.altKey) { keys.add(k); go(0); e.preventDefault(); } }); cv.addEventListener('keyup', (e) => keys.delete(map[e.code])); cv.addEventListener('blur', () => keys.clear());
  for (const [name, k] of [['fwd', 'f'], ['back', 'b']]) { const b = find(name); if (!b) continue; b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); go(0); keys.add(k); }; b.onpointerup = b.onpointercancel = () => keys.delete(k); b.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'Space') { go(0); keys.add(k); e.preventDefault(); } }; b.onkeyup = b.onblur = () => keys.delete(k); b.oncontextmenu = (e) => e.preventDefault(); }
  if (find('auto')) find('auto').onclick = () => { if (!auto && s > Z - 3) { s = A0; yaw = head(s); pitch = 0; } go(auto ? 0 : 1); }; if (find('up')) find('up').onclick = up;
  const pt = new Map(); let pinch = 0; cv.onpointerdown = (e) => { pt.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); }; cv.onpointerup = cv.onpointercancel = (e) => { pt.delete(e.pointerId); pinch = 0; };
  const zoomAir = (k) => { if (!fly) { roam = true; E.h = clamp(E.h * k, 1.6e6, FAR); } };
  cv.onpointermove = (e) => {
    const p = pt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], H = cv.clientHeight;
    if (pt.size === 1) { if (mode === 'walk') { const k = (fov * rad) / H; yaw -= dx * k; if (e.pointerType !== 'touch' || opts.full) pitch = clamp(pitch + dy * k, -1.2, 1.3); } else if (!fly) { roam = true; const m = (E.h * 2 * Math.tan((E.fov * rad) / 2)) / H / 111000; E.lon -= (dx * m) / Math.cos(E.lat * rad); if (e.pointerType !== 'touch' || opts.full) E.lat = clamp(E.lat + dy * m, -60, 70); } }
    pt.set(e.pointerId, [e.clientX, e.clientY]); if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) mode === 'walk' ? (fov = clamp((fov * pinch) / d, 30, 85)) : zoomAir(pinch / d); pinch = d; }
  };
  if (opts.full) cv.addEventListener('wheel', (e) => { e.preventDefault(); if (mode === 'walk') fov = clamp(fov * Math.exp(e.deltaY * 0.0008), 30, 85); else zoomAir(Math.exp(e.deltaY * 0.0015)); }, { passive: false });

  // ---- Every frame, only while the box is on screen
  let sharp = 1, slow = 16, tick = 0, last = 0, on = false, raf = 0; const size = () => { const d = Math.min(devicePixelRatio || 1, small ? 1.4 : 1.75) * sharp, w = Math.max(1, Math.round(cv.clientWidth * d)), h = Math.max(1, Math.round(cv.clientHeight * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); };
  new ResizeObserver(size).observe(cv); const bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
  const frame = (now) => {
    raf = on ? requestAnimationFrame(frame) : 0; const ms = now - last, dt = Math.min(0.05, ms / 1000); last = now;
    if (ms < 200 && shown) { slow += (ms - slow) * 0.06; if (++tick > 45) { const k = slow > 26 ? Math.max(0.45, sharp * 0.85) : slow < 17.5 && sharp < 1 ? Math.min(1, sharp * 1.08) : sharp; if (k !== sharp) { sharp = k; size(); } tick = 0; } }
    if (street && !(fly && fly.t < 0.35)) stream(Math.round(seg(s))); if (mode !== 'walk') { if (!fly && !roam) { E.h = home(); E.lat = HOME.lat; E.lon = HOME.lon + (still ? 0 : Math.sin(now / 9000) * 1.2); } airStep(dt); return; }
    if (land > 0) { land = Math.max(0, land - dt / 0.9); pitch = lerp(0, -0.2, ease(land)); if (!pins[0].hidden) placePins(); }
    // walking goes where you look, kept near the photos
    const h = head(s), df = keys.has('f') - keys.has('b'), dr = keys.has('r') - keys.has('l'), rel = yaw - h, sp = auto ? 1.9 : 3.2; let gs = (Math.cos(rel) * df - Math.sin(rel) * dr) * sp, gx = (Math.sin(rel) * df + Math.cos(rel) * dr) * 1.6; if (auto) { gs = 1.9; gx = -side * 0.5; } const q = 1 - Math.exp(-dt * 7); vs += (gs - vs) * q; vx += (gx - vx) * q;
    // when standing still, ease onto the nearest photo
    if (!auto && !df && !dr && Math.abs(vs) < 0.5) { const k = seg(s), g = (s - L[k] < L[k + 1] - s ? L[k] : L[k + 1]) - s; vs += (clamp(g * 1.6, -0.7, 0.7) - vs) * q; vx = -side * 0.4; }
    const ns = clamp(s + vs * dt, A, Z - 0.01), ni = seg(ns); if (have(ni) && have(ni + 1)) { if (auto) { const d = head(ns) - h; yaw += Math.atan2(Math.sin(d), Math.cos(d)); } s = ns; side = clamp(side + vx * dt, -SIDE, SIDE); } else vs = 0;
    if (Math.abs(vs) > 0.2) dir = Math.sign(vs); if (auto && s > Z - 0.1) go(0); const i = seg(s), j = i + 1; if (!have(i) || !have(j)) return; shown = 1;
    const f = clamp((s - L[i]) / (L[j] - L[i]), 0, 1), hh = head(s), C = [lerp(T[i][0], T[j][0], f) + Math.cos(hh) * side, lerp(T[i][1], T[j][1], f) - Math.sin(hh) * side, lerp(T[i][2], T[j][2], f)];
    if (land > 0) { drawAir(); gl.enable(gl.BLEND); } else gl.disable(gl.BLEND); gl.useProgram(pr); gl.uniform1f(U.al, 1 - ease(land)); gl.uniform2f(U.res, cv.width, cv.height); gl.uniform1f(U.tz, Math.tan((fov * Math.PI) / 360)); gl.uniform1f(U.f, f); gl.uniformMatrix3fv(U.V, false, view(yaw, pitch));
    [i, j].forEach((k, u) => { const p = sc.photos[k]; gl.uniformMatrix3fv(U[`R${u}`], true, p.R); gl.uniform3f(U[`C${u}`], C[0] - p.t[0], C[1] - p.t[1], C[2] - p.t[2]); bind(u, pic(k)); bind(u + 2, S.d.get(k)); }); gl.drawArrays(gl.TRIANGLES, 0, 3); box.style.setProperty('--far', (s - A) / (Z - A));
  };
  const wake = () => { if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) { size(); wake(); } }, { rootMargin: '60px' }).observe(box);
  size(); show(); if (opts.start) { const i = places.findIndex((p) => p.id === opts.start); if (i >= 0) space.then(() => visit(i)); }
  return { visit: (id) => { const i = places.findIndex((p) => p.id === id); if (i >= 0) visit(i); }, up, get state() { return { mode, s, fly: fly?.t, wait: fly?.wait, sharp, shown }; }, skip() { if (fly) fly.t = 0.999; } };
}
