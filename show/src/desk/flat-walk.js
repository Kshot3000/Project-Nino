// Turns ordinary photos into a walk-through: tap a doorway and you move into it while the next room opens.
// Kept free of imports, because desk/share.js also puts this file, as text, inside the page a realtor sends out.
/** rooms: [{ id, name, src, bare, w, h, doors: [{ x, y, to, say }] }], x and y from 0 to 1 across the photo. bare is the real photo of a room that src shows with furniture added. */
export function createFlatWalk(box, rooms, { start = 0, onroom, ontap } = {}) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), by = new Map(rooms.map((r) => [r.id, r]));
  const view = document.createElement('div'); view.className = 'fw-view'; box.prepend(view);
  let at = null, layer = null, busy = false, auto = 0, shift = 0.5, dead = false;
  // the photo fills the box; what doesn't fit is reached by dragging sideways
  const lay = () => { if (!layer) return; const W = view.clientWidth, H = view.clientHeight, r = at.w / at.h, w = Math.max(W, H * r), h = w / r; layer.style.width = `${w}px`; layer.style.height = `${h}px`; layer.style.left = `${(W - w) * shift}px`; layer.style.top = `${(H - h) / 2}px`; layer.over = w - W; };
  const make = (room) => {
    const el = document.createElement('div'); el.className = 'fw-room'; const im = document.createElement('img'); im.src = room.src; im.alt = room.name || 'A room'; im.draggable = false; el.append(im);
    for (const d of room.doors) { const to = by.get(d.to); if (!to) continue; const b = document.createElement('button'); b.type = 'button'; b.className = 'fw-door'; b.style.left = `${d.x * 100}%`; b.style.top = `${d.y * 100}%`; const i = document.createElement('i'), s = document.createElement('span'); s.textContent = d.say || to.name || 'Go here'; b.append(i, s); b.onclick = (e) => { e.stopPropagation(); if (drag.moved) return; stop(); go(d.to, d); }; el.append(b); }
    return el;
  };
  // furniture that isn't there is always named, and one tap shows the room as it is
  const label = (room, im) => { view.querySelector('.fw-staged')?.remove(); if (!room.bare) return; const p = document.createElement('p'), t = document.createElement('span'), b = document.createElement('button'); let real = false; p.className = 'fw-staged'; b.type = 'button'; const say = () => { t.textContent = real ? 'The real, empty room' : 'Virtually staged'; b.textContent = real ? 'Show furniture' : 'See it empty'; }; b.onclick = (e) => { e.stopPropagation(); stop(); real = !real; im.src = real ? room.bare : room.src; say(); }; say(); p.append(t, b); p.onpointerdown = (e) => e.stopPropagation(); p.onclick = (e) => e.stopPropagation(); view.append(p); };
  const go = async (id, door) => {
    const room = by.get(id); if (!room || busy || dead || room === at) return; busy = true; const old = layer, next = make(room);
    try { await next.firstChild.decode(); } catch { /* shown as soon as it arrives */ } if (dead) return;
    at = room; layer = next; shift = 0.5; view.append(next); lay(); label(room, next.firstChild); onroom?.(room, rooms.indexOf(room));
    if (old) {
      const ease = 'cubic-bezier(.45,0,.2,1)', ms = calm.matches ? 1 : 1150; if (door) old.style.transformOrigin = `${door.x * 100}% ${door.y * 100}%`;
      old.classList.add('fw-leaving'); old.animate([{ transform: 'none' }, { transform: `scale(${door ? 3 : 1.12})` }], { duration: ms, easing: ease, fill: 'forwards' });
      const a = next.animate([{ opacity: 0, transform: 'scale(1.16)' }, { opacity: 0, transform: 'scale(1.12)', offset: 0.35 }, { opacity: 1, offset: 0.8 }, { opacity: 1, transform: 'none' }], { duration: ms, easing: ease }); await a.finished.catch(() => {}); old.remove();
    }
    busy = false; room.doors.forEach((d) => { const n = by.get(d.to); if (n) new Image().src = n.src; });
  };
  const drag = { x: 0, from: 0, on: false, moved: false };
  view.onpointerdown = (e) => { drag.on = true; drag.moved = false; drag.x = e.clientX; drag.from = shift; };
  view.onpointermove = (e) => { if (!drag.on) return; const d = e.clientX - drag.x; if (Math.abs(d) > 6 && !drag.moved) { drag.moved = true; stop(); try { view.setPointerCapture(e.pointerId); } catch {} } if (drag.moved && layer?.over > 0) { shift = Math.max(0, Math.min(1, drag.from - d / layer.over)); lay(); } };
  view.onpointerup = view.onpointercancel = () => { drag.on = false; };
  view.onclick = (e) => { if (drag.moved || !ontap || !layer) return; const r = layer.getBoundingClientRect(); ontap({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); };
  /** Walks the whole home by itself, room after room, along the doorways. */
  const play = async (order, each = 3200, ondone) => { stop(); const me = (auto = Math.random()); for (const id of order) { if (auto !== me) return; if (at?.id !== id) await go(id, at?.doors.find((d) => d.to === id)); await new Promise((ok) => setTimeout(ok, each)); } if (auto === me) { auto = 0; ondone?.(); } };
  const stop = () => { if (auto) { auto = 0; box.dispatchEvent(new CustomEvent('fw-stop')); } };
  const ro = new ResizeObserver(lay); ro.observe(view); if (rooms[start]) go(rooms[start].id);
  return { go: (id) => { stop(); return go(id, at?.doors.find((d) => d.to === id)); }, play, stop, get at() { return at; }, destroy() { dead = true; auto = 0; ro.disconnect(); view.remove(); } };
}
