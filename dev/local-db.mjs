// Local Postgres for development, no Docker needed: PGlite (Postgres compiled
// to WASM) exposed on the normal Postgres wire protocol at 127.0.0.1:54329.
// Data is kept in dev/.pgdata. The Supabase migrations are applied on start.
//   npm run db        (then, in another terminal: npm run api)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.FMT_PGDATA || path.join(root, 'dev', '.pgdata');
const port = Number(process.env.FMT_PGPORT || 54329);

const db = await PGlite.create(dataDir);
const migDir = path.join(root, 'supabase', 'migrations');
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith('.sql')).sort()) {
  await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
  console.log(`[db] applied ${f}`);
}
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();
console.log(`[db] local Postgres (PGlite) on postgres://postgres@127.0.0.1:${port}/postgres  data: ${dataDir}`);
const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
