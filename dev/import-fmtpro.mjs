// Import a company from FMT Pro (the offline MS-Access software) into Sodabook.
//
//   npm run import:fmtpro -- --mdb "C:\...\FMT Pro\data\FEX0126.mdb"  [--co 01] [--yr 2026] [--keep-json dir]
//
// What it reads: FEX<co><yy>.mdb (the company's data) and CoPrm.MDB next to it (company,
// year and software set-up). The .mdb files are COPIED to a temp folder first and read
// read-only from the copy; the FMT Pro files are never opened for writing.
// Where it writes: the Sodabook database in FMT_DB_URL (default: the local PGlite of
// `npm run db`; point it at Supabase's connection string to load the live site).
// The target company is replaced as a whole (every row with that CO_CODE), in one
// transaction, so running it again gives the same result.
//
// Moved over: company, year, software set-up, exchanges, instrument types, symbols,
// contracts, clients + brokerage detail, balance-sheet groups, day books, tax masters,
// ledger / settlement parameters, parameter lists, software options, rate register,
// every trade slip (SLIP_DATA and the billed ones in SLIB_DATA) and the ledger (LEDR_DATA).
// Trades FMT Pro has already billed stay settled (MOVED = 'Y') and its settlement journal
// stays in the ledger, so balances match FMT Pro; Close Settlement → Roll Back reopens them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).join(' ').split(/\s--/).map((a) => a.replace(/^--/, '').trim())
  .filter(Boolean).map((a) => { const i = a.indexOf(' '); return i < 0 ? [a, true] : [a.slice(0, i), a.slice(i + 1).replace(/^"|"$/g, '')]; }));
if (!args.mdb && !args.json) {
  console.error('Usage: npm run import:fmtpro -- --mdb <FEX####.mdb> [--coprm <CoPrm.MDB>] [--co <code>] [--yr <year code>]');
  process.exit(1);
}

/* 1. FMT Pro tables → JSON (from copies of the .mdb files) */
function exportMdb(file, out) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fmtpro-'));
  const copy = path.join(tmp, path.basename(file));
  fs.copyFileSync(file, copy);
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'SysWOW64', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFileSync(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'fmtpro', 'export-mdb.ps1'), copy, out], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
}
let dataDir = args.json;
if (!dataDir) {
  dataDir = args['keep-json'] || fs.mkdtempSync(path.join(os.tmpdir(), 'fmtpro-json-'));
  console.log(`reading ${args.mdb}`);
  exportMdb(args.mdb, dataDir);
  const coprm = args.coprm || ['CoPrm.MDB', 'CoPrm.mdb'].map((f) => path.join(path.dirname(args.mdb), f)).find((f) => fs.existsSync(f));
  if (coprm) { console.log(`reading ${coprm}`); exportMdb(coprm, path.join(dataDir, 'coprm')); }
}
const load = (t, dir = dataDir) => {
  const f = path.join(dir, t + '.json');
  if (!fs.existsSync(f)) return [];
  const v = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '') || '[]');
  return v == null ? [] : [].concat(v);
};

/* 2. which company / year */
const proComp = load('COMP_PARM');
const coPrm = path.join(dataDir, 'coprm');
const fromCo = args.from || proComp[0]?.CO_CODE;
if (!fromCo) throw new Error('No company in COMP_PARM of this file');
const CO = String(args.co || fromCo);
const years = load('YEAR_MAST', coPrm).filter((y) => y.CO_CODE === fromCo);
const yrSeen = [...new Set(load('DYBK_PARM').map((r) => r.YR_CODE).filter(Boolean))];
const YR = String(args.yr || yrSeen[0] || years[0]?.YR_CODE || '');
if (!YR) throw new Error('No year code: pass --yr');
const mine = (r) => !r.CO_CODE || r.CO_CODE === fromCo;
const ofYear = (r) => !('YR_CODE' in r) || !r.YR_CODE || r.YR_CODE === YR;

/* values: FMT Pro dates come as 'yyyy-mm-dd hh:mm:ss' → Sodabook keeps 'yyyy-mm-dd' */
const day = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d 00:00:00$/.test(v) ? v.slice(0, 10) : v);
const dDay = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : v);
/* a contract's expiry as yyyy-mm-dd: FMT Pro's Expiry_Date (28FEB2014), else the contract number,
   which is the expiry date typed in many ways (2014-02-28, 28/02/2014, 2014.02.28 ...), else Contract_End_Date */
const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const ymd = (y, m, d) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
function expiry(c) {
  let m = /^(\d{1,2})([A-Z]{3})(\d{4})$/i.exec(String(c.Expiry_Date || '').trim());
  if (m && MON[m[2].toUpperCase()]) return ymd(m[3], MON[m[2].toUpperCase()], m[1]);
  const n = String(c.CONT_NO || '').trim();
  if ((m = /^(\d{4})\D(\d{1,2})\D(\d{1,2})$/.exec(n))) return ymd(m[1], m[2], m[3]);
  if ((m = /^(\d{1,2})\D(\d{1,2})\D(\d{4})$/.exec(n))) return ymd(m[3], m[2], m[1]);
  return dDay(c.Contract_End_Date) || null;
}

const url = process.env.FMT_DB_URL || process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:54329/postgres';
const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
const db = new pg.Client({ connectionString: url, ssl: isLocal ? false : { rejectUnauthorized: false } });
await db.connect();

const colCache = new Map();
async function cols(table) {
  const t = table.toLowerCase();
  if (!colCache.has(t)) {
    const r = await db.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [t]);
    colCache.set(t, new Map(r.rows.map((c) => [c.column_name, /int|double|numeric|real/.test(c.data_type) ? 'n' : c.data_type === 'bigint' ? 'n' : 't'])));
  }
  return colCache.get(t);
}
const counts = {};
/* insert rows into a Sodabook table: columns matched by name (any case), the rest dropped */
async function put(table, rows) {
  const c = await cols(table);
  if (!c.size) throw new Error(`Sodabook has no table ${table}`);
  let n = 0;
  for (const row of rows) {
    const o = {};
    for (const [k, v] of Object.entries(row)) {
      const lk = k.toLowerCase();
      if (!c.has(lk) || lk === 'id' || v === undefined) continue;
      o[lk] = c.get(lk) === 'n' ? (v === '' || v == null || Number.isNaN(+v) ? null : +v) : (v == null ? null : String(day(v)));
    }
    if (c.has('co_code')) o.co_code = CO;
    if (c.has('yr_code')) o.yr_code = YR;
    const k = Object.keys(o);
    const r = await db.query(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map((_, i) => '$' + (i + 1)).join(',')}) ON CONFLICT DO NOTHING`, k.map((x) => o[x]));
    n += r.rowCount;
  }
  counts[table] = (counts[table] || 0) + n;
  if (n < rows.length) console.log(`  ${table}: ${rows.length - n} duplicate row(s) left out`);
}

/* 3. build the Sodabook rows */
const comp = (load('COMP_PARM', coPrm).find((r) => r.CO_CODE === fromCo)) || proComp[0];
const remk = (load('COMP_REMK', coPrm).find((r) => r.CO_CODE === fromCo)) || load('COMP_REMK')[0];
const year = years.find((y) => y.YR_CODE === YR) || { YR_CODE: YR, YR_NAME: YR };
const trim = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

// day books: the ERP module from FMT Pro's day book ranges (DYBK_HELP)
const help = load('DYBK_HELP');
const modl = (code) => help.find((h) => code >= h.FROM_COD && code <= h.TO_COD)?.ERP_MODL ?? null;
// balance-sheet groups: FMT Pro's top level 1 Liabilities, 2 Assets, 3 Income, 4 Expenditure
const grType = (g) => ({ 1: 'L', 2: 'A', 3: 'I', 4: 'E' }[String(g)[0]] || 'L');
const parm = load('PARM_PARM').filter(mine).filter(ofYear);
// trade slips: SLIP_DATA (not yet billed) + SLIB_DATA (billed, FMT Pro moves them there)
const slips = [...load('SLIP_DATA').map((r) => ({ ...r, billed: false })), ...load('SLIB_DATA').map((r) => ({ ...r, billed: true }))]
  .filter(mine).sort((a, b) => String(a.SLIP_DT).localeCompare(String(b.SLIP_DT)) || a.DB_CODE.localeCompare(b.DB_CODE) || a.SR_NO - b.SR_NO);
// settlement journal days per exchange (TRNJ_KEY SETL01NCDEX2026.09.11)
const setlKey = (k) => { const m = /^SETL\d\d(.+?)(\d{4})\.(\d\d)\.(\d\d)$/.exec(k || ''); return m ? { excn: m[1], date: `${m[2]}-${m[3]}-${m[4]}` } : null; };

try {
  await db.query('BEGIN');
  // replace the company as a whole
  const tables = (await db.query(`SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='co_code'`)).rows.map((r) => r.table_name);
  for (const t of tables) await db.query(`DELETE FROM ${t} WHERE co_code=$1`, [CO]);

  await put('COMP_PARM', [trim(comp)]);
  await put('COMP_REMK', [remk]);
  await put('YEAR_MAST', [{ ...year, YR_OPDT: dDay(year.YR_OPDT), YR_CLDT: dDay(year.YR_CLDT), YR_STATUS: year.YR_STATUS || 'O' }]);
  await put('EXCN_MAST', load('EXCN_MAST').filter(mine));
  await put('INST_MAST', load('INST_MAST').filter(mine));
  await put('CMDT_MAST', load('CMDT_MAST').filter(mine).map((c) => ({ ...c, CMD_TYPE: c.CMD_TYPE || '' })));
  const contDates = ['Contract_Start_Date', 'Contract_End_Date', 'Tender_Start_Date', 'Tender_End_Date', 'Delivery_Start_Date', 'Delivery_End_Date'];
  await put('CONT_MAST', load('CONT_MAST').filter(mine).map((c) => ({ ...c, CMD_TYPE: c.CMD_TYPE || '', Expiry_Date: expiry(c),
    ...Object.fromEntries(contDates.map((k) => [k, dDay(c[k])])) })));
  await put('MEMB_MAST', load('MEMB_MAST').filter(mine).map((m) => ({ ...m, MEM_DATE: dDay(m.MEM_DATE) })));
  await put('COMM_MAST', load('COMM_MAST').filter(mine).map((m) => ({ ...m, MEM_DATE: dDay(m.MEM_DATE) })));
  await put('BSGR_MAST', load('BSGR_MAST').filter(mine).map((g) => ({ ...g, GR_TYPE: grType(g.GR_CODE) })));
  await put('DYBK_PARM', load('DYBK_PARM').filter(mine).filter(ofYear).map((d) => ({ ...d, ERP_MODL: modl(d.DB_CODE) })));
  await put('STAX_MAST', load('STAX_MAST').filter(mine));
  await put('STAX_DETL', load('STAX_DETL').filter(mine));
  await put('SETL_PARM', load('SETL_PARM').filter(mine).filter(ofYear));
  await put('LEDR_PARM', load('LEDR_PARM').filter(mine).filter(ofYear));
  await put('PARM_PARM', parm);
  // client types are FMT Pro's PARM_PARM MTYP list
  await put('CLTY_MAST', parm.filter((p) => p.PRM_TYPE === 'MTYP').map((p) => ({ CT_CODE: p.PRM_CODE, CT_NAME: p.PRM_DESC, BROK_RATE: 0, REMARK: '' })));
  await put('SOFT_OPTN', load('SOFT_OPTN').filter(mine));
  // rate register: Sodabook settles at CL_RATE; FMT Pro's Rate Register fills the settlement rate (CG_RATE)
  await put('RATE_DATA', load('RATE_DATA').filter(mine).map((r) => ({ ...r, RATE_DATE: dDay(r.RATE_DATE), CL_RATE: r.CL_RATE || r.CG_RATE || 0 })));
  await put('SLIP_DATA', slips.map(({ billed, ...s }) => ({ ...s, SLIP_DT: dDay(s.SLIP_DT), STL_DATE: dDay(s.STL_DATE), BILL_DATE: dDay(s.BILL_DATE),
    SEGMENT: /^20/.test(s.DB_CODE) ? 'EQ' : 'FUT', MOVED: billed || s.MOVED === 'Y' ? 'Y' : 'N' })));
  // ledger: one row per party; FMT Pro books every client / cash / brokerage ledger on a member
  // (AC_CODE 111111111 is its placeholder), Sodabook keeps a row on the member OR an account
  const isSetl = (l) => !!setlKey(l.TRNJ_KEY) || /^035/.test(l.DB_CODE || '');
  await put('LEDR_DATA', load('LEDR_DATA').filter(mine).filter(ofYear).map((l) => ({ ...l, VCH_DT: dDay(l.VCH_DT), BILL_DT: dDay(l.BILL_DT),
    AC_CODE: l.MEMB_NO ? null : l.AC_CODE, EXCN_CODE: l.EXCN_CODE || setlKey(l.TRNJ_KEY)?.excn || null,
    DESCR: l.DESCR || l.AC_NAME || '', SRC: isSetl(l) ? 'SETTLEMENT' : 'MANUAL' })));
  await db.query(`SELECT setval(pg_get_serial_sequence('slip_data','id'), COALESCE((SELECT MAX(id) FROM slip_data),0)+1, false)`);
  await db.query('COMMIT');
} catch (e) {
  await db.query('ROLLBACK');
  await db.end();
  throw e;
}

// checks: every slip's contract and client is in the masters
const miss = await db.query(`SELECT COUNT(*) n FROM slip_data s WHERE s.co_code=$1 AND NOT EXISTS
  (SELECT 1 FROM cont_mast c WHERE c.co_code=s.co_code AND c.excn_code=s.excn_code AND c.cont_no=s.cont_no)`, [CO]);
const missM = await db.query(`SELECT COUNT(*) n FROM slip_data s WHERE s.co_code=$1 AND NOT EXISTS
  (SELECT 1 FROM memb_mast m WHERE m.co_code=s.co_code AND m.mem_code=s.memb_no)`, [CO]);
const bal = await db.query(`SELECT ROUND(SUM(dr_amt)::numeric,2) dr, ROUND(SUM(cr_amt)::numeric,2) cr FROM ledr_data WHERE co_code=$1`, [CO]);
await db.end();
console.log(`\nFMT Pro company ${fromCo} (${comp?.CO_NAME}) → Sodabook company ${CO}, year ${YR}`);
for (const [t, n] of Object.entries(counts)) console.log(`  ${t.padEnd(10)} ${n}`);
console.log(`  slips without a contract: ${miss.rows[0].n}, without a client: ${missM.rows[0].n}`);
console.log(`  ledger Dr ${bal.rows[0].dr} / Cr ${bal.rows[0].cr}`);
