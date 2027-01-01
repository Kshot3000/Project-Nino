// The page behind a home's link: h/?14-oak-street-<code>. It asks the database for the one home with that code and shows the same page as the file a realtor can send.
// This address is shared with the realtor tools, so nothing a stranger saved may run here: readPublic() checks every field, share.js writes words as words, and the page's own policy (show/build.mjs) refuses any script but this one.
import { createFlatWalk } from './desk/flat-walk.js';
import { startBuyer } from './desk/buyer.js';
import { startWalk } from './desk/page.js';
import { homeParts } from './desk/share.js';
import { codeIn, readPublic } from './desk/public.js';
const { url, key } = __CLOUD__, say = (title, text) => { document.title = title; document.body.replaceChildren(Object.assign(document.createElement('main'), { className: 'plain' })); document.body.firstChild.append(Object.assign(document.createElement('h1'), { textContent: title }), Object.assign(document.createElement('p'), { textContent: text })); };

(async () => {
  const code = codeIn(location.search); if (!code || !url) return say('This link isn’t complete', 'Ask the person who sent it to send it again.');
  let o; try { const r = await fetch(`${url}/rest/v1/rpc/open_home`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ p_code: code }) }); if (!r.ok) throw Error(r.status); o = await r.json(); } catch { say('This home couldn’t be opened', 'Check your connection and try again.'); const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Try again' }); b.onclick = () => location.reload(); return void document.body.firstChild.append(b); }
  const d = readPublic(o, `${url}/storage/v1/object/public/homes/${code}/`); if (!d) return say('This home isn’t being shown any more', 'Ask the realtor who sent the link what else they have.');
  const p = homeParts(d.home, d.rooms, d.agent, d.color); document.title = p.title; document.head.append(Object.assign(document.createElement('style'), { textContent: p.css })); document.body.innerHTML = p.body;
  startWalk(createFlatWalk, d.rooms); startBuyer(p.buyer);
})();
