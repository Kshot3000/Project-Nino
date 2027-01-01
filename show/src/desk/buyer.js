// What a buyer can do on a home's own page: work out a month's cost, and ask for a visit. No imports and no server: share.js puts this file as text inside the page a realtor sends out.
const asNumber = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };

/** One month in this home: { loan, parts: [[name, dollars]], total }, or null until the buyer has typed a down payment and a rate. tax and insurance are yearly, fee is monthly. */
export function monthly({ price, down, rate, years = 30, tax, fee, insurance }) {
  const P = asNumber(price), typed = (v) => /\d/.test(String(v ?? '')); if (!P || !typed(down) || !typed(rate) || asNumber(down) > 100 || asNumber(rate) > 30) return null;
  const loan = P * (1 - asNumber(down) / 100), r = asNumber(rate) / 1200, n = years * 12, pay = r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n;
  const parts = [['Loan', pay], ['Property tax', asNumber(tax) / 12], ['Association fee', asNumber(fee)], ['Home insurance', asNumber(insurance) / 12]].map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v);
  return { loan, parts, total: parts.reduce((s, [, v]) => s + v, 0) };
}

/** The days a buyer can pick, starting tomorrow, in words. */
export const visitDays = (from = new Date(), count = 14) => Array.from({ length: count }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1 + i).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));

/** The message a buyer sends the realtor. */
export function visitNote({ host, who, home, day, time, ask }) {
  const say = (s) => String(s ?? '').trim(), first = say(host).split(/\s+/)[0], when = say(day) ? ` on ${say(day)}${say(time) ? `, in the ${say(time)}` : ''}` : say(time) ? `, any day in the ${say(time)}` : '';
  return [`Hi${first ? ` ${first}` : ''}${say(who) ? `, this is ${say(who)}` : ''}.`, `I’d like to see ${say(home) || 'the home'}${when}.`, say(day) || say(time) ? 'Does that work?' : 'When could I come by?', say(ask)].filter(Boolean).join(' ');
}

/** Brings the two forms on the page to life. */
export function startBuyer({ home, host, tax, fee, tel, mail, at: from }) {
  const at = (id) => document.getElementById(id), money = (n) => `$${Math.round(n).toLocaleString('en-US')}`, put = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const cost = at('cost'), visit = at('visit'), trip = at('trip');
  // Google Maps opens with the buyer's own trip; nothing is sent before they tap
  if (trip) trip.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(trip), to = String(f.get('to')).trim(); if (!to) return trip.elements.to.focus(); open(`https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: from, destination: to, travelmode: String(f.get('how')) })}`, '_blank', 'noopener'); });
  if (cost) {
    const show = () => { const f = Object.fromEntries(new FormData(cost)), m = monthly({ ...f, tax, fee, years: +f.years }), out = at('month'); if (!m) return out.replaceChildren(put('p', 'Type your down payment and a rate to see one month in this home.'));
      const list = document.createElement('dl'); for (const [k, v] of m.parts) list.append(put('dt', k), put('dd', money(v)));
      const missing = [!asNumber(tax) && 'property tax', !asNumber(f.insurance) && 'home insurance', asNumber(f.down) < 20 && 'mortgage insurance, which lenders often add under 20% down'].filter(Boolean);
      out.replaceChildren(Object.assign(put('p', `${money(m.total)} a month`), { className: 'sum' }), list, put('p', `For a loan of ${money(m.loan)}.${missing.length ? ` Not included: ${missing.join('; ')}.` : ''} This is an estimate, not a loan offer.`)); };
    cost.addEventListener('input', show); cost.addEventListener('submit', (e) => e.preventDefault()); show();
  }
  if (visit) {
    const day = visit.elements.day; for (const d of visitDays()) day.append(put('option', d));
    const show = () => { const note = visitNote({ ...Object.fromEntries(new FormData(visit)), home, host }), body = encodeURIComponent(note); at('note').textContent = note; if (at('bytext')) at('bytext').href = `sms:${tel}?&body=${body}`; if (at('bymail')) at('bymail').href = `mailto:${mail}?subject=${encodeURIComponent(`A visit to ${home || 'the home'}`)}&body=${body}`; };
    visit.addEventListener('input', show); visit.addEventListener('submit', (e) => e.preventDefault()); show();
    at('copy').addEventListener('click', async () => { const text = at('note'), s = getSelection(); let done = false; try { await navigator.clipboard.writeText(text.textContent); done = true; } catch { s.selectAllChildren(text); done = document.execCommand('copy'); if (done) s.removeAllRanges(); } at('copy').textContent = done ? 'Copied' : 'Select the words above to copy'; });
  }
}
