// The account as the realtor meets it: signing in, whether their work is saved there, and each home's own web page.
// Without an address in show/cloud.json none of this appears, and the tools work on one device as before.
import * as store from './store.js';
import { behind, named, newState, syncOnce } from './sync.js';
import { patch } from './merge.js';
import { linkEnd, publicMark } from './public.js';
import { needs } from './logic.js';
const CFG = typeof __CLOUD__ === 'undefined' ? {} : __CLOUD__, KEEP = 'nino-account'; // the same name as in cloud.js, which isn't loaded until it is needed
const MIN = 10, NOLINE = 'No connection right now. Your work is safe on this device.';

/** desk: { homes(), people(), visits(), current(), choose, render, flush, wake(data), picture(photo) -> Blob, furnished(photo) -> Blob, fresh(ids), backup, ui: { el, btn, modal, toast, copy }, brand, setBrand, color, base } */
export function startAccount(desk) {
  const { el, btn, modal, toast, copy } = desk.ui, ready = !!(CFG.url && CFG.key);
  let cloud = null, explain = () => '', S = null, state = 'out', said = '', timer = 0, running = null, again = false, lost = false, swept = false; const turns = new Map();
  const load = async () => { if (!cloud) { const m = await import('./cloud.js'); cloud = m.connect(CFG); explain = m.explain; cloud.onchange((what) => { if (what === 'SIGNED_OUT' && S && state !== 'leaving') tell('again'); }); } return cloud; };
  const keep = (x = S) => store.put('set', 'sync', x, true), mine = (v) => v.home !== 'sample', quietly = (p) => p.catch(() => toast('This device is out of space, so the last change wasn’t kept.'));

  /** The furniture or the photo under it changed on another device: the furnished picture here is out of date and is drawn again when it is next needed. */
  const redraft = async (ids) => { for (const id of ids) await store.del('pics', `${id}-staged`, true).catch(() => {}); desk.fresh(ids); };
  // ---- What sync.js sees of this page
  const local = {
    list: () => [...desk.homes().filter((h) => !h.sample).map((h) => ({ kind: 'home', id: h.id, data: h })), ...['people', 'visits', 'me'].map((kind) => ({ kind, id: 'all', data: local.get(kind, 'all') }))],
    get: (kind, id) => (kind === 'home' ? desk.homes().find((h) => h.id === id && !h.sample) : kind === 'people' ? desk.people() : kind === 'visits' ? desk.visits().filter(mine) : desk.brand()),
    apply(kind, id, data) {
      if (kind === 'home') { const all = desk.homes(), i = all.findIndex((h) => h.id === id); if (data === null) { if (i < 0) return; const [x] = all.splice(i, 1); quietly(store.del('homes', id, true)); if (desk.current() === x) desk.choose(all[0] ?? null); } else { if (i < 0) { all.push(desk.wake(data)); all.sort((a, b) => (a.made ?? 0) - (b.made ?? 0)); } else { const was = new Map(all[i].photos.map((p) => [p.id, JSON.stringify(p.stage)])); patch(all[i], data); redraft(all[i].photos.filter((p) => was.get(p.id) !== JSON.stringify(p.stage)).map((p) => p.id)); } quietly(store.put('homes', id, all.find((h) => h.id === id), true)); } }
      else if (kind === 'me') { desk.setBrand(data ?? {}); quietly(store.put('set', 'me', desk.brand(), true)); }
      else { const a = desk[kind](); patch(a, kind === 'visits' ? [...a.filter((v) => !mine(v)), ...(data ?? [])] : data ?? []); quietly(store.put('set', kind, a, true)); }
      redraw();
    },
    needs: () => new Set(desk.homes().filter((h) => !h.sample).flatMap(needs)), turn: (id) => turns.get(id) ?? 0,
    pic: (id) => store.get('pics', id), async putPic(id, blob) { await store.put('pics', id, blob, true); await redraft([id]); redraw(); },
  };
  // never redraws under someone's fingers: waits until they leave the field
  let due = false; const busy = () => document.activeElement?.closest?.('.desk')?.matches?.('*') && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName), redraw = () => { if (due) return; due = true; setTimeout(() => { if (busy()) return; due = false; desk.render(); }, 60); };
  document.addEventListener('focusout', () => setTimeout(() => { if (due && !busy()) { due = false; desk.render(); } }, 200));

  store.watch((s, k, gone) => {
    if (!S || lost) return; if (s === 'set' && k === 'seen') return;
    if (s === 'homes') { if (gone) { S.gone[`home/${k}`] = true; (S.hide ??= {})[k] = true; } else delete S.gone[`home/${k}`]; keep(); } if (s === 'pics') { turns.set(k, local.turn(k) + 1); delete S.pics[k]; keep(); }
    soon();
  });
  const soon = (ms = 2000) => { clearTimeout(timer); timer = setTimeout(round, ms); };
  /** One round with the account, never two at once. */
  async function round() {
    if (!S || lost || state === 'again' || state === 'leaving') return; if (running) { again = true; return running; } clearTimeout(timer); if (!navigator.onLine) return tell('off', NOLINE); tell('busy');
    running = (async () => { try { await load(); if (!cloud.me) { const me = await cloud.resume(); if (me && me.id !== S.owner) await cloud.leave(); if (me?.id !== S.owner) return tell('again'); } const { missing } = await syncOnce({ state: S, local, remote: cloud.remote, keep }); for (const id of Object.keys(S.hide ?? {})) { if (!desk.homes().some((h) => h.id === id && h.page?.at)) await cloud.hide(id); delete S.hide[id]; await keep(); } if (!swept) { swept = true; await cloud.remote.sweep(named(S)); } tell('saved', missing ? `${missing} photo${missing === 1 ? ' hasn’t' : 's haven’t'} arrived from your other device yet` : ''); } catch (e) { const out = e?.status === 401 || /jwt|PGRST30|sign in first/i.test(`${e?.code} ${e?.message}`) || (cloud && !(await cloud.resume().catch(() => true))); tell(out ? 'again' : 'off', explain(e) || NOLINE); } })();
    await running; running = null; if (again) { again = false; soon(500); }
  }
  addEventListener('online', () => S && soon(300)); document.addEventListener('visibilitychange', () => { if (S) document.hidden ? round() : soon(300); }); setInterval(() => { if (S && !document.hidden) soon(0); }, 45000);

  // ---- The line under the page's title
  const line = el('p', { class: 'sync' }), tell = (s, more = '') => { state = s; said = more; paint(); };
  const paint = () => line.replaceChildren(...(!ready || state === 'leaving' ? [] : !S ? [el('button', { type: 'button', class: 'linkish', onclick: () => signIn() }, 'Sign in to open your homes on any device')] : state === 'again' ? [el('button', { type: 'button', class: 'linkish', onclick: () => signIn() }, 'Sign in again to keep saving to your account')] : [state === 'busy' ? 'Saving to your account' : state === 'off' ? `Not in your account yet. ${said}` : `Saved to your account${said ? `. ${said}` : ''}`]));

  /** Newest tab wins. Two tabs with their own copy of the homes would undo each other's work. */
  let held = false; const hold = () => { if (held) return; held = true; navigator.locks?.request(KEEP, { steal: true }, () => new Promise(() => {})).catch(() => { lost = true; desk.flush(); const d = modal('Open in another tab', el('p', {}, 'Your homes are open in a newer tab. Work in one tab at a time, so nothing gets mixed up.'), el('div', { class: 'acts' }, btn('Use this one instead', () => location.reload()))); d.addEventListener('close', () => location.reload()); }); };
  async function begin(me) { S ??= await store.get('set', 'sync').catch(() => null) ?? newState(me.id); S.owner = me.id; S.email = me.email; await keep(); hold(); tell('busy'); await round(); }
  async function empty() { tell('leaving'); S = null; store.watch(() => {}); await running?.catch(() => {}); await store.clear(); await store.put('set', 'seen', 1); desk.setBrand({}); try { sessionStorage.clear(); } catch {} location.reload(); }

  // ---- Dialogs
  const input = (label, props) => { const i = el('input', { required: true, ...props }); return [i, el('label', { class: 'w' }, label, i)]; };
  /** A form that says what went wrong and can't be sent twice. */
  function ask(title, before, fields, go, run, ...after) { const note = el('p', { class: 'warn', role: 'alert' }), b = el('button', { class: 'btn' }, go), d = modal(title, ...before, el('form', { class: 'form', onsubmit: async (e) => { e.preventDefault(); b.disabled = true; note.textContent = ''; try { await load(); await run(d); } catch (x) { note.textContent = explain(x) || 'No connection right now.'; } b.disabled = false; } }, ...fields, el('div', { class: 'acts w' }, b), note), ...after); return d; }
  async function entered(d, me) {
    const was = await store.get('set', 'sync').catch(() => null);
    if (was?.owner && was.owner !== me.id) { await cloud.leave(); d.close(); return void modal('Another account’s homes are here', el('p', {}, `This device still holds the homes of ${was.email}. Sign in with that email, or take those homes off this device first.`), el('div', { class: 'acts' }, btn('Save a copy', desk.backup, true), btn('Take them off this device', empty, true))); }
    d.close(); await begin(me); toast(state === 'saved' ? 'You’re signed in' : 'Signed in. Your homes will be saved when the connection is back.'); desk.render();
  }
  const mailField = (v = '') => input('Email', { type: 'email', autocomplete: 'username', value: v, maxLength: 200 }), local_ = () => desk.homes().filter((h) => !h.sample).length;
  function signIn(v = S?.email ?? '') {
    const [mail, m] = mailField(v), [pass, p] = input('Password', { type: 'password', autocomplete: 'current-password' });
    const d = ask('Sign in', [S ? '' : el('p', {}, local_() ? 'The homes on this device will be added to your account.' : 'Your homes will show up here and stay up to date.')], [m, p], 'Sign in', async (d) => entered(d, await cloud.enter(mail.value.trim(), pass.value)), el('div', { class: 'acts' }, CFG.signup && !S ? el('button', { type: 'button', class: 'linkish', onclick: () => { d.close(); join(mail.value); } }, 'Create an account') : '', CFG.mail ? el('button', { type: 'button', class: 'linkish', onclick: () => { d.close(); forgot(mail.value); } }, 'Forgot your password?') : ''));
  }
  const KEPT = () => el('p', { class: 'small' }, 'Your account keeps your homes, photos, visitors, offers and showings. Other realtors can’t see them. The people who run this website’s database could. Buyers see only what you put on a home’s own page. You can delete everything at any time.');
  function join(v = '') {
    const [mail, m] = mailField(v), [pass, p] = input(`Password, at least ${MIN} characters`, { type: 'password', autocomplete: 'new-password', minLength: MIN });
    ask('Create an account', [el('p', {}, local_() ? 'The homes on this device will be added to your account, and you can open them on any device.' : 'Open your homes on any device, and give each one a link for buyers.')], [m, p], 'Create account', async (d) => { const me = await cloud.join(mail.value.trim(), pass.value); if (me) return entered(d, me); d.close(); code(mail.value.trim(), 'signup', entered); }, KEPT());
  }
  function code(mail, type, then) { const [c, f] = input('Code from the email', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 10 }); ask('Check your email', [el('p', {}, `If ${mail} can be used here, a code is on its way.`)], [f], 'Continue', async (d) => then(d, await cloud.confirm(mail, c.value.trim(), type))); }
  function forgot(v = '') { const [mail, m] = mailField(v); ask('Forgot your password?', [el('p', {}, 'We’ll email you a code.')], [m], 'Send the code', async (d) => { await cloud.forgot(mail.value.trim()); d.close(); code(mail.value.trim(), 'recovery', async (x, me) => { x.close(); const [pass, p] = input(`New password, at least ${MIN} characters`, { type: 'password', autocomplete: 'new-password', minLength: MIN }); ask('Choose a new password', [], [p], 'Save', async (y) => { await cloud.newPassword(pass.value); await entered(y, me); }); }); }); }
  async function signOut() {
    desk.flush(); await round(); if (state !== 'saved' || behind(S, local)) return void modal('Some changes aren’t in your account yet', el('p', {}, `${said || 'They’re still on their way.'} Signing out takes the homes off this device, so those changes would be lost.`), el('div', { class: 'acts' }, btn('Save a copy', desk.backup, true), btn('Sign out anyway', async () => { await cloud.leave(); await empty(); }, true)));
    await cloud.leave(); await empty();
  }
  function erase() { const word = el('input', { required: true, autocomplete: 'off', autocapitalize: 'off' }); ask('Delete your account', [el('p', {}, 'This removes your homes, photos, visitors, offers and every home’s page, from your account and from this device. It can’t be undone.')], [el('label', { class: 'w' }, 'Type delete to go ahead', word)], 'Delete everything', async () => { if (word.value.trim().toLowerCase() !== 'delete') { word.value = ''; word.focus(); return; } const was = S; tell('leaving'); S = null; await running?.catch(() => {}); try { await cloud.erase(); } catch (e) { S = was; tell('off'); throw e; } await empty(); }, el('div', { class: 'acts' }, btn('Save a copy first', desk.backup, true))); }
  /** For the "Your details" dialog. */
  const panel = (close) => (!ready ? null : S ? [el('h3', {}, 'Your account'), el('p', {}, S.email), el('div', { class: 'acts' }, state === 'again' ? btn('Sign in again', () => { close(); signIn(); }) : btn('Sign out', () => { close(); signOut(); }, true), state === 'again' ? '' : el('button', { type: 'button', class: 'linkish', onclick: () => { close(); erase(); } }, 'Delete my account'))] : [el('h3', {}, 'Your account'), el('p', {}, 'Open your homes on any device, and give each one a link for buyers.'), el('div', { class: 'acts' }, btn('Sign in', () => { close(); signIn(); }))]);

  // ---- A home's own web page
  const link = (h) => `${new URL(`${desk.base}h/`, document.baseURI).href.split(/[?#]/)[0]}?${linkEnd(h, h.page.code)}`, isOurs = (h) => h.page?.code && String(h.link ?? '').endsWith(h.page.code);
  const stale = (h) => !!h.page?.at && h.page.mark !== publicMark(h, desk.brand(), desk.color());
  let working = false;
  async function show(h) {
    if (working) return; working = true; toast(h.page?.at ? 'Updating the page' : 'Making the page'); const first = !h.page?.at;
    try { const mark = publicMark(h, desk.brand(), desk.color()), code = await cloud.show(structuredClone(h), desk.brand(), desk.color(), desk.picture, desk.furnished); h.page = { code, mark, at: new Date().toISOString() }; if (S.hide) delete S.hide[h.id]; if (!h.link || isOurs(h)) h.link = link(h); await store.put('homes', h.id, h); desk.render(); toast(first ? 'The link is ready' : 'The page is up to date'); } catch (e) { toast(explain(e)); } finally { working = false; }
  }
  async function hide(h) { if (working) return; working = true; try { await cloud.hide(h.id); const was = isOurs(h); h.page = { code: h.page.code, at: '' }; if (was) h.link = ''; await store.put('homes', h.id, h); desk.render(); toast('The page is down. Photos can take up to an hour to disappear everywhere.', () => show(h)); } catch (e) { toast(explain(e)); } finally { working = false; } }
  const send = async (h) => { const url = link(h); if (navigator.share) { try { await navigator.share({ title: h.address || 'A home to walk through', url }); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(url, 'Link copied'); };
  function share(h) {
    if (!ready || !h.photos.length) return null; const live = h.page?.at, old = stale(h), on = S && state !== 'again';
    return el('section', { class: 'linkbox' }, el('div', {}, el('h2', {}, live ? 'This home has its own link' : 'Give this home its own link'), live ? el('p', {}, el('a', { href: link(h), target: '_blank', rel: 'noopener' }, link(h).replace(/^https?:\/\//, ''))) : '', el('p', { class: 'small' }, old ? 'You’ve changed something since. Buyers still see the page as it was.' : 'Anyone with the link sees the photos, the facts, your listing words and how to reach you. Visitors, offers and what’s owed never go on it.')),
      el('div', { class: 'acts' }, !on ? btn('Sign in to make a link', () => signIn()) : live ? [old ? btn('Update the page', () => show(h)) : '', btn('Send the link', () => send(h), old), btn('Take it down', () => hide(h), true)] : btn('Make the link', () => show(h))));
  }

  return { line: () => { paint(); return line; }, panel, share, stale: (h) => ready && !!S && stale(h), get on() { return !!S; },
    /** Whether the account holds a copy, so losing this device's own isn't a worry. Also before it has loaded. */
    get safe() { if (S) return state !== 'again'; try { return ready && !!localStorage.getItem(KEEP); } catch { return false; } },
    /** After the homes are loaded: picks up where this device left off. */
    async start() {
      if (!ready) return; paint(); const was = await store.get('set', 'sync').catch(() => null); if (was?.owner) { S = was; hold(); return round(); } // at once, so nothing changed while the account loads goes unnoticed
      let held = null; try { held = localStorage.getItem(KEEP); } catch {} if (!held) return; try { await load(); const me = await cloud.resume(); if (me) await begin(me); } catch { /* not reachable: the line still offers to sign in */ }
    } };
}
