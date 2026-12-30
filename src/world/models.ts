/// <reference types="vite/client" />
/** Reads a model from public/models. Built sites carry them as JSON; see vite.config.ts. */
export async function modelBytes(name: string): Promise<ArrayBuffer> {
  const res = await fetch(`./models/${name}.${import.meta.env.DEV ? 'glb' : 'json'}`);
  if (!res.ok) throw new Error(`model ${name}: ${res.status}`);
  if (import.meta.env.DEV) return res.arrayBuffer();
  const text = atob(((await res.json()) as { glb: string }).glb), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}
