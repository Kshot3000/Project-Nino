// The Plan tab: every step from the listing agreement to the closing, with its own date, for one home.
import { today } from './logic.js';
import * as S from './steps.js';
import { dayName } from './times.js';

export function PLANNED(h, { el, btn, toast, copy, save, render, uid, agent, deliver }) {
  const p = (h.plan ??= S.newPlan()), day = today(), g = S.sorted(h, day), put = () => { save(h); render(); };
  const undo = (say, change) => { const old = structuredClone(p); change(); put(); toast(say, () => { h.plan = old; put(); }); };
  const start = (k, label) => el('label', {}, label, el('input', { type: 'date', value: p[k], onchange: (e) => { const was = p[k]; if (e.target.value === was) return; undo('Dates worked out again', () => { p[k] = e.target.value; }); } }));
  const row = (s) => el('li', { class: s.due < day && !s.done ? 'late' : '' }, el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: s.done, onchange: () => { p.done = s.done ? p.done.filter((k) => k !== s.key) : [...p.done, s.key]; put(); } }), el('span', {}, s.say)),
    el('input', { type: 'date', value: s.due, 'aria-label': `Date for: ${s.say}`, onchange: (e) => { const v = e.target.value; if (!v || v === s.due) return; if (s.own) p.own.find((o) => o.id === s.key).due = v; else p.moved[s.key] = v; put(); toast(`Moved to ${dayName(v)}`); } }),
    el('button', { type: 'button', class: 'x', 'aria-label': `Remove: ${s.say}`, onclick: () => undo('Step removed', () => { if (s.own) p.own = p.own.filter((o) => o.id !== s.key); else p.off.push(s.key); }) }, '×'));
  const group = (title, list) => (list.length ? el('div', {}, el('h3', {}, title), el('ul', { class: 'steps' }, list.map(row))) : '');
  const say = el('input', { required: true, maxLength: 200, autocomplete: 'off', placeholder: 'Pick up the sign' }), when = el('input', { type: 'date', required: true, value: day }), send = S.sellerDates(h, agent);
  return [el('div', { class: 'lede' }, el('h2', {}, g.all.length ? `${g.done.length} of ${g.all.length} steps done` : 'A plan from listing to closing'), el('p', {}, 'Fill in a date you know, and the steps around it get theirs.')),
    el('form', { class: 'form row', onsubmit: (e) => e.preventDefault() }, start('live', 'On the market'), start('signed', 'Contract signed'), start('close', 'Closing day')),
    g.all.length ? el('p', { class: 'small' }, 'These days are common starting points. Your contract and your state decide the real ones, so check each date and change it here.') : '',
    g.late.length > 2 ? el('div', { class: 'acts' }, btn(`Mark the ${g.late.length} earlier steps done`, () => undo('Marked done', () => { p.done = [...p.done, ...g.late.map((s) => s.key)]; }), true)) : '',
    group('Before today', g.late), group('The next 7 days', g.now), group('After that', g.after),
    el('form', { class: 'form addstep', onsubmit: (e) => { e.preventDefault(); p.own.push({ id: uid(), say: say.value.trim() || 'Something to do', due: when.value }); put(); } }, el('label', {}, 'Add your own step', say), el('label', {}, 'Date', when), el('button', { class: 'btn quiet' }, 'Add')),
    g.all.length > g.done.length ? el('div', { class: 'acts' }, btn('Save the dates to a calendar file', () => deliver(new Blob([S.datesFile(h)], { type: 'text/calendar' }), 'plan.ics')), send ? btn('Copy the dates for the seller', () => copy(send), true) : '') : '',
    g.done.length ? el('details', { class: 'past' }, el('summary', {}, `Done (${g.done.length})`), el('ul', { class: 'steps' }, g.done.map(row))) : ''].filter(Boolean);
}
