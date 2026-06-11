import { spawn } from 'child_process';
import path from 'path';

const electronPath = path.resolve('node_modules/.bin/electron');
const mainPath = path.resolve('dist-electron/main.mjs');

// Default dev server URL. The dev script uses vite --port 5188 --strictPort
process.env.VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5188/';

const child = spawn(electronPath, [mainPath], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development' },
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});
