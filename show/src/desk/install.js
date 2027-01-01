// Putting the tools on a phone's home screen, working with no signal, and a warning where a browser may delete saved homes.
let offer = null; const heard = new Set();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; heard.forEach((f) => f()); }); addEventListener('appinstalled', () => { offer = null; heard.forEach((f) => f()); });
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// Apple's browser engine deletes what a page saved after seven days of browsing without a tap on that page, unless it promised to keep it. Apps on the home screen count their own days.
const apple = () => 'GestureEvent' in window, touch = () => navigator.maxTouchPoints > 0, how = () => (touch() ? 'tap Share, then Add to Home Screen' : 'choose File, then Add to Dock');
export async function atRisk(store) { if (!apple() || installed() || (await navigator.storage?.persisted?.().catch(() => false))) return false; return Date.now() - ((await store.get('set', 'warned').catch(() => 0)) || 0) > 30 * 864e5; }
/** Keeps the page and its tools on the device (see sw.js), so they open with no signal. */
export const offline = () => { if ('serviceWorker' in navigator && /^(https:|http:\/\/localhost)/.test(location.href)) navigator.serviceWorker.register('sw.js').catch(() => {}); };

export const warning = ({ el, btn }, backup, hide) => el('aside', { class: 'keepnote' }, el('div', {}, el('h2', {}, 'Keep your homes safe'), el('p', {}, `Browsers on Apple devices can delete what a page saved if you don’t use it for a week. To avoid that, save a copy, ${how()}, and open the copy there under Your details.`)), el('div', { class: 'acts' }, btn('Save a copy', backup), btn('Hide for a month', hide, true)));
/** The part of Your details about the home screen. */
export function homeScreen({ el, btn }) {
  const box = el('div', { class: 'homescreen' }), draw = () => { box.replaceChildren(...(installed() ? [] : offer ? [el('h3', {}, 'On your home screen'), el('p', {}, 'Open the tools like an app. They also work with no signal, such as in a basement.'), el('div', { class: 'acts' }, btn('Add to home screen', async () => { const o = offer; offer = null; o.prompt(); await o.userChoice.catch(() => {}); draw(); }, true))] : apple() ? [el('h3', {}, touch() ? 'On your home screen' : 'In your Dock'), el('p', {}, `To open the tools like an app, ${how()}. Save a copy first, because your homes may not move by themselves.`)] : [])); };
  heard.add(draw); draw(); return { box, stop: () => heard.delete(draw) };
}
