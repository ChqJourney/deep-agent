import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const isDev = process.argv.includes('--watch');
const outDir = 'dist-electron';

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Electron 28+ supports native ESM in both the main process and preload scripts.
// Preload scripts MUST use the .mjs extension to be loaded as ESM.
// See: https://www.electronjs.org/docs/latest/tutorial/esm
const commonConfig = {
  platform: 'node',
  target: 'node20',
  format: 'esm',
  bundle: true,
  sourcemap: true,
  // Keep native dependencies and Electron out of the bundle so the Node ESM loader
  // resolves them at runtime (important for CJS-only packages like better-sqlite3).
  external: ['electron', 'better-sqlite3', 'chokidar', 'electron-store', 'gray-matter'],
};

async function build() {
  await esbuild.build({
    ...commonConfig,
    entryPoints: ['electron/main.ts'],
    outfile: path.join(outDir, 'main.mjs'),
  });

  await esbuild.build({
    ...commonConfig,
    entryPoints: ['electron/preload.ts'],
    outfile: path.join(outDir, 'preload.mjs'),
  });

  // Mark dist-electron as ESM so Node/Electron treat .mjs files consistently.
  fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2));

  console.log('[electron-build] done');
}

async function watch() {
  const ctxMain = await esbuild.context({
    ...commonConfig,
    entryPoints: ['electron/main.ts'],
    outfile: path.join(outDir, 'main.mjs'),
  });

  const ctxPreload = await esbuild.context({
    ...commonConfig,
    entryPoints: ['electron/preload.ts'],
    outfile: path.join(outDir, 'preload.mjs'),
  });

  await ctxMain.watch();
  await ctxPreload.watch();

  console.log('[electron-build] watching...');
}

if (isDev) {
  watch();
} else {
  build();
}
