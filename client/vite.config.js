import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The API port, so the dev proxy always points at the running API even when
 * PORT is changed in server/.env. Only PORT is read: loading the whole file
 * with Vite's loadEnv would also pick up NODE_ENV=development and make
 * `vite build` ship React's development build.
 */
function apiPort() {
  if (process.env.PORT) return process.env.PORT;
  try {
    const env = readFileSync(fileURLToPath(new URL('../server/.env', import.meta.url)), 'utf8');
    return env.match(/^\s*PORT\s*=\s*(\d+)\s*$/m)?.[1] || 5000;
  } catch {
    return 5000; // no server/.env yet
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development the React app calls /api/... and Vite forwards it to Express,
    // so the browser sees one origin and no CORS setup is needed.
    proxy: {
      '/api': { target: `http://localhost:${apiPort()}`, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
});
