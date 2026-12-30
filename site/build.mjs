import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
const out = 'dist-site';
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
cpSync('dist', `${out}/explore`, { recursive: true });
writeFileSync(`${out}/index.html`, '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Preview in progress</title><p>This preview is being built. <a href="explore/">Open the 3D neighborhood</a></p></html>');
