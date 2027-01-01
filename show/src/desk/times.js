// The thinking behind showings: days, clashes, messages and calendar files. No page and no storage, so tests/desk.test.mjs can check it.
import { reach, today } from './logic.js';
const FEELS = ['love', 'maybe', 'no', 'away'];
const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
export const starts = (v) => new Date(`${v.day}T${v.time}`), ends = (v) => new Date(+starts(v) + v.mins * 6e4);
export const newVisit = (o = {}) => ({ id: '', home: '', place: '', day: today(1), time: '10:00', mins: 30, name: '', contact: '', agent: false, note: '', feel: '', word: '', ...o });

/** Where it is: the home's address as it is now, or the one typed in. */
export const where = (v, homes) => { const h = homes.find((x) => x.id && x.id === v.home); return h ? [h.address, h.town].filter(Boolean).join(', ') || v.place : v.place; };
export const clock = (time) => { const [h, m] = time.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const dayName = (day, now = new Date()) => (day === today(0, now) ? 'Today' : day === today(1, now) ? 'Tomorrow' : new Date(`${day}T12:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(day.slice(0, 4) !== String(now.getFullYear()) && Math.abs(new Date(`${day}T12:00`) - now) > 3e10 && { year: 'numeric' }) }));

/** Showings that share time with this one. */
export const clashes = (v, all) => all.filter((o) => o.id !== v.id && starts(o) < ends(v) && starts(v) < ends(o));
/** What is coming up by day, what is over and has no answer yet, and what is finished, newest first. */
export function plan(visits, now = new Date()) {
  const L = [...visits].sort((a, b) => starts(a) - starts(b)), ahead = L.filter((v) => !v.feel && ends(v) > now), over = L.filter((v) => !v.feel && ends(v) <= now), days = [];
  for (const v of ahead) { if (days.at(-1)?.day !== v.day) days.push({ day: v.day, list: [] }); days.at(-1).list.push(v); }
  return { days, ahead, over, done: L.filter((v) => v.feel).reverse() };
}

const hello = (v, agent) => `Hi ${v.name.trim().split(/\s+/)[0] || 'there'}, it’s ${agent.name || 'your agent'}.`;
/** Sent before: the time and the place. */
export function sureNote(v, at, agent = {}, now = new Date()) { const d = dayName(v.day, now), on = /^To/.test(d) ? d.toLowerCase() : `on ${d}`; return `${hello(v, agent)} ${v.agent ? 'Your showing at' : 'Your visit to'} ${at || 'the home'} is ${on} at ${clock(v.time)}. ${agent.phone ? `If anything changes, call or text me at ${agent.phone}.` : 'If anything changes, let me know here.'}`; }
/** Sent after: what did they think? */
export const askNote = (v, at, agent = {}) => (v.agent ? `${hello(v, agent)} Thank you for showing ${at || 'the home'}. What did your buyer think of the home and the price?` : `${hello(v, agent)} Thank you for coming to see ${at || 'the home'}. What did you think of it?`);

export const stamp = (d) => d.toISOString().replace(/[-:]|\.\d+/g, ''), title = (v, at) => `Showing: ${at.split(',')[0] || 'a home'}${v.name ? ` with ${v.name}` : ''}`, about = (v) => [v.name && `${v.agent ? 'Agent' : 'With'}: ${v.name}`, v.contact, v.note].filter(Boolean).join('\n');
/** One line of a calendar file: special characters marked, and no part longer than 75 bytes, as the standard asks (RFC 5545). */
export const line = (k, v) => { const all = `${k}:${v}`, size = (c) => new TextEncoder().encode(c).length; let out = '', n = 0; for (const c of all) { const s = size(c); if (n + s > 75) { out += '\r\n '; n = 1; } out += c; n += s; } return out; };
export const mark = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/([,;])/g, '\\$1');
/** A calendar file for one showing or many. Opening it again replaces the same showings instead of doubling them. */
export function calendar(visits, homes, now = new Date()) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nino//Showings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const v of visits) { const at = where(v, homes); L.push('BEGIN:VEVENT', line('UID', `${v.id}@nino-showings`), `DTSTAMP:${stamp(now)}`, `SEQUENCE:${Math.floor(now / 1000) - 1735689600}`, `DTSTART:${stamp(starts(v))}`, `DTEND:${stamp(ends(v))}`, line('SUMMARY', mark(title(v, at))), ...(at ? [line('LOCATION', mark(at))] : []), ...(about(v) ? [line('DESCRIPTION', mark(about(v)))] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', line('DESCRIPTION', mark(title(v, at))), 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT'); }
  return `${[...L, 'END:VCALENDAR'].join('\r\n')}\r\n`;
}
export const googleDay = (v, homes) => { const at = where(v, homes); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title(v, at), dates: `${stamp(starts(v))}/${stamp(ends(v))}`, location: at, details: about(v) })}`; };
/** Driving directions through every stop of a day, in order. Google takes nine stops before the last one. */
export function directions(list, homes) { const stops = list.map((v) => where(v, homes)).filter((s, i, a) => s && s !== a[i - 1]).slice(0, 10); return stops.length ? `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: stops.at(-1), ...(stops.length > 1 && { waypoints: stops.slice(0, -1).join('|') }) })}` : ''; }

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], PART = { morning: '10:00', afternoon: '13:00', evening: '17:00' };
const plain = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[.,]/g, ' ').replace(/\s+/g, ' ');
/** A month and day without a year: the next one to come. One that has just gone by stays empty, so nobody books next year by mistake. */
function dated(m, d, now) { for (const y of [now.getFullYear(), now.getFullYear() + 1]) { const at = new Date(y, m, d), gap = (at - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5; if (at.getMonth() !== m) return ''; if (gap > -0.5) return gap < 300 ? today(Math.round(gap), now) : ''; } return ''; }
/** Reads what a buyer wrote, from the button on a home's page or in their own words, into a showing to check. What isn't there stays empty. */
export function readAsk(message, homes, now = new Date()) {
  const raw = text(message, 4000).trim(), low = plain(raw), ours = raw.match(/^Hi[^.]*?(?:, this is (.+?))?\. I[’']d like to see .+? (?:Does that work|When could I come by)\?\s*([\s\S]*)$/), part = low.match(/\b(morning|afternoon|evening)\b/)?.[1] ?? '';
  const home = homes.filter((h) => h.address && ` ${low} `.includes(` ${plain(h.address).trim()} `)).sort((a, b) => b.address.length - a.address.length)[0] ?? (homes.length === 1 ? homes[0] : null);
  const name = ours?.[1] ?? raw.match(/\b(?:[Tt]his is|[Mm]y name is|I[’']m|I am)\s+(\p{Lu}[\p{L}’'-]*(?: \p{Lu}[\p{L}’'-]*){0,2})/u)?.[1] ?? '', contact = raw.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? raw.match(/(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/)?.[0] ?? '';
  const md = low.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?\b/), sl = low.match(/(?<![\d/])(1[0-2]|0?[1-9])\/(\d{1,2})(?!\d)/), wd = low.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/)?.[1];
  const day = md ? dated(MONTHS.indexOf(md[1]), +md[2], now) : sl ? dated(sl[1] - 1, +sl[2], now) : /\btomorrow\b/.test(low) ? today(1, now) : /\b(today|tonight)\b/.test(low) ? today(0, now) : wd ? today((WEEK.indexOf(wd) - now.getDay() + 7) % 7 || 7, now) : '';
  const c = low.match(/(?<![\d:])(1[0-2]|0?[1-9])(?::([0-5]\d))? ?(am|pm|a m|p m)\b/), bare = !c && low.match(/\b(?:at|around|by) (1[0-2]|0?[1-9]):([0-5]\d)\b/), hour = c ? (+c[1] % 12) + (c[3][0] === 'p' ? 12 : 0) : bare ? (+bare[1] < 8 ? +bare[1] + 12 : +bare[1]) : 0, hit = c || bare;
  const time = hit ? `${String(hour).padStart(2, '0')}:${hit[2] ?? '00'}` : /\bnoon\b/.test(low) ? '12:00' : PART[part] ?? '';
  return { home: home?.id ?? '', name: text(name.trim(), 80), contact, day, time, note: text([part && !hit ? `Asked for the ${part}.` : '', ours ? ours[2].trim() : raw].filter(Boolean).join(' '), 500) };
}

/** What finished showings of one home add to the seller's update. Never who came. */
export const shown = (visits, home) => { const L = visits.filter((v) => v.home === home && v.feel && v.feel !== 'away'); return { count: L.length, feels: L.map((v) => v.feel), comments: L.map((v) => v.word.trim()).filter(Boolean) }; };
/** Someone who came goes on the follow-up list for tomorrow, once, however many times they come. */
export function remember(v, people, id) {
  if (!reach(v)) return null; const same = (s) => s.trim().toLowerCase().replace(/[\s().-]/g, ''), old = people.find((p) => same(p.contact) === same(v.contact) && (p.home ?? '') === v.home), news = { told: true, ok: true, due: today(1), feel: v.feel, note: v.word };
  if (old) return old.ok ? Object.assign(old, news) : null; const p = { id, at: new Date().toISOString(), name: v.name, contact: v.contact, agent: false, liked: [], ...(v.home && { home: v.home }), ...news }; people.push(p); return p;
}
/** From storage or a saved copy: only what we know, with the right types. */
export const cleanVisits = (a) => (Array.isArray(a) ? a.slice(0, 5000) : []).filter((v) => v && /^\d{4}-\d\d-\d\d$/.test(v.day) && /^\d\d:\d\d$/.test(v.time) && !Number.isNaN(+starts(v))).map((v) => ({ id: text(v.id, 40).replace(/[^\w-]/g, ''), home: text(v.home, 40), place: text(v.place, 160), day: v.day, time: v.time, mins: Math.min(480, Math.max(5, +v.mins || 30)), name: text(v.name, 80), contact: text(v.contact, 120), agent: !!v.agent, note: text(v.note, 500), feel: FEELS.includes(v.feel) ? v.feel : '', word: text(v.word, 1000) })).filter((v) => v.id);
