// Runs the Supabase Edge Function's Express app under Node for local development,
// and serves the built client (client/dist) like GitHub Pages would.
//   FMT_DB_URL defaults to the local PGlite server started by `npm run db`.
//   Point it at your Supabase database instead to develop against real data.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

process.env.FMT_DB_URL ||= 'postgres://postgres@127.0.0.1:54329/postgres';
process.env.FMT_DB_POOL ||= '1';   // PGlite serves one connection at a time

const { app } = await import('../supabase/functions/api/app.js');
const express = (await import('express')).default;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'client', 'dist');
const server = express();
server.use(app);
if (fs.existsSync(dist)) {
  server.use(express.static(dist));
  server.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
const PORT = process.env.PORT || 4100;
server.listen(PORT, () => console.log(`Sodabook API on http://localhost:${PORT}  (db: ${process.env.FMT_DB_URL.replace(/:[^:@/]+@/, ':***@')})`));
