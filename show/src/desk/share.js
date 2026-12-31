// One file that holds a whole home: photos, doorways and the agent's name. It opens in any browser, from a text, an email or a website, and calls no server.
import walk from './flat-walk.js?raw';
import css from './flat-walk.css?raw';
import { facts, num, usd } from './logic.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** rooms carry their photos as data: addresses. color must already be readable under white words. */
export function homePage(h, rooms, agent, color) {
  const title = h.address || 'A home to walk through', price = num(h.price) ? usd(num(h.price)) : '', tel = String(agent.phone ?? '').replace(/[^\d+]/g, ''), f = String(h.features ?? '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean), act = /^#[0-9a-f]{6}$/i.test(color) ? color : '#1f4b3a';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc([facts(h), price].filter(Boolean).join('. '))}"><style>
*{box-sizing:border-box;margin:0}body{background:#eef2ee;color:#13211b;font:400 1.0625rem/1.55 system-ui,sans-serif}h1{font-size:clamp(2.2rem,6vw,4.4rem);line-height:1.02;letter-spacing:-.03em;text-wrap:balance;overflow-wrap:anywhere}
.walk{position:relative;height:calc(100svh - 150px);min-height:380px;background:#1b201d;overflow:hidden;color:#fff}.walk::after{content:'';position:absolute;inset:auto 0 0;height:170px;background:linear-gradient(transparent,rgb(8 14 11/.66));pointer-events:none}.name{position:absolute;z-index:2;left:24px;right:24px;bottom:22px;font-size:clamp(1.7rem,4vw,3rem);font-weight:700;line-height:1;letter-spacing:-.02em;pointer-events:none}
button.play{position:absolute;z-index:3;left:24px;top:20px;min-height:48px;padding:0 20px;border:0;border-radius:99px;background:#fff;color:#13211b;font:inherit;font-weight:650;cursor:pointer}main{padding:36px 24px 60px;max-width:1100px;margin:auto;display:grid;gap:18px}.big{font-size:1.35rem;font-weight:650}ul{padding-left:1.2em}.ask{background:${act};color:#fff;border-radius:22px;padding:28px;display:grid;gap:14px;justify-items:start}.ask b{font-size:1.6rem;line-height:1.1}.ask a{background:#fff;color:#13211b;min-height:48px;display:inline-flex;align-items:center;padding:0 22px;border-radius:99px;font-weight:650;text-decoration:none}.small{color:#4d5b54;font-size:.95rem}
${css}</style></head><body><div class="walk" id="walk">${rooms.length > 1 ? '<button type="button" class="play" id="play">Show me around</button>' : ''}<p class="name" id="name" aria-live="polite"></p></div>
<main><h1>${esc(title)}</h1><p class="big">${esc([h.town, price, facts(h)].filter(Boolean).join('. '))}</p>${h.words?.listing ? `<p>${esc(h.words.listing)}</p>` : ''}${f.length ? `<ul>${f.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${h.open ? `<p class="big">Open house ${esc(h.open)}</p>` : ''}${agent.name || agent.firm ? `<div class="ask"><b>Come see it with ${esc(agent.name || agent.firm)}</b>${agent.firm && agent.name ? `<span>${esc(agent.firm)}</span>` : ''}${tel ? `<a href="tel:${esc(tel)}">Call or text ${esc(agent.phone)}</a>` : ''}</div>` : ''}${h.sample ? '<p class="small">An example home. It is not for sale.</p>' : ''}</main>
<script type="module">${walk.replace(/^export /gm, '')}
const rooms=${json(rooms)},order=${json(rooms.map((r) => r.id))},$=(i)=>document.getElementById(i),box=$('walk'),play=$('play');
if(rooms.length){const w=createFlatWalk(box,rooms,{onroom:(r)=>$('name').textContent=r.name||''});let on=false;const off=()=>{on=false;if(play)play.textContent='Show me around'};box.addEventListener('fw-stop',off);if(play)play.onclick=()=>{if(on)return w.stop();on=true;play.textContent='Stop';w.play(order,3200,off)}}else box.remove();
</script></body></html>`;
}
