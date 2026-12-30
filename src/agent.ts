import { h } from './dom';

/** Whose site this is. Edit public/agent.json to change it; nothing else needs touching. */
export interface Agent {
  /** true shows the "Make it yours" preview and never sends anything */
  demo: boolean;
  name: string; title: string; brokerage: string; phone: string; email: string; color: string;
  /** address of a square photo */
  photo: string;
  /** optional address that receives inquiries as JSON; without it the visitor's email app opens */
  leads: string;
}
export interface Lead { home: string; name: string; contact: string; want: string; message: string; activity: string[] }

/** Shown inside a realtor's own site. That site has the header and contact form, so this page leaves them out. */
/** Is the page around this one the same website? Only that page is told what a visitor looked at. */
export const sameSite = (() => { try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; } })();
export const embedded = (() => { if (new URLSearchParams(location.search).has('embed')) return true; try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; } })();

const KEY = 'living-neighborhood-agent';
const BLANK: Agent = { demo: false, name: '', title: '', brokerage: '', phone: '', email: '', color: '#0b6b4f', photo: '', leads: '' };
export let agent: Agent = BLANK;
const watchers: (() => void)[] = [];
export const onAgent = (f: () => void) => watchers.push(f);

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const luminance = (c: number[]) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Darkens a brand color until white text on it is easy to read. */
export function readable(color: string): string {
  let c = /^#[0-9a-f]{6}$/i.test(color) ? rgb(color) : rgb(BLANK.color);
  while (1.05 / (luminance(c) + 0.05) < 4.6) c = c.map((v) => v * 0.94);
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
const dim = (c: string) => `#${rgb(c).map((v) => Math.round(v * 0.8).toString(16).padStart(2, '0')).join('')}`;

export function setAgent(a: Partial<Agent>, keep = false) {
  agent = { ...agent, ...a };
  const c = readable(agent.color), s = document.documentElement.style;
  s.setProperty('--sign', c); s.setProperty('--sign-dark', dim(c));
  if (keep) try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage can be off */ }
  watchers.forEach((f) => f());
}
export async function loadAgent() {
  let a: Partial<Agent> = {};
  try { const r = await fetch('./agent.json'); if (r.ok) a = (await r.json()) as Partial<Agent>; } catch { /* the site still works without it */ }
  if (a.demo) try { a = { ...a, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Agent>) }; } catch { /* start fresh */ }
  setAgent(a);
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
export const face = () => (agent.photo ? h('img', { class: 'face', src: agent.photo, alt: `Photo of ${agent.name}` }) : h('span', { class: 'face', 'aria-hidden': 'true' }, initials(agent.name) || '?'));

/** The agent's card. It appears under the homes and on every listing. */
export function agentCard(ask: () => void): HTMLElement {
  if (embedded) return h('div', { class: 'agent-ask' }, h('button', { class: 'btn main', onclick: ask }, 'Contact the agent'));
  return h('section', { class: 'agent' }, face(), h('div', {}, h('b', {}, agent.name), h('span', {}, [agent.title, agent.brokerage].filter(Boolean).join(', '))),
    h('div', { class: 'two' }, h('button', { class: 'btn main', onclick: ask }, 'Contact'), agent.phone ? h('a', { class: 'btn', href: `tel:${agent.phone.replace(/[^+\d]/g, '')}` }, 'Call') : agent.demo ? h('button', { class: 'btn', onclick: openStudio }, 'Make it yours') : null));
}

function dialog(title: string, ...kids: (Node | null)[]): HTMLDialogElement {
  const d = h('dialog', { 'aria-label': title }, h('div', { class: 'top' }, h('h2', { tabindex: -1, autofocus: '' }, title), h('button', { class: 'close', 'aria-label': 'Close', onclick: () => d.close() }, '×')), ...kids) as HTMLDialogElement;
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
const field = (label: string, name: string, props: Record<string, unknown> = {}) => h('label', {}, label, h('input', { name, ...props }));
const read = (f: HTMLFormElement) => Object.fromEntries([...new FormData(f)].filter((e): e is [string, string] => typeof e[1] === 'string'));

const COLORS: [string, string][] = [['Green', '#0b6b4f'], ['Navy', '#1d3d6b'], ['Red', '#b3262e'], ['Plum', '#6a2c5b'], ['Black', '#1c1f22'], ['Teal', '#0a6a78']];

/** Lets a realtor see the site with their own name, photo and color, right away. */
export function openStudio() {
  let photo = agent.photo; const val = (v: string, blank: string) => (v === blank ? '' : v);
  const color = h('input', { type: 'color', name: 'color', value: agent.color, 'aria-label': 'Any other color' }) as HTMLInputElement;
  const form = h('form', {}, h('p', { class: 'small' }, 'Type your details and the site changes as you go. They stay in this browser.'),
    field('Name', 'name', { value: val(agent.name, 'Your Name'), placeholder: 'Your Name', autocomplete: 'name' }), field('Brokerage', 'brokerage', { value: val(agent.brokerage, 'Your Brokerage'), placeholder: 'Your Brokerage', autocomplete: 'organization' }),
    h('div', { class: 'two' }, field('Phone', 'phone', { type: 'tel', value: agent.phone, autocomplete: 'tel' }), field('Email', 'email', { type: 'email', value: agent.email, autocomplete: 'email' })),
    h('fieldset', {}, h('legend', {}, 'Color'), h('div', { class: 'swatches' }, ...COLORS.map(([n, c]) => h('button', { type: 'button', style: `background:${c}`, 'aria-label': n, title: n, onclick: () => { color.value = c; apply(); } })), color)),
    h('label', {}, 'Photo', h('input', { type: 'file', accept: 'image/*', onchange: (e: Event) => void pickPhoto((e.target as HTMLInputElement).files?.[0]) })),
    h('div', { class: 'two' }, h('button', { class: 'btn main', type: 'submit' }, 'See my site'), h('button', { class: 'btn', type: 'button', onclick: () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } void loadAgent(); d.close(); } }, 'Start over'))) as HTMLFormElement;
  const apply = () => { const v = read(form) as Partial<Agent>; setAgent({ ...v, name: v.name?.trim() || 'Your Name', brokerage: v.brokerage?.trim() || 'Your Brokerage', photo }, true); };
  const pickPhoto = async (f?: File) => {
    if (!f) return; try { const b = await createImageBitmap(f), s = Math.min(b.width, b.height), c = document.createElement('canvas'); c.width = c.height = 192; c.getContext('2d')!.drawImage(b, (b.width - s) / 2, (b.height - s) / 3, s, s, 0, 0, 192, 192); photo = c.toDataURL('image/jpeg', 0.85); apply(); } catch { form.querySelector('.small')!.textContent = 'That photo couldn’t be opened. Try a JPEG or PNG.'; }
  };
  form.addEventListener('input', apply); form.addEventListener('submit', (e) => { e.preventDefault(); apply(); d.close(); });
  const d = dialog('Make it yours', form);
}

const WANTS = ['See it in person', 'A video call tour', 'Ask a question'];
/** The contact form. In the demo it shows the realtor what would arrive, and sends nothing. */
export function openContact(home: string, activity: string[], start = '') {
  // Off until the visitor ticks it, with the exact lines on show
  const box = h('input', { type: 'checkbox', name: 'share' }) as HTMLInputElement, lines = h('ul', { class: 'share' }, ...activity.map((a) => h('li', {}, a)));
  const share = activity.length ? h('div', {}, h('label', { class: 'tick' }, box, `Also share what I looked at with ${agent.demo ? 'the agent' : agent.name}`), h('details', {}, h('summary', {}, 'See what that includes'), lines)) : null;
  const status = h('p', { class: 'small', role: 'status' });
  const form = h('form', {}, h('p', { class: 'small' }, home),
    h('fieldset', {}, h('legend', {}, 'What would you like?'), h('div', { class: 'choices' }, ...WANTS.map((w, i) => h('label', {}, h('input', { type: 'radio', name: 'want', value: w, ...(i === (start ? 2 : 0) ? { checked: '' } : {}) }), w)))),
    field('Your name', 'name', { required: '', autocomplete: 'name' }), field('Phone or email', 'contact', { required: '' }), h('label', {}, 'Message', h('textarea', { name: 'message', rows: 3 }, start)),
    ...(share ? [share] : []), status, h('button', { class: 'btn main', type: 'submit' }, 'Send')) as HTMLFormElement;
  const d = dialog(`Contact ${agent.demo && agent.name === 'Your Name' ? 'the agent' : agent.name}`, form);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const v = read(form), lead: Lead = { home, name: v.name ?? '', contact: v.contact ?? '', want: v.want ?? '', message: v.message ?? '', activity: box.checked ? activity : [] };
    if (agent.demo) return form.replaceWith(preview(lead, () => d.close()));
    const done = () => form.replaceWith(h('p', {}, `Sent. ${agent.name} will get back to you.`));
    if (agent.leads) { status.textContent = 'Sending…'; fetch(agent.leads, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lead) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); done(); }).catch(() => (status.textContent = `That didn’t send. Please try again${agent.phone ? ` or call ${agent.phone}` : ''}.`)); return; }
    location.href = `mailto:${agent.email}?subject=${encodeURIComponent(`${lead.want}: ${home}`)}&body=${encodeURIComponent(leadText(lead))}`; status.textContent = 'Your email app should open with the message ready to send.';
  });
}
export const leadText = (l: Lead) => [`${l.name} (${l.contact})`, `Wants: ${l.want}`, `Home: ${l.home}`, l.message, ...(l.activity.length ? ['They chose to share what they looked at:', ...l.activity.map((a) => `- ${a}`)] : [])].filter(Boolean).join('\n');
const preview = (l: Lead, close: () => void) => h('div', { class: 'lead' }, h('p', {}, 'This is a demo, so nothing was sent. On your site, this would reach you right away:'),
  h('dl', {}, ...([['From', `${l.name}, ${l.contact}`], ['Wants', l.want], ['Home', l.home], ['Message', l.message], ['Chose to share', l.activity.join('\n')]] as const).filter(([, x]) => x).map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x)))), h('button', { class: 'btn main', onclick: close }, 'Done'));
