'use strict';
// "See it with your name": shows the listing pitch with another realtor's details, in this browser tab only.
// Reads sessionStorage 'nino-brand' (name, first, brokerage, phone, color, photo). Values only ever go in as text.
{
  const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), D = document.body.dataset, $$ = (s) => [...document.querySelectorAll(s)];
  let b = null; try { b = JSON.parse(sessionStorage.getItem('nino-brand') ?? 'null'); } catch { /* storage can be off */ }
  const name = clean(b?.name, 60);
  if (name) {
    const was = JSON.parse(D.agent), first = clean(b.first, 30) || name.split(' ')[0], brokerage = clean(b.brokerage, 90), phone = clean(b.phone, 30), tel = phone.replace(/\D/g, '');
    const photo = /^data:image\/(png|jpeg|webp|gif);base64,[a-z\d+/=]+$/i.test(b.photo ?? '') ? b.photo : '', mark = document.createElement('p');

    // White text sits on this color, so a light one is darkened until it can be read
    if (/^#[\da-f]{6}$/i.test(b.color ?? '')) {
      let c = [1, 3, 5].map((i) => parseInt(b.color.slice(i, i + 2), 16)); const light = (v) => { const [r, g, l] = v.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * l; };
      while (1.05 / (light(c) + 0.05) < 4.6) c = c.map((x) => Math.floor(x * 0.94)); document.documentElement.style.setProperty('--sign', `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`);
    }
    document.documentElement.dataset.brand = ''; Object.assign(D, { first, tel, email: '', leads: '' });

    // Everything that is only true of the site's own realtor goes: reviews, awards, links, message form, voice guide
    $$('[data-own],.top,.bar,.preview,body>footer nav,body>footer a[href^="mailto"]').forEach((e) => e.remove());
    $$('#ask,[data-ask],#m-copy,#p-3d').forEach((e) => { e.hidden = true; }); // the page's scripts still look for these
    $$('a[href^="tel:"]').forEach((a) => { if (tel) a.href = `tel:${tel}`; else a.remove(); });
    $$('img.face').forEach((i) => { if (photo) { i.src = photo; i.alt = name; return; } const s = document.createElement('span'); s.className = i.className; s.setAttribute('aria-hidden', 'true'); s.textContent = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase(); i.replaceWith(s); });
    const swaps = [[was.brokerage, brokerage], [was.name, name], [was.office, ''], [was.phone, phone], [was.first, first]].filter(([a]) => a), put = (t) => { // in one pass, so a new name is never replaced again
      let out = ''; for (let i = 0; i < t.length;) { const hit = swaps.find(([a]) => t.startsWith(a, i)); if (hit) { out += hit[1]; i += hit[0].length; } else out += t[i++]; } return out;
    };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nodes = []; while (walk.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(walk.currentNode.parentNode.nodeName)) nodes.push(walk.currentNode);
    for (const n of nodes) { const t = put(n.data); if (t !== n.data) n.data = t; } document.title = put(document.title);
    for (const a of ['alt', 'aria-label', 'title', 'placeholder']) $$(`[${a}]`).forEach((e) => e.setAttribute(a, put(e.getAttribute(a))));

    mark.className = 'mark'; const back = document.createElement('a'); back.href = `${D.root}new/your-name.html`; back.textContent = 'Change the details'; mark.append(`Preview for ${name}. It shows only in this tab. `, back); document.body.prepend(mark);
    const open = document.querySelector('#m-open'); if (open) { open.removeAttribute('target'); const p = document.createElement('p'); p.className = 'note'; p.textContent = 'In this preview the page opens in this tab. On your own site you would also get a link to send.'; open.after(p); }
  }
}
