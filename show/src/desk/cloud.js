// The account itself: signing in, and the calls that sync.js and a home's web page need. Loaded only once a realtor signs in, so nobody else downloads it.
// The address and key in show/cloud.json are made to be public. What keeps people's work apart are the rules in supabase/migrations.
import { createClient } from '@supabase/supabase-js';
import { codeIn, linkEnd, publicHome } from './public.js';
import { shrink, uid } from './store.js';
export const KEEP = 'nino-account';
/** An error whose message is fit to show. */
const Plain = class extends Error {}, must = ({ data, error }) => { if (error) throw error; return data; };
const mark = async (blob) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
const gone = (e) => e?.status === 404 || e?.statusCode === '404' || /not.?found/i.test(e?.message ?? ''), there = (e) => e?.statusCode === '409' || /exists/i.test(e?.message ?? '');
/** What to tell the realtor when something about the account goes wrong. */
export function explain(e) {
  const c = e?.code ?? '', m = String(e?.message ?? ''); if (e instanceof Plain) return m;
  if (c === 'invalid_credentials') return 'That email and password don’t match.'; if (c === 'user_already_exists' || c === 'email_exists') return 'There is already an account with this email. Sign in instead.';
  if (c === 'weak_password') return 'Choose a longer password, at least 10 characters.'; if (c === 'email_address_invalid' || c === 'validation_failed') return 'Check the email address.'; if (c === 'otp_expired') return 'That code is wrong or too old.'; if (c === 'same_password') return 'Choose a password you haven’t used here before.';
  if (c === 'signup_disabled' || /not on the list|saving new user/i.test(m)) return 'This email isn’t on the list yet. Ask the person who gave you this page to add it.'; if (/rate_limit|too_many/.test(c) || e?.status === 429) return 'Too many tries. Wait a few minutes.';
  if (c === '54000' || /quota|exceeded/i.test(m)) return 'The account is full.'; if (!navigator.onLine || /fetch|network|load failed/i.test(m)) return 'No connection right now. Your work is safe on this device.'; return 'Something went wrong. Your work is safe on this device.';
}

export function connect({ url, key }) {
  // sessions never come from a link: a link could sign someone into a stranger's account, and their homes would end up there
  const sb = createClient(url, key, { auth: { storageKey: KEEP, detectSessionInUrl: false } }), photos = sb.storage.from('photos'), shown = sb.storage.from('homes'); let me = null; const path = (id, v) => `${me.id}/${id}-${v}`;
  const everything = async (box, folder) => { const all = []; for (;;) { const got = must(await box.list(folder, { limit: 1000, offset: all.length })); all.push(...got.map((f) => `${folder}/${f.name}`)); if (got.length < 1000) return all; } }, drop = async (box, names) => { for (let i = 0; i < names.length; i += 500) must(await box.remove(names.slice(i, i + 500))); };
  const pages = () => sb.from('pages'), row = async (home) => must(await pages().select('code').eq('home', home).maybeSingle());
  return {
    get me() { return me; },
    /** Who is signed in here, from what the browser kept. Works without a connection. */
    async resume() { const { data, error } = await sb.auth.getSession(); if (error && (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500)) throw error; me = data.session?.user ?? null; return me; },
    onchange: (fn) => sb.auth.onAuthStateChange((what, s) => { me = s?.user ?? null; fn(what); }),
    async enter(email, password) { me = must(await sb.auth.signInWithPassword({ email, password })).user; return me; },
    /** Returns the new person, or null when a code was emailed first. */
    async join(email, password) { const d = must(await sb.auth.signUp({ email, password })); if (!d.session && d.user && !d.user.identities?.length) throw new Plain('There is already an account with this email. Sign in instead.'); me = d.session?.user ?? null; return me; },
    async confirm(email, token, type) { me = must(await sb.auth.verifyOtp({ email, token, type })).user; return me; },
    forgot: async (email) => void must(await sb.auth.resetPasswordForEmail(email)),
    newPassword: async (password) => void must(await sb.auth.updateUser({ password })),
    async leave() { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); me = null; },
    /** Removes the account, with every photo and page in it. */
    async erase() { for (const { code } of must(await pages().select('code'))) await drop(shown, await everything(shown, code)); await drop(photos, await everything(photos, me.id)); must(await sb.rpc('delete_me')); localStorage.removeItem(KEEP); /* nobody left to sign out */ me = null; },

    remote: {
      async pull(since) { const all = []; for (;;) { const got = must(await sb.from('items').select('kind,id,data,rev').gt('rev', all.at(-1)?.rev ?? since).order('rev').limit(200)); all.push(...got); if (got.length < 200) return all; } },
      async put(kind, id, data, was) { return must(await sb.rpc('put_item', { p_kind: kind, p_id: id, p_data: data, p_was: was }))[0]; },
      mark, salt: () => uid().slice(0, 6), async upload(id, v, blob) { const { error } = await photos.upload(path(id, v), blob, { contentType: blob.type, cacheControl: '31536000' }); if (error && !there(error)) throw error; },
      async download(id, v) { const { data, error } = await photos.download(path(id, v)); if (error) { if (gone(error) || error.originalError?.status === 400) return null; throw error; } return data; },
      async remove(id, v) { await photos.remove([path(id, v)]); },
      /** Clears away files nothing names any more. Leaves new ones, which another device may be about to name. */
      async sweep(names, now = Date.now()) { const old = []; for (let n = 0; ; n += 1000) { const got = must(await photos.list(me.id, { limit: 1000, offset: n })); old.push(...got.filter((f) => !names.has(f.name) && now - Date.parse(f.created_at) > 36e5).map((f) => `${me.id}/${f.name}`)); if (got.length < 1000) break; } await drop(photos, old); },
    },

    /** Puts a home on its own web page, or brings that page up to date. get(photo) hands over the real picture, and furnished(photo) the one with furniture. Returns the page's code. */
    async show(h, agent, color, get, furnished) {
      let code = (await row(h.id))?.code; if (!code) { const r = await pages().insert({ home: h.id }).select('code').single(); code = r.error?.code === '23505' ? (await row(h.id)).code : must(r).code; }
      const have = new Set(await everything(shown, code)), pics = new Map();
      const names = new Set(), put = async (p, b) => { const { blob } = await shrink(b, 1600), name = `${p.id}-${await mark(blob)}`; if (!have.has(`${code}/${name}`)) { const { error } = await shown.upload(`${code}/${name}`, blob, { contentType: 'image/jpeg', cacheControl: '3600' }); if (error && !there(error)) throw error; } names.add(`${code}/${name}`); return name; };
      for (const p of h.photos) { const b = await get(p); if (!b) continue; const real = await put(p, b), extra = p.stage ? await furnished(p).catch(() => null) : null; pics.set(p.id, extra ? { pic: await put(p, extra), bare: real } : { pic: real }); } // without the furniture, the real photo is shown
      must(await pages().update({ data: publicHome(h, agent, color, pics), changed: new Date().toISOString() }).eq('home', h.id)); await drop(shown, [...have].filter((n) => !names.has(n))); return code;
    },
    /** Takes the page down. Its link stays reserved, so showing the home again brings back the same one. */
    async hide(home) { const r = await row(home); if (!r) return; must(await pages().update({ data: null, changed: new Date().toISOString() }).eq('home', home)); await drop(shown, await everything(shown, r.code)); },
  };
}
export { codeIn, linkEnd };
