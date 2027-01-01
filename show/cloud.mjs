// Where accounts live. The live address and key are in cloud.json; both are public by design. NINO_URL and NINO_KEY point a build at a test copy instead.
import { readFileSync } from 'node:fs';
const o = JSON.parse(readFileSync(new URL('cloud.json', import.meta.url)));
export const cloud = process.env.NINO_URL ? { url: process.env.NINO_URL, key: process.env.NINO_KEY, signup: true, mail: process.env.NINO_MAIL === '1' } : o;
