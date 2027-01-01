// Tries to break the privacy rules on a test copy: as a stranger, and as a second realtor. Start one with `npx supabase start`, then `node supabase/check.mjs`.
// It makes accounts and deletes them again, so it refuses to run against anything but this computer.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
const url = process.env.NINO_URL ?? 'http://127.0.0.1:54321', key = process.env.NINO_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'; // the test copy's key is the same on every computer
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw Error('Only for a test copy on this computer');
let bad = 0, n = 0; const ok = (what, pass, got) => { n++; if (!pass) { bad++; console.log(`FAIL ${what}`, got ?? ''); } };
const left = (q) => execFileSync('docker', ['exec', 'supabase_db_nino', 'psql', '-U', 'postgres', '-tAc', q]).toString().trim(); // looks behind the rules
const client = () => createClient(url, key, { auth: { persistSession: false } });
const person = async (who) => { const c = client(), { data, error } = await c.auth.signUp({ email: `${who}-${Date.now()}@example.com`, password: 'long-enough-password' }); if (error) throw error; return { c, id: data.user.id, jwt: data.session.access_token }; };
left(`delete from private.invited`); ok('someone who isn’t invited gets no account', await person('eve').then(() => false, () => true)); left(`insert into private.invited values ('*')`);
const a = await person('ann'), b = await person('bob'), x = client(), jpg = new Blob([new Uint8Array([255, 216, 255, 224, 0, 16])], { type: 'image/jpeg' });
const put = (c, kind, id, data, was = 0) => c.rpc('put_item', { p_kind: kind, p_id: id, p_data: data, p_was: was }).then(({ data: d, error }) => ({ ...d?.[0], error }));
const secret = { address: '1 Test St', visitors: [{ name: 'SECRETNAME', contact: '5550100' }], offers: [{ price: '1' }] };

// Saving
let r = await put(a.c, 'home', 'h1', secret); ok('a realtor saves a home', r.saved && r.rev === 1, r);
r = await put(a.c, 'home', 'h1', { address: 'older' }, 0); ok('a stale save changes nothing and returns the newest', r.saved === false && r.rev === 1 && r.data.address === '1 Test St', r);
r = await put(a.c, 'home', 'h1', secret, 1); ok('a fresh save goes through', r.saved && r.rev === 2, r);
const race = await Promise.all(Array.from({ length: 8 }, (_, i) => put(a.c, 'home', 'h1', { ...secret, i }, 2))); ok('of eight saves at once, one wins', race.filter((q) => q.saved).length === 1, race);
const many = await Promise.all(Array.from({ length: 12 }, (_, i) => put(a.c, 'pic', `p${i}`, { v: 'x' }))); ok('every save gets its own number, in order', new Set(many.map((q) => q.rev)).size === 12 && Math.max(...many.map((q) => q.rev)) === 15, many.map((q) => q.rev));
for (const [k, id] of [['evil', 'a'], ['home', '../x'], ['home', '']]) ok(`refuses ${k}/${id}`, (await put(a.c, k, id, {})).error);
ok('refuses a huge item', (await put(a.c, 'home', 'big', { t: Array.from({ length: 300000 }, () => Math.random().toString(36)).join('') })).error);

// Reading someone else's work
for (const [who, c] of [['a stranger', x], ['another realtor', b.c]]) {
  for (const t of ['items', 'pages', 'desks']) { const q = await c.from(t).select('*'); ok(`${who} sees no ${t}`, q.error || q.data.length === 0, q.data); }
  ok(`${who} can't write items directly`, (await c.from('items').insert({ owner: a.id, kind: 'home', id: 'z', data: {}, rev: 99 })).error);
  await c.from('items').update({ data: {} }).eq('id', 'h1'); await c.from('items').delete().eq('id', 'h1');
}
r = await a.c.from('items').select('data').eq('id', 'h1').single(); ok('the home is untouched', r.data?.data.visitors?.[0].name === 'SECRETNAME', r);
ok('a stranger can’t save', (await put(x, 'home', 'h1', {})).error); r = await put(b.c, 'home', 'h1', { mine: 1 }); ok('the same id in two accounts stays apart', r.saved && r.rev === 1, r);
ok('a realtor can’t write around put_item', (await a.c.from('items').update({ rev: 1 }).eq('id', 'h1')).error);

// A home's page
const page = { address: '1 Test St', town: '', price: '1', beds: '', baths: '', sqft: '', year: '', kind: 'House', status: 'For sale', features: '', open: '', tax: '', hoa: '', listing: '', agent: { name: 'Ann', firm: '', phone: '', email: '', color: '#123456' }, schools: [{ name: 'Oak School', miles: 0.4 }], trips: [{ to: 'O’Hare', mins: 25, how: 'driving' }], rooms: [{ id: 'r', name: 'Hall', pic: 'x-1', w: 3, h: 2, doors: [{ x: 0.5, y: 0.5, to: 'r', say: '' }] }] };
r = await a.c.from('pages').insert({ home: 'h1', data: page }).select('code').single(); const code = r.data?.code; ok('a realtor shares a home', /^[0-9a-f]{20}$/.test(code), r);
for (const [what, d] of [['visitors', { ...page, visitors: [] }], ['what is owed', { ...page, owed: '5' }], ['a field nobody knows', { ...page, later: 1 }], ['visitors hidden in a room', { ...page, rooms: [{ ...page.rooms[0], visitors: 1 }] }], ['something hidden in a doorway', { ...page, rooms: [{ ...page.rooms[0], doors: [{ x: 1, y: 1, to: 'r', say: '', who: 'x' }] }] }], ['something hidden in the agent', { ...page, agent: { ...page.agent, clients: 'x' } }], ['a list where words belong', { ...page, address: ['x'] }], ['an object as a name', { ...page, agent: { ...page.agent, name: { a: 1 } } }], ['something hidden in a school', { ...page, schools: [{ name: 'x', miles: 1, on: false }] }], ['something nested in a trip', { ...page, trips: [{ to: { who: 'x' }, mins: 1, how: 'x' }] }], ['schools that are a word', { ...page, schools: 'SECRET' }], ['no rooms', { ...page, rooms: 'x' }], ['nothing at all', []], ['a room that is a word', { ...page, rooms: ['SECRET'] }], ['doorways that are a word', { ...page, rooms: [{ ...page.rooms[0], doors: 'SECRET' }] }]]) ok(`a page with ${what} is refused`, (await a.c.from('pages').update({ data: d }).eq('home', 'h1')).error);
r = await x.rpc('open_home', { p_code: code }); ok('a buyer opens it with the code', r.data?.address === '1 Test St', r); ok('and gets nothing private', !/SECRET|visitors|offers|owner/.test(JSON.stringify(r.data)));
for (const c of ['', '%', code.slice(0, 19), code.toUpperCase() + ' ', '00000000000000000000']) ok(`the code “${c}” opens nothing`, (await x.rpc('open_home', { p_code: c })).data === null);
ok('another realtor can’t change it', !(await b.c.from('pages').update({ data: null }).eq('code', code).select()).data?.length); ok('or remove it', !(await b.c.from('pages').delete().eq('code', code).select()).data?.length);
ok('nobody picks a code', (await b.c.from('pages').insert({ home: 'q', data: page, code: 'a'.repeat(20) })).error); ok('or signs as someone else', (await b.c.from('pages').insert({ home: 'q', data: page, owner: a.id })).error);

// Photos
const up = (c, bucket, name, body = jpg) => c.storage.from(bucket).upload(name, body, { contentType: body.type });
ok('a realtor stores a photo', !(await up(a.c, 'photos', `${a.id}/p1-1`)).error); ok('not in someone else’s folder', (await up(b.c, 'photos', `${a.id}/p2-1`)).error); ok('a stranger stores none', (await up(x, 'photos', `${a.id}/p3-1`)).error);
for (const [who, c] of [['a stranger', x], ['another realtor', b.c]]) { ok(`${who} can’t open a private photo`, (await c.storage.from('photos').download(`${a.id}/p1-1`)).error); ok(`${who} can’t make a link to it`, (await c.storage.from('photos').createSignedUrl(`${a.id}/p1-1`, 60)).error); ok(`${who} can’t list them`, !(await c.storage.from('photos').list(a.id)).data?.length); await c.storage.from('photos').remove([`${a.id}/p1-1`]); }
ok('the photo is still there', !(await a.c.storage.from('photos').download(`${a.id}/p1-1`)).error); ok('private photos have no public address', (await fetch(`${url}/storage/v1/object/public/photos/${a.id}/p1-1`)).status >= 400);
ok('a shared photo goes up', !(await up(a.c, 'homes', `${code}/x-1`)).error); ok('a buyer sees it', (await fetch(`${url}/storage/v1/object/public/homes/${code}/x-1`)).status === 200);
ok('another realtor adds none to that page', (await up(b.c, 'homes', `${code}/x-2`)).error); ok('nobody lists shared photos', !(await x.storage.from('homes').list(code)).data?.length && !(await b.c.storage.from('homes').list('')).data?.length);
await b.c.storage.from('homes').remove([`${code}/x-1`]); ok('and removes none', !(await a.c.storage.from('homes').list(code)).error && (await a.c.storage.from('homes').list(code)).data.length === 1);
ok('only pictures', (await up(a.c, 'homes', `${code}/x-3`, new Blob(['<script>'], { type: 'text/html' }))).error); ok('no drawings that can hold scripts', (await up(a.c, 'photos', `${a.id}/s-1`, new Blob(['<svg/>'], { type: 'image/svg+xml' }))).error);

// Functions meant only for the database
ok('the list of invited people isn’t reachable', (await a.c.schema('private').from('invited').select('*')).error);
for (const [f, args] of [['has_room', {}], ['my_page', { p_code: code }]]) ok(`${f} isn’t reachable`, (await a.c.rpc(f, args)).error);
ok('a stranger deletes nobody', (await x.rpc('delete_me')).error);

// Stopping and leaving
await a.c.from('pages').update({ data: null }).eq('home', 'h1'); ok('a stopped page shows nothing', (await x.rpc('open_home', { p_code: code })).data === null);
ok('leaving waits for the photos', (await a.c.rpc('delete_me')).error);
await a.c.storage.from('homes').remove([`${code}/x-1`]); await a.c.storage.from('photos').remove([`${a.id}/p1-1`]); r = await a.c.rpc('delete_me'); ok('then the account goes', !r.error, r.error);
ok('and nothing of it stays', left(`select (select count(*) from public.items where owner='${a.id}') + (select count(*) from public.pages where owner='${a.id}') + (select count(*) from public.desks where owner='${a.id}') + (select count(*) from auth.users where id='${a.id}') + (select count(*) from storage.objects where owner_id='${a.id}')`) === '0');
ok('the other realtor keeps theirs', (await b.c.from('items').select('id')).data?.length === 1); await b.c.rpc('delete_me');
console.log(bad ? `${bad} of ${n} checks failed` : `All ${n} checks passed`); process.exit(bad ? 1 : 0);
