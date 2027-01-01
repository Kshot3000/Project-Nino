import { defineConfig } from 'vite';
import { cloud } from './cloud.mjs';
export default defineConfig({ root: 'show', base: './', publicDir: 'public', define: { __CLOUD__: JSON.stringify(cloud) }, build: { outDir: '../dist-studio', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, modulePreload: false, rolldownOptions: { input: ['show/src/main.js', 'show/src/home.js'], output: { entryFileNames: 'assets/[name]-[hash].js', chunkFileNames: 'assets/[name]-[hash].js', assetFileNames: 'assets/[name]-[hash][extname]' } } } });
