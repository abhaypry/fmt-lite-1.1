import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Build id: baked into the app (__BUILD_ID__) and written to dist/version.json. A running app
// polls version.json and offers "Update now" when a newer build has been deployed.
const BUILD_ID = new Date().toISOString();
const versionFile = (): Plugin => ({
  name: 'fmt-version',
  apply: 'build',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) }); },
});

// VITE_BASE: '/<repo>/' when built for GitHub Pages (set by the Pages workflow).
// VITE_API_BASE: Supabase functions URL in production; empty in dev (proxied below).
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4100' },
  },
});
