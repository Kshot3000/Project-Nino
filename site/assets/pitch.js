'use strict';
{
  const { h, money, month, load, openAsk } = window.nino, V = window.homeValue, D = document.body.dataset, root = D.root, $ = (s, el = document) => el.querySelector(s);
  const today = new Date(), now = today.getFullYear() * 12 + today.getMonth() + 1, miles = (m) => (m < 160 ? `${Math.round((m * 3.281) / 50) * 50 || 50} ft` : `${(m / 1609.34).toFixed(1)} mi`);
  // Everything about one presentation travels in the part of the link after #, which browsers don't send to the server
  const pack = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unpack = (s) => { try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return o && typeof o.a === 'string' ? o : null; } catch { return null; } };
  const table = (heads, rows) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((t, i) => h('th', i === heads.length - 1 ? { class: 'num' } : {}, t)))), h('tbody', {}, ...rows.map((c) => h('tr', {}, ...c.map((t, i) => h('td', i === c.length - 1 ? { class: 'num' } : {}, t)))))));
  const facts = (r) => [r[2] && `built ${r[2]}`, r[3] && `${r[3].toLocaleString('en-US')} sq ft`, r[4] && `${r[4]} bed`, r[5] && `${r[5]} bath`].filter(Boolean).join(', ');

  // ---- For the realtor: choose a home, check the comparable sales, copy the link
  const maker = $('#maker');
  if (maker) {
    let home, list = [], place = '';
    const el = (id) => $(`#m-${id}`), num = (id) => { const n = +el(id).value.replace(/[^\d.]/g, ''); return n > 0 ? n : 0; };
    const chosen = () => list.filter((_, i) => el(`c${i}`)?.checked);
    const link = () => { const o = { a: home[0], h: place, c: chosen().map((c) => c.o[0]) }; for (const [k, id] of [['t', 'to'], ['m', 'note']]) if (el(id).value.trim()) o[k] = el(id).value.trim(); if (num('low') && num('high')) { o.lo = Math.min(num('low'), num('high')); o.hi = Math.max(num('low'), num('high')); } return new URL(`${root}pitch.html#${pack(o)}`, location.href).href; };
    const update = () => {
      if (!home) return; const r = V.range(home, chosen(), now), own = num('low') && num('high');
      el('range').textContent = own ? `${money(Math.min(num('low'), num('high')))} to ${money(Math.max(num('low'), num('high')))}` : r ? `${money(r.low)} to ${money(r.high)}` : 'No price range yet';
      el('why').textContent = own ? 'Your own range. The page will call it your suggestion.' : r ? `From the ${chosen().length} sales you ticked, brought to today at ${V.GROWTH * 100}% a year and adjusted for size.` : 'Tick at least four sales, or enter your own range below.';
      el('open').href = link();
    };
    addEventListener('nino:pick', async (e) => {
      const d = await load(); home = e.detail; place = d.hoods[home[1]][0]; list = V.similar(home, d.homes, now);
      el('home').textContent = home[0]; el('facts').textContent = `${d.hoods[home[1]][1]}${facts(home) ? `. County record: ${facts(home)}.` : '. The county has no size for this home, so check the sales below carefully.'}`; el('low').value = el('high').value = '';
      el('comps').replaceChildren(...(list.length ? list.map(({ o, sale, far }, i) => h('label', { class: 'comp', for: `m-c${i}` }, h('input', { type: 'checkbox', id: `m-c${i}`, ...(i < 8 ? { checked: '' } : {}) }), h('span', {}, h('b', {}, o[0]), h('small', {}, `${[facts(o), o[6]].filter(Boolean).join(', ')}, ${miles(far)} away`)), h('span', { class: 'sum' }, h('b', {}, money(sale[1])), h('small', {}, month(sale[0]))))) : [h('p', {}, 'No similar sales nearby in the last three years. Enter your own range below.')]));
      maker.hidden = false; update(); maker.scrollIntoView({ block: 'start' });
    });
    maker.addEventListener('input', update); maker.addEventListener('submit', (e) => e.preventDefault());
    el('copy').addEventListener('click', async () => { const box = el('link'); box.value = link(); box.hidden = false; try { await navigator.clipboard.writeText(box.value); el('said').textContent = 'Link copied. Paste it into a text or email.'; } catch { box.select(); el('said').textContent = 'Copy the link from the box.'; } });
  }

  // ---- For the seller
  const show = $('#pitch');
  if (show) {
    const film = $('#film');
    const draw = async () => {
      const p = unpack(location.hash.slice(1)); let d; try { d = await load(); } catch { $('#p-title').textContent = 'This page didn’t load'; $('#p-sub').textContent = 'Check your connection and open the link again.'; return; }
      const home = p && d.homes.find((r) => r[0] === p.a && d.hoods[r[1]][0] === p.h);
      if (!home) { $('#p-title').textContent = 'This link isn’t complete'; $('#p-sub').textContent = `Ask ${D.first} to send it again.`; return; }
      const [hid, hood, town] = d.hoods[home[1]], all = V.similar(home, d.homes, now, 400), list = Array.isArray(p.c) ? p.c.map((a) => all.find((c) => c.o[0] === a)).filter(Boolean) : all.slice(0, 8), own = p.lo > 0 && p.hi >= p.lo, r = own ? { low: p.lo, high: p.hi, mid: Math.round((p.lo + p.hi) / 10000) * 5000 } : V.range(home, list, now);
      document.title = `${home[0]}, a plan to sell`; $('#p-title').textContent = home[0]; $('#p-sub').textContent = p.t ? `Prepared for ${p.t}` : `${hood === town || hood.includes(town) ? hood : `${hood}, ${town}`}`;
      $('#p-poster').src = `${root}img/places/${hid}-air.webp`; $('#p-poster').alt = `${hood} from above, in 3D`; if ($('#p-still')) $('#p-still').src = $('#p-poster').src; when(); $('#p-3d').href = `living-neighborhood.html?find=${encodeURIComponent(home[0])}#${hid}`;
      $('#p-note').hidden = !p.m; $('#p-note').textContent = p.m ? `“${p.m}”` : '';
      $('#p-price').hidden = !r; if (r) {
        $('#p-range').textContent = `${money(r.low)} to ${money(r.high)}`;
        $('#p-why').textContent = own ? `This is the price range ${D.first} suggests after looking at your home and the sales below. It is an opinion for planning, not an appraisal.` : `This is an estimate from ${list.length} recorded sales of similar homes, brought to today’s prices at ${V.GROWTH * 100}% a year and adjusted for size. It is not an appraisal. Tested on recent sales here, the middle of the range is typically about 12% off, because county records can’t see condition or updates. That’s what a visit is for.`;
        $('#k-price').value = r.mid.toLocaleString('en-US'); keep();
      }
      $('#p-facts').replaceChildren(...[[home[2], 'built'], [home[3] && home[3].toLocaleString('en-US'), 'square feet'], [home[4], 'bedrooms'], [home[5], 'bathrooms']].filter(([v]) => v).map(([v, t]) => h('div', {}, h('dt', {}, t), h('dd', {}, String(v)))));
      $('#p-near').hidden = !list.length; $('#p-comps').replaceChildren(table(['', 'Address', 'Size', 'Sold', 'Price'], list.map(({ o, sale }, i) => [h('i', { class: 'dot' }, String(i + 1)), o[0], o[3] ? o[3].toLocaleString('en-US') : '', month(sale[0]), money(sale[1])])));
      years(d.homes.filter((o) => o[1] === home[1]), hood); $('[data-ask]', $('#p-end')).dataset.ask = `Selling ${home[0]}, ${hood}`;
      if (list.length) void map(home, list, hid);
      if (D.film) play(home, list, hid);
    };

    /** An example schedule in real dates, from next Monday. */
    const when = () => {
      const start = new Date(today); start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7)); const day = (n) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + n), say = (x) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), END = 84;
      $('#p-when').replaceChildren(...[['Walk through and settle the price', 0, 7], ['Touch-ups, photos and your street in 3D', 7, 21], ['On the market: showings and offers', 21, 42], ['Attorney review and inspection', 42, 52], ['Loan, title and closing', 52, 84]].map(([t, a, b]) => h('li', { style: `--a:${a / END};--b:${b / END}` }, h('b', {}, t), h('span', {}, `${say(day(a))} to ${say(day(b))}`), h('i', { 'aria-hidden': 'true' }))));
    };

    /** The middle sale price for each year with enough sales to mean something. */
    const years = (homes, hood) => {
      const by = {}; for (const o of homes) for (const [t, price] of o[9]) if (price > 1e5) (by[t.slice(0, 4)] ??= []).push(price);
      const rows = Object.entries(by).filter(([y, v]) => +y >= today.getFullYear() - 8 && v.length >= 5).map(([y, v]) => { v.sort((a, b) => a - b); return [y, v[v.length >> 1], v.length]; }), top = Math.max(...rows.map((x) => x[1])); $('#p-years').hidden = rows.length < 3; if (rows.length < 3) return;
      const [a, b] = [rows[0], rows.at(-1)], up = Math.round((b[1] / a[1] - 1) * 100); $('#p-trend').textContent = `The middle sale price in ${hood} went from ${money(a[1])} in ${a[0]} to ${money(b[1])} in ${b[0]}${up > 0 ? `, up ${up}%` : ''}. Different homes sell each year, so this shows the direction, not the exact change in one home’s value.`;
      $('#p-bars').replaceChildren(...rows.map(([y, price, n]) => h('div', { class: 'col' }, h('b', {}, `$${Math.round(price / 1000)}K`), h('span', { style: `--h:${price / top}` }), h('strong', {}, y), h('small', {}, `${n} sales`))));
    };

    /** A map of the sales on real streets, drawn from the same data as the 3D view. */
    const map = async (home, list, hid) => {
      let d; try { d = await (await fetch(`${root}explore/data/${hid}.json`)).json(); } catch { return; }
      const NS = 'http://www.w3.org/2000/svg', s = (tag, at, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
      const pts = [home, ...list.map((c) => c.o)].map((o) => [o[7] - d.x, o[8] - d.z]), xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]), ratio = innerWidth < 820 ? 1 : 1.5, tall = Math.max(260, Math.max(...zs) - Math.min(...zs) + 110, (Math.max(...xs) - Math.min(...xs) + 110) / ratio), wide = tall * ratio, bx = d.buildings.map((b) => b.x), bz = d.buildings.map((b) => b.z), start = (v, all, size) => { const lo = Math.min(...all) - 20, hi = Math.max(...all) + 20, want = (Math.min(...v) + Math.max(...v) - size) / 2; return hi - lo < size ? (lo + hi - size) / 2 : Math.max(lo, Math.min(hi - size, want)); }, x0 = start(xs, bx, wide), z0 = start(zs, bz, tall), u = tall / 620;
      const svg = s('svg', { viewBox: `${x0} ${z0} ${wide} ${tall}`, role: 'img', 'aria-label': `Map of ${home[0]} and ${list.length} similar homes that sold nearby` }), near = (x, z, m = 80) => x > x0 - m && x < x0 + wide + m && z > z0 - m && z < z0 + tall + m;
      const path = (list) => list.map((poly) => poly.map((ring) => { let t = ''; for (let i = 0; i < ring.length; i += 2) t += `${i ? 'L' : 'M'}${ring[i] / 100} ${ring[i + 1] / 100}`; return t + 'Z'; }).join('')).join('');
      svg.append(s('rect', { x: x0, y: z0, width: wide, height: tall, fill: '#dbe8d6' }), s('path', { d: path(d.water), fill: '#a9cfe2', 'fill-rule': 'evenodd' }), s('path', { d: path(d.road), fill: '#fff', 'fill-rule': 'evenodd' }));
      const hot = new Map([[home[0], 'var(--sale)'], ...list.map((c) => [c.o[0], 'var(--sign)'])]); let plain = '';
      for (const b of d.buildings) { if (!near(b.x, b.z)) continue; const c = Math.cos(b.r), q = Math.sin(b.r), at = (x, w) => `${(b.x + x * c + w * q).toFixed(1)} ${(b.z - x * q + w * c).toFixed(1)}`; let t = ''; for (const [a0, w0, a1, w1] of b.w ?? []) t += `M${at(a0, w0)}L${at(a1, w0)}L${at(a1, w1)}L${at(a0, w1)}Z`; if (b.p) { for (let i = 0; i < b.p.length; i += 2) t += (i ? 'L' : 'M') + at(b.p[i] / 100, b.p[i + 1] / 100); t += 'Z'; } if (b.n && hot.has(b.n)) svg.append(s('path', { d: t, fill: hot.get(b.n), class: 'hot' })); else plain += t; }
      svg.insertBefore(s('path', { d: plain, fill: '#b4beb2' }), svg.children[3] ?? null);
      let made = 0; const named = new Set(); for (const [name, , line] of [...d.lines].sort((a, b) => b[2].length - a[2].length)) {
        if (!name || named.has(name)) continue; const q = []; for (let i = 0; i < line.length; i += 2) { const [x, z] = [line[i] / 10, line[i + 1] / 10]; if (near(x, z, -30 * u)) q.push([x, z]); else if (q.length > 1) break; else q.length = 0; }
        let long = 0; for (let i = 1; i < q.length; i++) long += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (long < name.length * 9 * u) continue; if (q[0][0] > q.at(-1)[0]) q.reverse();
        const t = s('text', { 'font-size': 14 * u, class: 'street' }), on = s('textPath', { href: `#st${++made}`, startOffset: '50%' }, name); t.append(on); svg.append(s('path', { id: `st${made}`, d: 'M' + q.map((v) => v.join(' ')).join('L'), fill: 'none' }), t); named.add(name);
      }
      list.forEach((c, i) => { const [x, z] = pts[i + 1]; svg.append(s('circle', { cx: x, cy: z, r: 14 * u, fill: 'var(--sign)', stroke: '#fff', 'stroke-width': 2.5 * u }), s('text', { x, y: z + 5.8 * u, 'font-size': 15 * u, class: 'n' }, String(i + 1))); });
      const [x, z] = pts[0], w = 116 * u; svg.append(s('path', { d: `M${x - w / 2} ${z - 46 * u}h${w}v${32 * u}h${-w / 2 + 9 * u}l${-9 * u} ${11 * u}l${-9 * u} ${-11 * u}h${-w / 2 + 9 * u}z`, fill: 'var(--sale)', stroke: '#fff', 'stroke-width': 2.5 * u, 'stroke-linejoin': 'round' }), s('text', { x, y: z - 24 * u, 'font-size': 16 * u, class: 'n' }, 'Your home')); $('#p-map').replaceChildren(svg);
    };

    // The 3D film plays over the picture once it is ready, with the titles on top
    let timers = [], ready = false;
    const play = (home, list, hid) => {
      const src = `${root}explore/?${/[?&]q=low/.test(location.search) ? 'q=low&' : ''}film=${encodeURIComponent(home[0])}&find=${encodeURIComponent(home[0])}&sold=${encodeURIComponent(list.map((c) => c.o[0]).join('|'))}#${hid}`, again = $('#p-again');
      const start = () => { if (film.getAttribute('src')) return; film.src = src; again.textContent = 'Getting the flyover ready'; again.disabled = true; };
      again.addEventListener('click', () => { if (film.getAttribute('src')) film.contentWindow.postMessage({ type: 'nino:film-play' }, location.origin); else start(); });
      // It starts by itself on a computer, once the seller scrolls to it. On a phone or a slow connection they choose, because it is a large download
      if (!matchMedia('(pointer: coarse)').matches && !navigator.connection?.saveData && (navigator.hardwareConcurrency ?? 4) >= 4) new IntersectionObserver((e, me) => { if (e[0].isIntersecting) { me.disconnect(); start(); } }, { rootMargin: '30% 0px' }).observe($('#p-stage'));
    };
    const caption = (t) => { $('#p-cap').textContent = t; $('#p-cap').classList.toggle('on', !!t); };
    addEventListener('message', (e) => {
      if (e.origin !== location.origin || !film || e.source !== film.contentWindow) return; const m = e.data ?? {};
      if (m.type === 'nino:still' && /^data:image\/(jpeg|webp|png);base64,/.test(m.image)) for (const id of ['#p-poster', '#p-still']) { $(id).src = m.image; $(id).alt = `3D view of ${$('#p-title').textContent}`; }
      if (m.type !== 'nino:film') return; timers.forEach(clearTimeout); timers = [];
      if (m.state === 'playing') { ready = true; show.classList.add('playing'); caption(''); for (const [at, t] of [[600, 'Buyers fly over your neighborhood'], [8000, 'They see your home from every side'], [18400, 'They stand at your front door'], [22400, 'And here is what similar homes nearby sold for']]) timers.push(setTimeout(() => caption(t), at)); }
      else { caption(''); show.classList.remove('playing'); if (m.state === 'missing') { $('#p-stage').hidden = true; return; } $('#p-again').disabled = false; $('#p-again').textContent = ready ? 'Play again' : 'Play the flyover'; }
    });

    const keep = () => { const v = (id) => +$(id).value.replace(/[^\d.]/g, '') || 0, price = v('#k-price'); $('#k-out').textContent = money(price - v('#k-loan') - (price * Math.min(v('#k-cost'), 100)) / 100 - v('#k-fix')); };
    $('#keep').addEventListener('input', keep); $('#keep').addEventListener('submit', (e) => e.preventDefault()); $('#p-print').addEventListener('click', () => print()); addEventListener('hashchange', () => location.reload()); void draw();
  }
}
