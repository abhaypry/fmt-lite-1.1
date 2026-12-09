// FMT Lite 1.1 - database layer (Postgres via node-postgres).
// Runs in the Supabase Edge Function (Deno) and in local Node dev alike.
//
// The SQL text keeps the original SQLite/Jet style: `?` placeholders and
// UPPER_CASE unquoted identifiers. `?` is rewritten to `$n`. Postgres folds
// unquoted identifiers to lower case, so result keys of real table columns are
// mapped back to their original spelling (per table, from names.js); computed
// columns keep their alias exactly as written (quote mixed-case aliases).
import pg from 'pg';
import process from 'node:process';
import { AsyncLocalStorage } from 'node:async_hooks';
import { SCHEMA } from './names.js';

export const env = (k) => process.env[k];

// bigint (COUNT, identity ids) and numeric come back as strings by default
pg.types.setTypeParser(20, (v) => (v == null ? null : Number(v)));
pg.types.setTypeParser(1700, (v) => (v == null ? null : Number(v)));

const url = env('FMT_DB_URL') || env('SUPABASE_DB_URL') || env('DATABASE_URL');
if (!url) throw new Error('No database URL: set FMT_DB_URL (local) or run inside Supabase');
const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
export const pool = new pg.Pool({
  connectionString: url,
  max: Number(env('FMT_DB_POOL') || 3),
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

// lower-case column -> original spelling, per table
const CANON = {};
for (const [t, cols] of Object.entries(SCHEMA)) CANON[t] = new Map(cols.map((c) => [c.toLowerCase(), c]));
// the trade names readers use on SLIP_DATA (see TRD in trades.js: MEMB_NO AS pt_code, ...)
const LEGACY = CANON.dtrn_data || new Map();
// table oid -> lower-case table name (loaded once)
let oidNames = null;
async function tableNames() {
  if (!oidNames) {
    const r = await (txStore.getStore() || pool).query(`SELECT c.oid, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r'`);
    oidNames = new Map(r.rows.map((x) => [Number(x.oid), x.relname]));
  }
  return oidNames;
}
async function canonRows(result) {
  if (!result.rows.length || !result.fields) return result.rows;
  const names = await tableNames();
  const keys = result.fields.map((f) => {
    const m = f.tableID ? CANON[names.get(f.tableID)] : null;
    return (m && m.get(f.name)) || LEGACY.get(f.name) || f.name;
  });
  if (keys.every((k, i) => k === result.fields[i].name)) return result.rows;
  return result.rows.map((row) => {
    const o = {};
    result.fields.forEach((f, i) => { o[keys[i]] = row[f.name]; });
    return o;
  });
}

// `?` -> `$1..$n` (ignores `?` inside quoted literals / identifiers)
function toPg(sql) {
  let i = 0, quote = '', out = '';
  for (const ch of sql) {
    if (quote) { if (ch === quote) quote = ''; out += ch; continue; }
    if (ch === "'" || ch === '"') { quote = ch; out += ch; continue; }
    out += ch === '?' ? '$' + (++i) : ch;
  }
  return out;
}
// undefined / NaN cannot be bound; send null
const nn = (p) => p.map((v) => (v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? null : v));

const txStore = new AsyncLocalStorage();
function q(sql, params) {
  const c = txStore.getStore() || pool;
  return c.query(toPg(sql), nn(params));
}

export async function all(sql, ...p) { return canonRows(await q(sql, p)); }
export async function get(sql, ...p) { return (await all(sql, ...p))[0]; }
export async function run(sql, ...p) { const r = await q(sql, p); return { changes: r.rowCount }; }

/** Run fn inside one transaction; every all/get/run inside uses the same connection. */
export async function tx(fn) {
  if (txStore.getStore()) return fn();
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await txStore.run(c, fn);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); }
}

// column list (original spelling) + whether the column is numeric, per table
const colCache = new Map();
export async function columns(table) {
  const t = table.toLowerCase();
  if (!colCache.has(t)) {
    const rows = (await (txStore.getStore() || pool).query(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t])).rows;
    const m = CANON[t] || new Map();
    colCache.set(t, rows.map((r) => ({
      name: m.get(r.column_name) || r.column_name.toUpperCase(),
      numeric: /int|double|numeric|real/.test(r.data_type),
    })));
  }
  return colCache.get(t);
}

export const TABLES = ['USER_MAST', 'COMP_PARM', 'YEAR_MAST', 'EXCN_MAST', 'BSGR_MAST', 'CMDT_MAST', 'CONT_MAST',
  'ACCT_MAST', 'ACCT_OPBL', 'MEMB_MAST', 'MEMB_OPBL', 'STAX_MAST', 'STAX_DETL', 'DYBK_PARM', 'SETL_PARM', 'COMP_REMK',
  'RATE_DATA', 'DTRN_DATA', 'SLIP_DATA', 'BILL_DETL', 'LEDR_DATA', 'OPTN_DATA', 'MRGN_DATA', 'EQSC_MAST', 'DMAT_DATA', 'LEDR_PARM',
  'CLTY_MAST', 'UTID_MAST', 'INST_MAST', 'BANK_DATA', 'COMM_MAST', 'PARM_PARM', 'SOFT_OPTN'];
