'use strict';
{
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], D = document.body.dataset, root = D.root;
  /** Text always goes in as text, never as markup. */
  const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...kids.filter((x) => x != null)); return e; };
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), params = new URLSearchParams(location.search);
  const month = (s) => new Date(+s.slice(0, 4), +s.slice(5) - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  // ---- Contact
  const box = $('#ask'), openAsk = (about = '', seen = []) => { if ('brand' in document.documentElement.dataset) return; const sh = $('[data-share]', box); sh.hidden = !seen.length; $('input', sh).checked = false; $('ul', sh).replaceChildren(...seen.map((t) => h('li', {}, t))); const p = $('[data-about]', box); p.hidden = !about; p.textContent = about ? `About: ${about}` : ''; p.dataset.about = about; $('[data-done]', box).textContent = hint; const s = $('select', box); s.value = /worth/.test(about) ? 'What my home is worth' : /^Sell/.test(about) ? 'Selling' : /home on|saved homes|^Home:/.test(about) ? 'A specific home' : about && !/^Buy/.test(about) ? 'Something else' : 'Buying'; if (!box.open) box.showModal(); };
  const hint = $('[data-done]', box).textContent;
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) openAsk(b.dataset.ask); if (e.target.closest('[data-close]') || e.target === box) box.close(); });
  $$('[data-contact]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), about = $('[data-about]', f).dataset.about, how = e.submitter?.value ?? 'email', done = $('[data-done]', f), sh = $('[data-share]', f), seen = !sh.hidden && $('input', sh).checked ? $$('li', sh).map((x) => x.textContent) : [];
    const text = `Hi ${D.first},\n\n${v.msg || `I have a question about ${v.why.toLowerCase()}.`}\n${about ? `\nAbout: ${about}` : ''}\nTopic: ${v.why}\n${seen.length ? `\nWhat I looked at:\n${seen.map((t) => `- ${t}`).join('\n')}\n` : ''}\n${v.name}\n${v.reach}`;
    if (D.leads) { try { const r = await fetch(D.leads, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, about, ...(seen.length ? { seen } : {}), page: location.href }) }); if (r.ok) { done.textContent = `Sent. ${D.first} will get back to you.`; f.reset(); return; } } catch { /* fall through to the visitor's own app */ } }
    location.href = how === 'text' ? `sms:+1${D.tel}?&body=${encodeURIComponent(text)}` : `mailto:${D.email}?subject=${encodeURIComponent(about || v.why)}&body=${encodeURIComponent(text)}`;
    done.textContent = `Your ${how === 'text' ? 'messages' : 'email'} app should open with the message written. Send it from there. If nothing opened, write to ${D.email} or call ${D.tel.replace(/(\d{3})(\d{3})/, '$1-$2-')}.`;
  }));

  // ---- 3D explorer
  addEventListener('message', (e) => { if (e.origin !== location.origin || e.data?.type !== 'nino:contact') return; const m = e.data.home; openAsk(m ? `${m.index == null ? 'Home: ' : 'The sample home on '}${m.street}${m.price ? `, ${money(m.price)}` : ''}` : '', Array.isArray(e.data.activity) ? e.data.activity.filter((t) => typeof t === 'string').slice(0, 12) : []); });
  const world = $('#world'); if (world) { const q = new URLSearchParams(); for (const k of ['home', 'find', 'q']) if (params.has(k)) q.set(k, params.get(k)); world.src = world.dataset.src + (q.size ? `?${q}` : '') + location.hash; addEventListener('hashchange', () => { world.contentWindow.location.hash = location.hash; }); }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-play]'); if (!b) return; const s = b.closest('[data-stage]'); if (innerWidth < 820) { location.href = `${root}living-neighborhood.html${s.dataset.stage.replace(/^explore\//, '')}`; return; } s.replaceChildren(h('iframe', { src: root + s.dataset.stage, title: '3D neighborhood explorer', allow: 'fullscreen' })); });

  // ---- Saved homes stay in this browser
  let saved = new Set(); try { saved = new Set(JSON.parse(localStorage.getItem('saved-homes') ?? '[]')); } catch { /* storage can be off */ }
  const paint = () => $$('[data-save]').forEach((b) => { const on = saved.has(b.dataset.save); b.setAttribute('aria-pressed', on); if ('text' in b.dataset) b.textContent = on ? 'Saved' : 'Save this home'; });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-save]'); if (!b) return; const id = b.dataset.save; saved.has(id) ? saved.delete(id) : saved.add(id); try { localStorage.setItem('saved-homes', JSON.stringify([...saved])); } catch { /* keep them for this visit */ } paint(); filter(); });

  // ---- Home search page
  const F = $('#filters'), cards = F ? $$('#results .home') : [];
  function filter() {
    if (!F) return; const hood = $('#f-hood').value, max = +$('#f-max').value || Infinity, beds = +$('#f-beds').value, only = $('#f-saved').checked, sort = $('#f-sort').value, key = sort.replace('-', ''), dir = sort[0] === '-' ? -1 : 1; let n = 0;
    for (const c of [...cards].sort((a, b) => dir * (a.dataset[key] - b.dataset[key]))) { const d = c.dataset, on = (!hood || d.hood === hood || d.town === hood) && (!$('#f-near').checked || d.train === '1') && +d.price <= max && +d.beds >= beds && (!only || saved.has(d.id)); c.hidden = !on; n += on; $('#results').append(c); }
    $('#count').textContent = `${n} ${n === 1 ? 'home' : 'homes'}`; $('#none').hidden = n > 0; $('#none').textContent = only && !saved.size ? 'You haven’t saved any homes yet. Use the heart on a home to keep it here.' : 'No homes match. Try a higher price or another neighborhood.'; $('#send-saved').hidden = !saved.size;
  }
  if (F) {
    // The 3D map uses the same names, so a search can move between the two
    const where = params.get('where'), max = +params.get('max'), beds = +params.get('beds'); if (where && [...$('#f-hood').options].some((o) => o.value === where)) $('#f-hood').value = where;
    if (max > 0) { if (![...$('#f-max').options].some((o) => +o.value === max)) $('#f-max').append(h('option', { value: String(max) }, money(max))); $('#f-max').value = String(max); } if (beds >= 2) $('#f-beds').value = String(Math.min(5, beds)); $('#f-near').checked = params.get('near') === 'train';
    F.addEventListener('input', filter); F.addEventListener('submit', (e) => e.preventDefault()); $('#send-saved').addEventListener('click', () => openAsk(`My saved homes: ${cards.filter((c) => saved.has(c.dataset.id)).map((c) => `${$('.soft', c).textContent} (${$('b', c).textContent})`).join('; ')}`)); }
  paint(); filter();

  // ---- Payment
  const P = $('[data-pay]'); if (P) { const run = () => { const price = +P.dataset.pay, down = +$('#pay-down').value, i = (+$('#pay-rate').value || 0) / 1200, loan = price * (1 - down / 100), n = 360, pi = i ? (loan * i) / (1 - (1 + i) ** -n) : loan / n; $('[data-v=down]').textContent = `${down}%, ${money((price * down) / 100)}`; $('#pay-total').textContent = money(pi + (price * (+$('#pay-tax').value || 0)) / 1200 + (+$('#pay-fee').value || 0)); }; P.addEventListener('input', run); P.addEventListener('submit', (e) => e.preventDefault()); run(); }

  // ---- Address search and home report
  let data; const load = () => (data ??= fetch(`${root}data/records.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { data = undefined; throw e; }));
  const L = $('[data-lookup]'), report = $('#report'), ABBR = { n: 'north', s: 'south', e: 'east', w: 'west', st: 'street', dr: 'drive', ln: 'lane', ct: 'court', rd: 'road', ave: 'avenue', av: 'avenue', pl: 'place', cir: 'circle', blvd: 'boulevard', pkwy: 'parkway', ter: 'terrace' };
  const words = (s) => s.toLowerCase().replace(/[.,]/g, ' ').replace(/\b(palatine|rolling meadows|arlington heights|mount prospect),? *(il|illinois)?( \d{5})?$/, (m, t, i, z, at) => (at > 0 ? '' : m)).split(/\s+/).filter(Boolean).map((w) => ABBR[w] ?? w);
  if (L) {
    const maker = $('#maker'), q = $('#q'), hits = $('#hits'); let list = [], at = -1, turn = 0;
    const close = () => { hits.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); at = -1; };
    const go = (m) => { close(); if (maker) { q.value = m.rec[0]; dispatchEvent(new CustomEvent('nino:pick', { detail: m.rec })); return; } if (m.href) { location.href = root + m.href; return; } q.value = m.rec[0]; if (report) { history.replaceState(null, '', `?address=${encodeURIComponent(m.rec[0])}`); void show(m.rec); } else location.href = `${root}home-value.html?address=${encodeURIComponent(m.rec[0])}`; };
    const find = async () => {
      const w = words(q.value), mine = ++turn; if (!w.length || w.join('').length < 2) { list = []; close(); return; }
      let d; try { d = await load(); } catch { if (mine === turn) { list = []; hits.replaceChildren(h('li', {}, 'The search didn’t load. Check your connection and try again.')); hits.hidden = false; } return; } if (mine !== turn) return;
      const ok = (s) => { const t = s.toLowerCase().split(' '); return w.every((x) => (/^\d+$/.test(x) ? t[0].startsWith(x) : t.some((y) => y.startsWith(x)))); };
      const places = report || maker ? [] : [...d.towns.filter((t) => ok(t[1])).map((t) => ({ text: t[1], sub: 'Town guide', href: `towns/${t[0]}.html` })), ...d.hoods.filter((x) => ok(x[1])).map((x) => ({ text: x[1], sub: 'Neighborhood', href: `neighborhoods/${x[0]}.html` }))];
      list = [...places, ...d.homes.filter((r) => ok(r[0])).slice(0, 8).map((r) => ({ text: r[0], sub: `${d.hoods[r[1]][1]}${r[9][0] ? `, sold ${month(r[9][0][0])}` : ''}`, rec: r }))].slice(0, 8); at = -1;
      hits.replaceChildren(...(list.length ? list.map((m, i) => h('li', { role: 'option', id: `hit-${i}`, 'aria-selected': 'false', onpointerdown: (e) => { e.preventDefault(); go(m); } }, m.text, h('small', {}, m.sub))) : [h('li', {}, 'Nothing found. We cover streets in eight neighborhoods so far.')])); hits.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    q.addEventListener('focus', () => load().catch(() => {}), { once: true }); q.addEventListener('input', find); q.addEventListener('blur', close);
    q.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : list.length - (at < 0 ? 0 : 1))) % list.length; [...hits.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === at))); q.setAttribute('aria-activedescendant', `hit-${at}`); hits.children[at].scrollIntoView({ block: 'nearest' }); } });
    L.addEventListener('submit', async (e) => { e.preventDefault(); const pick = at; await find(); if (list.length) go(list[Math.max(0, pick)]); });
    if (report && params.get('address')) { q.value = params.get('address'); load().then((d) => { const r = d.homes.find((x) => x[0] === q.value); if (r) void show(r); else void find(); }).catch(() => {}); }
  }
  async function show(r) {
    const d = await load(), [street, k, year, sf, beds, baths, style, x, z, sales] = r, [hid, hood] = d.hoods[k];
    const newest = d.homes.filter((o) => o[1] === k && o[9][0]).map((o) => o[9][0][0]).sort().at(-1) ?? '', since = `${+newest.slice(0, 4) - 3}${newest.slice(4)}`;
    const near = d.homes.filter((o) => o !== r && o[1] === k && o[9][0]?.[0] > since && o[3] && (!sf || Math.abs(o[3] - sf) / sf < 0.25)).map((o) => ({ o, far: Math.hypot(o[7] - x, o[8] - z) })).sort((a, b) => a.far - b.far).slice(0, 6), prices = near.map((n) => n.o[9][0][1]);
    const see = (a) => `living-neighborhood.html?find=${encodeURIComponent(a)}#${hid}`, table = (heads, rows) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((t, i) => h('th', i === heads.length - 1 ? { class: 'num' } : {}, t)))), h('tbody', {}, ...rows.map((c) => h('tr', {}, ...c.map((t, i) => h('td', i === c.length - 1 ? { class: 'num' } : {}, t)))))));
    const fig = (v, t) => (v ? h('div', {}, h('dt', {}, t), h('dd', {}, String(v))) : null);
    report.replaceChildren(h('div', { class: 'report' }, h('h2', {}, street), h('dl', { class: 'figs' }, fig(year, 'built'), fig(sf && sf.toLocaleString('en-US'), 'square feet'), fig(beds, 'bedrooms'), fig(baths, 'bathrooms'), fig(style, 'style')),
      h('div', { class: 'cmp' }, h('div', {}, h('h2', {}, 'Similar homes nearby sold for'), ...(prices.length > 2 ? [h('p', { class: 'range' }, `${money(Math.min(...prices))} to ${money(Math.max(...prices))}`), h('p', {}, `The ${near.length} closest homes in ${hood}${sf ? ' within 25% of this size' : ''} that sold in the three years to ${month(newest)}. This is what neighbors got, not an estimate for this house.`), table(['Address', 'Size', 'Sold', 'Price'], near.map(({ o }) => [h('a', { href: see(o[0]) }, o[0]), o[3].toLocaleString('en-US'), month(o[9][0][0]), money(o[9][0][1])]))] : [h('p', {}, 'Too few similar homes have sold nearby in the last three years to give a fair range.')])),
        h('div', {}, h('h2', {}, 'This home’s own sales'), sales.length ? table(['Sold', 'Price'], sales.map(([t, p]) => [month(t), money(p)])) : h('p', {}, 'The county shows no recorded sale for this address.'), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn main', 'data-ask': `What my home is worth: ${street}, ${hood}` }, `Ask ${D.first} about this home`), h('a', { class: 'btn', href: see(street) }, 'See it in 3D')), h('p', { class: 'note' }, 'From Cook County Assessor records. They can be months behind or incomplete, and sales between family members may be included.')))));
    report.scrollIntoView({ block: 'start' });
  }
  window.nino = { h, money, month, load, openAsk };
}
