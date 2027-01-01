// Showings: when, where and with whom, across every home. Each one can go into a calendar, and what people said goes into the seller's update.
import { reach, today } from './logic.js';
import * as T from './times.js';
const FEEL = { love: 'Loved it', maybe: 'Might come back', no: 'Not for them', away: 'Didn’t come' };

/** The form for a new showing, or for changing one. */
export function PLAN(homes, visits, { el, btn, modal, tick, toast, saveVisits, choose, uid }, start) {
  const old = visits.find((v) => v.id === start?.id), x = T.newVisit({ id: uid(), home: homes[0]?.id ?? '', ...start }), other = 'other', said = el('p', { class: 'warn', 'aria-live': 'polite' });
  const look = () => { const c = x.day && x.time ? T.clashes(x, visits.filter((v) => !v.feel)) : []; said.textContent = c.length ? `Same time as ${c.map((v) => `${v.name || 'a showing'} at ${T.clock(v.time)}`).join(' and ')}.` : ''; };
  const t = (k, label, props = {}, wide = true) => el('label', { class: wide ? 'w' : '' }, label, el('input', { value: x[k], autocomplete: 'off', ...props, oninput: (e) => { x[k] = e.target.value; look(); } }));
  const place = t('place', 'Address', { maxLength: 160, placeholder: 'Street and town' }), pick = (id) => { x.home = id === other ? '' : id; place.hidden = !!x.home; place.querySelector('input').required = !x.home; };
  const d = modal(old ? 'Change the showing' : 'Plan a showing', el('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); if (x.home) x.place = T.where({ ...x, place: '' }, homes); if (old) Object.assign(old, x); else visits.push(x); saveVisits(); d.close(); choose(null, 'visits'); toast(`${T.dayName(x.day)} at ${T.clock(x.time)}`); } },
    homes.length ? el('label', { class: 'w' }, 'Which home?', el('select', { onchange: (e) => pick(e.target.value) }, homes.map((h) => el('option', { value: h.id, selected: h.id === x.home }, h.address || 'New home')), el('option', { value: other, selected: !x.home }, 'Another address'))) : '', place,
    t('day', 'Day', { type: 'date', required: true }, false), t('time', 'Time', { type: 'time', required: true }, false), el('label', { class: 'w' }, 'How long?', el('select', { onchange: (e) => { x.mins = +e.target.value; look(); } }, [15, 30, 45, 60, 90].map((n) => el('option', { value: n, selected: n === x.mins }, `${n} minutes`)))),
    t('name', 'Who is coming?', { required: true, maxLength: 80 }), t('contact', 'Phone or email', { maxLength: 120 }), el('div', { class: 'w' }, tick('This is the buyer’s agent', { checked: x.agent, onchange: (e) => (x.agent = e.target.checked) })), t('note', 'Notes for yourself', { maxLength: 500, placeholder: 'Lockbox, parking, pets' }), el('div', { class: 'w' }, said), el('button', { class: 'btn' }, 'Save')));
  pick(x.home || other); look();
}

/** A buyer's message, pasted in, becomes a showing to check and save. */
function PASTE(homes, { el, btn, modal, toast, plan }) {
  const said = el('textarea', { rows: 6, required: true, maxLength: 4000, placeholder: 'Hi, this is Sam. I’d like to see 14 Oak Street on Saturday, in the morning.' });
  const d = modal('Paste a buyer’s message', el('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); const x = T.readAsk(said.value, homes), miss = [!x.home && 'the home', !x.day && 'the day', !x.time && 'the time', !x.name && 'the name'].filter(Boolean); d.close(); plan(x); toast(miss.length ? `The message doesn’t say ${miss.join(', ').replace(/, ([^,]*)$/, ' or $1')}. Fill that in.` : 'Check the day and time, then save'); } }, el('label', { class: 'w' }, 'A text or email from a buyer', said), el('p', { class: 'small w' }, 'It’s read on this device and sent nowhere.'), el('button', { class: 'btn' }, 'Read it'))); said.focus();
}

export function VISITS(homes, visits, people, tools) {
  const { el, btn, modal, tick, toast, copy, saveVisits, savePeople, render, uid, agent, deliver, plan } = tools, now = new Date(), P = T.plan(visits, now), away = { target: '_blank', rel: 'noopener noreferrer' };
  const file = (list, name) => deliver(new Blob([T.calendar(list, homes)], { type: 'text/calendar' }), name), remove = (v) => { const i = visits.indexOf(v); visits.splice(i, 1); saveVisits(); render(); toast('Showing removed. If it’s in your calendar, remove it there too.', () => { visits.splice(i, 0, v); saveVisits(); render(); }); };
  const send = (v, msg, label, quiet) => { const how = reach(v), to = v.contact.trim(); return how ? el('a', { class: quiet ? 'btn quiet' : 'btn', href: how === 'email' ? `mailto:${to}?subject=${encodeURIComponent('Your showing')}&body=${encodeURIComponent(msg)}` : `sms:${to.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(msg)}` }, label) : ''; };
  const went = (v) => {
    const pick = el('select', { required: true }, el('option', { value: '' }, 'Choose'), Object.entries(FEEL).map(([k, s]) => el('option', { value: k, selected: k === v.feel }, s))), word = el('textarea', { rows: 3, maxLength: 1000, value: v.word }), again = !v.agent && reach(v) && el('input', { type: 'checkbox', checked: true });
    const d = modal('How did it go?', el('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); v.feel = pick.value; v.word = word.value.trim(); saveVisits(); const p = again && again.checked && v.feel !== 'away' && T.remember(v, people, uid()); if (p) savePeople(); d.close(); render(); toast(p ? `Saved. ${v.name} is on your follow-up list for tomorrow.` : 'Saved'); } }, el('label', { class: 'w' }, `What did ${v.agent ? 'the buyer' : v.name} think?`, pick), el('label', { class: 'w' }, 'What did they say?', word), again ? el('label', { class: 'tick w' }, again, el('span', {}, 'Remind me to follow up tomorrow')) : '', el('p', { class: 'small w' }, 'For your own homes, this goes into the seller’s update without a name.'), el('button', { class: 'btn' }, 'Save')));
  };
  const row = (v, kind) => {
    const at = T.where(v, homes), hit = kind === 'ahead' ? T.clashes(v, P.ahead) : [], msg = kind === 'ahead' ? T.sureNote(v, at, agent, now) : T.askNote(v, at, agent);
    return el('article', { class: 'person' }, el('div', { class: 'who' }, el('h4', {}, kind === 'ahead' ? T.clock(v.time) : `${T.dayName(v.day, now)}, ${T.clock(v.time)}`), at ? el('a', { href: T.directions([v], homes), ...away }, at) : el('p', {}, 'No address yet'), el('p', {}, [v.name, v.agent ? 'buyer’s agent' : '', v.contact].filter(Boolean).join(', ')), hit.length ? el('p', { class: 'warn' }, `Same time as ${hit.map((o) => o.name || 'another showing').join(' and ')}`) : '', v.note ? el('p', { class: 'said' }, v.note) : ''),
      el('div', { class: 'reply' }, kind === 'done' ? el('p', {}, el('b', {}, FEEL[v.feel]), v.word ? `. “${v.word}”` : '') : el('p', {}, msg), el('div', { class: 'acts' }, kind === 'ahead' ? [send(v, msg, reach(v) === 'email' ? 'Send by email' : 'Send as a text'), btn('Copy', () => copy(msg), true), el('a', { class: 'btn quiet', href: T.googleDay(v, homes), ...away }, 'Google Calendar'), btn('Calendar file', () => file([v], 'showing.ics'), true), btn('Change', () => plan(v), true)] : kind === 'over' ? [btn('How did it go?', () => went(v)), send(v, msg, 'Ask them', true)] : btn('Change', () => went(v), true))),
      el('button', { type: 'button', class: 'x', 'aria-label': `Remove the showing with ${v.name}`, onclick: () => remove(v) }, '×'));
  };
  return [el('div', { class: 'lede' }, el('h2', {}, P.ahead.length ? `${P.ahead.length} showing${P.ahead.length === 1 ? '' : 's'} coming up` : 'No showings planned'), el('p', {}, P.ahead.length ? 'Send each person the time, and put it in your calendar with a reminder 30 minutes before.' : 'Plan one for your own listing, or for any address you’re taking a buyer to.')),
    el('div', { class: 'acts' }, btn('Plan a showing', () => plan()), btn('Paste a buyer’s message', () => PASTE(homes, tools), true), P.ahead.length > 1 ? btn('Save all to a calendar file', () => file(P.ahead, 'showings.ics'), true) : ''),
    P.over.length ? el('div', {}, el('h3', {}, 'How did these go?'), el('div', { class: 'people soon' }, P.over.map((v) => row(v, 'over')))) : '',
    P.days.map(({ day, list }) => el('div', {}, el('div', { class: 'dayhead' }, el('h3', {}, T.dayName(day, now)), new Set(list.map((v) => T.where(v, homes)).filter(Boolean)).size > 1 ? el('a', { class: 'btn quiet', href: T.directions(list, homes), ...away }, 'Directions for the day') : ''), el('div', { class: 'people soon' }, list.map((v) => row(v, 'ahead'))))),
    P.done.length ? el('details', { class: 'past' }, el('summary', {}, `Finished showings (${P.done.length})`), el('div', { class: 'people soon' }, P.done.slice(0, 50).map((v) => row(v, 'done')))) : '',
    P.ahead.length ? el('p', { class: 'small' }, 'Google Calendar and directions open Google with the details of that showing. Nothing goes there until you tap.') : ''].flat().filter(Boolean);
}
