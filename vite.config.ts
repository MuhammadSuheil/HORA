import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import { readFileSync } from 'node:fs';
// The version shown in Settings comes from package.json, so a release only bumps it in one place.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  // React's development refresh preamble is inline; production keeps the strict CSP.
  plugins: [{ name: 'dev-refresh-csp', apply: 'serve', transformIndexHtml: { order: 'pre', handler: html => html.replace("script-src 'self';", "script-src 'self' 'unsafe-inline';") } }, react(), ...(!process.env.HORA_BROWSER && !process.env.VITEST && mode !== 'browser' ? [electron([
    { entry: 'electron/main.ts', vite: { build: { rollupOptions: { external: ['better-sqlite3'] } } } },
    { entry: 'electron/preload.ts', onstart(options) { options.reload(); } },
  ])] : [])],
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
}));
