import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Some hosts won't serve .glb files to every visitor, so the build ships each model as base64 inside JSON. */
function modelsAsJson(): Plugin {
  let out = '';
  return {
    name: 'models-as-json', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir, 'models'); },
    closeBundle() {
      for (const f of readdirSync(out, { recursive: true }) as string[]) {
        const path = join(out, f);
        if (f.endsWith('.glb')) writeFileSync(path.replace(/\.glb$/, '.json'), JSON.stringify({ glb: readFileSync(path).toString('base64') }));
        if (f.endsWith('.glb') || f.endsWith('.md')) rmSync(path);
      }
    },
  };
}

// Relative base, so the build works from any folder on any host.
export default defineConfig({ base: './', plugins: [modelsAsJson()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
