import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// VITE_BASE: '/<repo>/' when built for GitHub Pages (set by the Pages workflow).
// VITE_API_BASE: Supabase functions URL in production; empty in dev (proxied below).
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4100' },
  },
});
