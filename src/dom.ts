export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Small DOM helper. Text always goes in as text, never as markup. */
export function h(tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string | null)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') e.className = String(v);
    else e.setAttribute(k, String(v));
  }
  e.append(...kids.filter((x): x is Node | string => x !== null));
  return e;
}
