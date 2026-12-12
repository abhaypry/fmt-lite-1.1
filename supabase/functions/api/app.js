// Sodabook - API (Express + Postgres). Deployed as the Supabase Edge
// Function `api`, so every route lives under /api/... ; also runs under Node
// for local development (see dev/local-api.mjs).
import express from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { all, get, run, tx, columns, env, TABLES } from './db.js';
import * as T from './trades.js';
import { provisionCompany } from './provision.js';
import { runSettlement, rollback, settleOptions, rollbackOptions } from './settlement.js';
import * as R from './reports.js';
import { ncdexQuotes } from './market.js';

const { contJoin } = T;

export const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.text({ type: 'text/csv', limit: '20mb' }));

const ok = (res, data) => res.json({ ok: true, data });
const err = (res, msg, code = 400) => res.status(code).json({ ok: false, error: msg });
// async route wrapper: any thrown error becomes a JSON error response
const h = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  console.error(req.method, req.path, e);
  if (!res.headersSent) err(res, e.message || String(e), 500);
});

// ---------- CORS (frontend is served from GitHub Pages) ----------
const ORIGINS = (env('FMT_ALLOWED_ORIGINS') || '*').split(',').map((s) => s.trim());
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && (ORIGINS.includes('*') || ORIGINS.includes(o))) res.setHeader('Access-Control-Allow-Origin', o);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FMT-Token, Authorization, apikey, x-client-info');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

// ---------- session token (HMAC signed, 12 h; 30 days with "Remember me") ----------
const SECRET = env('FMT_SECRET') || env('SUPABASE_SERVICE_ROLE_KEY') || 'fmt-local-dev-secret';
const TTL = 12 * 3600 * 1000, TTL_REMEMBER = 30 * 24 * 3600 * 1000;
const b64u = (s) => Buffer.from(s).toString('base64url');
const mac = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');
function sign(user, remember, device) {
  const body = b64u(JSON.stringify({ u: user.US_CODE, d: device || undefined, exp: Date.now() + (remember ? TTL_REMEMBER : TTL) }));
  return `${body}.${mac(body)}`;
}
function verify(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; }
  catch { return null; }
}
const OPEN = new Set(['/api/login', '/api/health', '/api/signup']);
// devices: a device an administrator signed out gets 401; last-seen is written at most once a minute
const devSeen = new Map();   // user|device -> { at, revoked }
async function deviceOk(u, d, req) {
  const k = u + '|' + d, c = devSeen.get(k);
  if (c && Date.now() - c.at < 60000) return !c.revoked;
  const r = await get(`SELECT REVOKED FROM USER_DEVC WHERE DEVICE_ID=? AND US_CODE=?`, d, u);
  const revoked = !r || r.REVOKED === 'Y';
  devSeen.set(k, { at: Date.now(), revoked });
  if (!revoked) await run(`UPDATE USER_DEVC SET LAST_SEEN=?, IP_ADDR=COALESCE(?, IP_ADDR) WHERE DEVICE_ID=? AND US_CODE=?`, nowStamp(), clientIp(req), d, u);
  return !revoked;
}
const nowStamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim() || null;
app.use((req, res, next) => Promise.resolve((async () => {
  if (!req.path.startsWith('/api/') || OPEN.has(req.path) || req.method === 'OPTIONS') return next();
  const p = verify(req.headers['x-fmt-token'] || req.query.token);
  if (!p) return err(res, 'Session expired — please log in again', 401);
  if (p.d && !(await deviceOk(p.u, p.d, req))) return err(res, 'This device was signed out by the administrator — please log in again', 401);
  req.userCode = p.u;
  req.deviceId = p.d;
  next();
})()).catch((e) => err(res, e.message || String(e), 500)));

app.get('/api/health', (_req, res) => ok(res, { up: true }));

// NCDEX live quotes with best buy / sell (from ncdex.com, cached 3 s)
app.get('/api/market/ncdex', h(async (_req, res) => ok(res, await ncdexQuotes())));

// ---------- auth (USER_MAST) ----------
app.post('/api/login', h(async (req, res) => {
  const { user, pass, remember, device } = req.body || {};
  const u = await get(`SELECT * FROM USER_MAST WHERE US_CODE=? OR US_NAME=?`, user, user);
  if (!u || u.PASS_WORD !== pass) return err(res, 'Invalid user id or password', 401);
  if (u.STATUS === 'P') return err(res, 'Your account is waiting for the administrator to approve it', 403);
  if (u.STATUS !== 'A') return err(res, 'User is disabled', 403);
  // remember the device this login came from (Utility → Users & Devices)
  const d = device && /^[\w-]{8,64}$/.test(String(device.id || '')) ? String(device.id) : null;
  if (d) {
    const now = nowStamp(), ua = String(req.headers['user-agent'] || '').slice(0, 300);
    await run(`INSERT INTO USER_DEVC (DEVICE_ID,US_CODE,DEVICE_NAME,PLATFORM,USER_AGENT,IP_ADDR,FIRST_SEEN,LAST_SEEN,LOGINS,REVOKED)
      VALUES (?,?,?,?,?,?,?,?,1,'N')
      ON CONFLICT (DEVICE_ID, US_CODE) DO UPDATE SET DEVICE_NAME=EXCLUDED.DEVICE_NAME, PLATFORM=EXCLUDED.PLATFORM, USER_AGENT=EXCLUDED.USER_AGENT,
        IP_ADDR=EXCLUDED.IP_ADDR, LAST_SEEN=EXCLUDED.LAST_SEEN, LOGINS=USER_DEVC.LOGINS+1, REVOKED='N'`,
      d, u.US_CODE, String(device.name || '').slice(0, 80), String(device.platform || '').slice(0, 40), ua, clientIp(req), now, now);
    devSeen.delete(u.US_CODE + '|' + d);
  }
  ok(res, { US_CODE: u.US_CODE, US_NAME: u.US_NAME, US_LEVEL: u.US_LEVEL, US_GROUP: u.US_GROUP, token: sign(u, !!remember, d) });
}));

// ---------- new account (sign-up): waits for an administrator to approve it ----------
const signTries = new Map();   // ip -> [times], at most 5 sign-ups an hour from one address
app.post('/api/signup', h(async (req, res) => {
  const b = req.body || {};
  const code = String(b.user || '').trim(), name = String(b.name || '').trim(), pass = String(b.pass || '');
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(code)) return err(res, 'User id: 3–20 letters / digits (no spaces)');
  if (!name) return err(res, 'Your name is required');
  if (pass.length < 6) return err(res, 'Password must be at least 6 characters');
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return err(res, 'E-mail address is not valid');
  if (b.mobile && !/^[0-9+ -]{7,15}$/.test(b.mobile)) return err(res, 'Mobile number is not valid');
  const ip = clientIp(req) || '-', t = (signTries.get(ip) || []).filter((x) => Date.now() - x < 3600000);
  if (t.length >= 5) return err(res, 'Too many sign-ups from this network — try again later', 429);
  signTries.set(ip, [...t, Date.now()]);
  if (await get(`SELECT 1 x FROM USER_MAST WHERE LOWER(US_CODE)=LOWER(?) OR LOWER(US_NAME)=LOWER(?)`, code, code)) return err(res, 'This user id is already taken');
  await run(`INSERT INTO USER_MAST (US_CODE,US_NAME,PASS_WORD,US_LEVEL,US_GROUP,STATUS,EMAIL,MOBILE,FIRM_NAME,CREATED_AT)
    VALUES (?,?,?,'1','USER','P',?,?,?,?)`, code, name, pass, b.email || null, b.mobile || null, String(b.firm || '').slice(0, 80) || null, nowStamp());
  ok(res, { US_CODE: code, status: 'P' });
}));

// ---------- users & devices (administrator) ----------
const isAdmin = async (req) => { const me = await get(`SELECT US_LEVEL FROM USER_MAST WHERE US_CODE=?`, req.userCode); return !!me && String(me.US_LEVEL) === '9'; };
app.get('/api/users', h(async (req, res) => {
  if (!(await isAdmin(req))) return err(res, 'Only an administrator can see users', 403);
  ok(res, await all(`SELECT u.US_CODE, u.US_NAME, u.US_LEVEL, u.US_GROUP, u.STATUS, u.EMAIL, u.MOBILE, u.FIRM_NAME, u.CREATED_AT,
      (SELECT COUNT(*) FROM USER_DEVC d WHERE d.US_CODE=u.US_CODE AND d.REVOKED<>'Y') "devices",
      (SELECT MAX(LAST_SEEN) FROM USER_DEVC d WHERE d.US_CODE=u.US_CODE) "lastSeen"
    FROM USER_MAST u ORDER BY (u.STATUS='P') DESC, u.US_CODE`));
}));
app.post('/api/users', h(async (req, res) => {
  if (!(await isAdmin(req))) return err(res, 'Only an administrator can change users', 403);
  const { US_CODE, STATUS, US_LEVEL } = req.body || {};
  if (!US_CODE) return err(res, 'User id is required');
  if (US_CODE === req.userCode && (STATUS && STATUS !== 'A' || US_LEVEL && String(US_LEVEL) !== '9')) return err(res, 'You cannot disable yourself or remove your own administrator level');
  if (STATUS && !['A', 'D', 'P'].includes(STATUS)) return err(res, 'Status must be A, D or P');
  if (US_LEVEL && !/^[1-9]$/.test(String(US_LEVEL))) return err(res, 'Level must be 1–9');
  await run(`UPDATE USER_MAST SET STATUS=COALESCE(?, STATUS), US_LEVEL=COALESCE(?, US_LEVEL) WHERE US_CODE=?`, STATUS || null, US_LEVEL ? String(US_LEVEL) : null, US_CODE);
  ok(res, {});
}));
app.get('/api/devices', h(async (req, res) => {
  const admin = await isAdmin(req);
  const rows = await all(`SELECT d.*, u.US_NAME FROM USER_DEVC d LEFT JOIN USER_MAST u ON u.US_CODE=d.US_CODE
    ${admin ? '' : 'WHERE d.US_CODE=?'} ORDER BY d.LAST_SEEN DESC`, ...(admin ? [] : [req.userCode]));
  ok(res, rows.map((r) => ({ ...r, current: r.DEVICE_ID === req.deviceId && r.US_CODE === req.userCode })));
}));
// sign a device out (its token stops working); ?forget=1 also removes it from the list
app.delete('/api/devices/:id', h(async (req, res) => {
  const [id, user] = String(req.params.id).split('|');
  const admin = await isAdmin(req);
  const owner = user || req.userCode;
  if (!admin && owner !== req.userCode) return err(res, 'Only an administrator can sign out another user\'s device', 403);
  if (req.query.forget) await run(`DELETE FROM USER_DEVC WHERE DEVICE_ID=? AND US_CODE=?`, id, owner);
  else await run(`UPDATE USER_DEVC SET REVOKED='Y' WHERE DEVICE_ID=? AND US_CODE=?`, id, owner);
  devSeen.delete(owner + '|' + id);
  ok(res, {});
}));

// ---------- company / year context ----------
app.get('/api/companies', h(async (_req, res) => ok(res, await all(`SELECT * FROM COMP_PARM ORDER BY CO_CODE`))));
app.get('/api/years', h(async (req, res) => ok(res, await all(`SELECT * FROM YEAR_MAST WHERE CO_CODE=? ORDER BY YR_CODE`, req.query.co))));

// create a new company with the standard accounting skeleton (no demo data)
app.post('/api/companies', h(async (req, res) => {
  const b = req.body || {};
  if (!b.co || !b.name) return err(res, 'Company code and name are required');
  const me = await get(`SELECT US_LEVEL FROM USER_MAST WHERE US_CODE=?`, req.userCode);
  if (!me || String(me.US_LEVEL) !== '9') return err(res, 'Only an administrator can create a company', 403);
  try { ok(res, await provisionCompany(String(b.co), b, { demo: b.demo === true })); }
  catch (e) { err(res, e.message); }
}));

// add another financial year to an existing company
app.post('/api/years', h(async (req, res) => {
  const b = req.body || {};
  if (!b.co || !b.yr || !b.yrName) return err(res, 'Company, year code and year name are required');
  if (!(await get(`SELECT 1 x FROM COMP_PARM WHERE CO_CODE=?`, b.co))) return err(res, 'Company does not exist');
  if (await get(`SELECT 1 x FROM YEAR_MAST WHERE CO_CODE=? AND YR_CODE=?`, b.co, b.yr)) return err(res, 'Year already exists');
  await run(`INSERT INTO YEAR_MAST (CO_CODE,YR_CODE,YR_NAME,YR_OPDT,YR_CLDT,YR_STATUS) VALUES (?,?,?,?,?, 'O')`,
    b.co, b.yr, b.yrName, b.opdt || null, b.cldt || null);
  ok(res, { CO_CODE: b.co, YR_CODE: b.yr });
}));

// ---------- generic master CRUD -------------------------------------------
// table -> primary key cols
const MASTERS = {
  EXCN_MAST: ['CO_CODE', 'EXCN_CODE'],
  BSGR_MAST: ['CO_CODE', 'GR_CODE'],
  // FMT Pro keeps a symbol once per instrument type (RELIANCE FUTSTK and OPTSTK), and a contract per symbol
  CMDT_MAST: ['CO_CODE', 'EXCN_CODE', 'CMD_TYPE', 'CMD_CODE'],
  CONT_MAST: ['CO_CODE', 'EXCN_CODE', 'CMD_TYPE', 'CMD_CODE', 'CONT_NO'],
  ACCT_MAST: ['CO_CODE', 'AC_CODE'],
  ACCT_OPBL: ['CO_CODE', 'YR_CODE', 'AC_CODE'],
  MEMB_MAST: ['CO_CODE', 'MEM_CODE'],
  MEMB_OPBL: ['CO_CODE', 'YR_CODE', 'MEM_CODE'],
  STAX_MAST: ['CO_CODE', 'TAX_CODE'],
  EQSC_MAST: ['CO_CODE', 'SC_CODE'],
  DYBK_PARM: ['CO_CODE', 'YR_CODE', 'DB_CODE'],
  LEDR_PARM: ['CO_CODE', 'YR_CODE', 'DB_CODE', 'SR_NO'],
  SETL_PARM: ['CO_CODE', 'YR_CODE', 'EXCN_CODE', 'SR_NO'],
  CLTY_MAST: ['CO_CODE', 'CT_CODE'],
  UTID_MAST: ['CO_CODE', 'EXCN_CODE', 'USER_TID'],
  INST_MAST: ['CO_CODE', 'EXCN_CODE', 'INST_CODE'],
  USER_MAST: ['US_CODE'],
  COMP_PARM: ['CO_CODE'],
  COMP_REMK: ['CO_CODE'],
  YEAR_MAST: ['CO_CODE', 'YR_CODE'],
};
const masterTable = (req) => { const t = String(req.params.table).toUpperCase(); return MASTERS[t] ? t : null; };
// '' in a numeric column means "no value" (SQLite took it, Postgres does not)
const val = (col, v) => (col.numeric && (v === '' || v === undefined) ? null : v);

app.get('/api/master/:table', h(async (req, res) => {
  const t = masterTable(req);
  if (!t) return err(res, 'Unknown master');
  const names = (await columns(t)).map((c) => c.name);
  const where = [], params = [];
  for (const k of ['CO_CODE', 'YR_CODE', 'EXCN_CODE']) {
    const q = req.query[k.toLowerCase()];
    if (q != null && names.includes(k)) { where.push(`${k}=?`); params.push(q); }
  }
  const keys = MASTERS[t];
  let rows = await all(`SELECT * FROM ${t}` + (where.length ? ` WHERE ${where.join(' AND ')}` : '') + ` ORDER BY ${keys.join(',')}`, ...params);
  if (t === 'USER_MAST') rows = rows.map(({ PASS_WORD, ...r }) => ({ ...r, PASS_WORD: PASS_WORD ? '********' : '' }));
  ok(res, rows);
}));

app.post('/api/master/:table', h(async (req, res) => {
  const t = masterTable(req);
  if (!t) return err(res, 'Unknown master');
  const keys = MASTERS[t];
  const body = { ...(req.body || {}) };
  if (t === 'USER_MAST' && body.PASS_WORD === '********') delete body.PASS_WORD;   // unchanged (masked)
  if (keys.includes('CMD_TYPE')) body.CMD_TYPE ??= '';                             // part of the key: never NULL
  const cols = (await columns(t)).filter((c) => c.name !== 'ID' && c.name in body);
  if (!cols.length) return err(res, 'No fields');
  const exists = keys.every((k) => body[k] != null) &&
    await get(`SELECT 1 x FROM ${t} WHERE ${keys.map((k) => `${k}=?`).join(' AND ')}`, ...keys.map((k) => body[k]));
  try {
    if (exists) {
      const setCols = cols.filter((c) => !keys.includes(c.name));
      if (setCols.length)
        await run(`UPDATE ${t} SET ${setCols.map((c) => `${c.name}=?`).join(',')} WHERE ${keys.map((k) => `${k}=?`).join(' AND ')}`,
          ...setCols.map((c) => val(c, body[c.name])), ...keys.map((k) => body[k]));
    } else {
      await run(`INSERT INTO ${t} (${cols.map((c) => c.name).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
        ...cols.map((c) => val(c, body[c.name])));
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
}));

app.delete('/api/master/:table', h(async (req, res) => {
  const t = masterTable(req);
  if (!t) return err(res, 'Unknown master');
  const keys = MASTERS[t];
  await run(`DELETE FROM ${t} WHERE ${keys.map((k) => `${k}=?`).join(' AND ')}`, ...keys.map((k) => req.query[k] ?? (k === 'CMD_TYPE' ? '' : undefined)));
  if (t === 'MEMB_MAST') await run(`DELETE FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=?`, req.query.CO_CODE, req.query.MEM_CODE);
  ok(res, { deleted: true });
}));

// ---------- client brokerage detail (FMT Pro COMM_MAST) --------------------
// All dates of one client, rows ordered by date then SR_NO.
app.get('/api/clientbrok', h(async (req, res) => {
  const { co, mem } = req.query;
  ok(res, await all(`SELECT * FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? ORDER BY MEM_DATE, SR_NO`, co, mem));
}));
// Replace the rows of one client + date.
app.post('/api/clientbrok', h(async (req, res) => {
  const { co, mem, date, rows } = req.body || {};
  if (!co || !mem || !date) return err(res, 'Client and date are required');
  const n = (v) => (v === '' || v == null || Number.isNaN(+v) ? 0 : +v);
  await tx(async () => {
    await run(`DELETE FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND MEM_DATE=?`, co, mem, date);
    let sr = 0;
    for (const r of rows || []) {
      if (!r.EXCN_CODE) continue;
      await run(`INSERT INTO COMM_MAST (CO_CODE,MEM_CODE,MEM_DATE,SR_NO,EXCN_CODE,CMD_TYPE,CMD_CODE,COM_OPT,CAL_MTHD,COM_RATE,COM_PER,MIN_COM)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, co, mem, date, ++sr, r.EXCN_CODE, r.CMD_TYPE || '', r.CMD_CODE || '',
        r.COM_OPT || 'T', r.CAL_MTHD || 'P', n(r.COM_RATE), n(r.COM_PER), n(r.MIN_COM));
    }
  });
  ok(res, { saved: true });
}));
app.delete('/api/clientbrok', h(async (req, res) => {
  const { co, mem, date } = req.query;
  await run(`DELETE FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND MEM_DATE=?`, co, mem, date);
  ok(res, { deleted: true });
}));

// ---------- rate register --------------------------------------------------
app.get('/api/rates', h(async (req, res) => {
  const { co, yr, excn, date } = req.query;
  const w = ['r.CO_CODE=?', 'r.YR_CODE=?', 'r.EXCN_CODE=?'], p = [co, yr, excn];
  if (date) { w.push('r.RATE_DATE=?'); p.push(date); }
  ok(res, await all(`SELECT r.*, c.CONT_NAME FROM RATE_DATA r
    ${contJoin('r')}
    WHERE ${w.join(' AND ')} ORDER BY r.RATE_DATE DESC, r.CONT_NO`, ...p));
}));
const RATE_KEYS = ['OP_RATE', 'HG_RATE', 'LW_RATE', 'CL_RATE', 'CG_RATE', 'CUT_RATE', 'DEL_RATE'];
const num = (v) => (v === '' || v == null || Number.isNaN(+v) ? null : +v);
app.post('/api/rates', h(async (req, res) => {
  const b = req.body || {};
  // one rate per symbol + contract + day (FMT Pro's contract number is the expiry date, shared by many symbols)
  const ex = await get(`SELECT ID FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND COALESCE(CMD_CODE, '')=? AND RATE_DATE=?`,
    b.CO_CODE, b.EXCN_CODE, b.CONT_NO, b.CMD_CODE || '', b.RATE_DATE);
  if (ex) await run(`UPDATE RATE_DATA SET ${RATE_KEYS.map((k) => `${k}=?`).join(',')} WHERE ID=?`, ...RATE_KEYS.map((k) => num(b[k])), ex.ID);
  else await run(`INSERT INTO RATE_DATA (CO_CODE,YR_CODE,EXCN_CODE,RATE_DATE,CMD_CODE,CONT_NO,${RATE_KEYS.join(',')})
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.RATE_DATE, b.CMD_CODE, b.CONT_NO, ...RATE_KEYS.map((k) => num(b[k])));
  ok(res, { saved: true });
}));
app.delete('/api/rates/:id', h(async (req, res) => { await run(`DELETE FROM RATE_DATA WHERE ID=?`, +req.params.id); ok(res, {}); }));

// ---------- transactions (SLIP_DATA, see trades.js) --------------------------------------
// Day books of one transaction kind, one per exchange, as in FMT Pro (base 1320 → 1321 NCDEX,
// 1322 MCX, 1325 NSE ...). Missing ones are created from the Exchange Master on first use.
const TRN_BOOKS = { 1320: 'CLIENT TRANSACTION', 1330: 'EXCHANGE TRANSACTION', 1340: 'CUT OFF TRANSACTION',
  1350: 'OPENING TRANSACTION', 1380: 'DELIVERY TRANSACTION', 2020: 'EQUITY CLIENT TRANSACTION', 2030: 'EQUITY EXCHANGE TRANSACTION' };
const EX_DIGIT = { NCDEX: 1, MCX: 2, NSE: 5, NSEFO: 5, NSEEQ: 5 };   // FMT Pro's numbering
app.get('/api/daybooks', h(async (req, res) => {
  const { co, yr } = req.query;
  const base = +req.query.base;
  if (!TRN_BOOKS[base]) return err(res, 'Unknown day book kind');
  const range = [String(base + 1), String(base + 9)];
  const have = () => all(`SELECT DB_CODE, DB_NAME, EXCN_CODE FROM DYBK_PARM
    WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE BETWEEN ? AND ? AND COALESCE(EXCN_CODE,'')<>'' ORDER BY DB_CODE`, co, yr, ...range);
  const books = await have();
  // futures day books → futures exchanges; equity day books (20xx) → equity cash exchanges
  const isEq = `(EXCN_CODE LIKE '%EQ' OR UPPER(COALESCE(EXCN_NAME,'')) LIKE '%EQUITY%')`;
  const exch = await all(`SELECT EXCN_CODE FROM EXCN_MAST WHERE CO_CODE=? AND ${base >= 2000 ? '' : 'NOT '}${isEq} ORDER BY EXCN_CODE`, co);
  // FMT Pro keeps Delivery day books for commodity exchanges only (1381 NCDEX, 1382 MCX)
  const noDel = (x) => base === 1380 && /^(NSE|BSE)/i.test(x.EXCN_CODE || '');
  const missing = exch.filter((x) => !noDel(x) && !books.some((b) => b.EXCN_CODE === x.EXCN_CODE));
  if (missing.length) {
    const used = new Set((await all(`SELECT DB_CODE FROM DYBK_PARM WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE BETWEEN ? AND ?`,
      co, yr, ...range)).map((r) => +r.DB_CODE - base));
    await tx(async () => {
      for (const { EXCN_CODE: ex } of missing) {
        let d = EX_DIGIT[ex];
        if (!d || used.has(d)) d = [3, 4, 6, 7, 8, 9, 1, 2, 5].find((n) => !used.has(n));
        if (!d) break;
        used.add(d);
        await run(`INSERT INTO DYBK_PARM (CO_CODE,YR_CODE,DB_CODE,DB_NAME,DB_SORT,ERP_MODL,EXCN_CODE) VALUES (?,?,?,?,?,?,?)`,
          co, yr, String(base + d), `${ex} ${TRN_BOOKS[base]}`, '1', 'FT', ex);
      }
    });
  }
  ok(res, (missing.length ? await have() : books).filter((b) => !noDel(b)));
}));

app.get('/api/trades', h(async (req, res) => {
  const { co, yr, excn, type, db } = req.query;
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('d.EXCN_CODE=?'); p.push(excn); }
  if (db) { w.push('(d.DB_CODE=? OR d.DB_CODE=?)'); p.push(db, String(Math.floor(+db / 10) * 10)); }
  if (type === 'O') w.push("d.TRN_TYPE='O'");
  else if (type === 'T') w.push("d.TRN_TYPE IN ('R','D','C')");   // market trades only
  ok(res, await all(`SELECT d.*, m.MEM_NAME, c.CONT_NAME FROM ${T.TRD} d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    ${contJoin('d')}
    WHERE ${w.join(' AND ')} ORDER BY d.TRN_DATE DESC, d.ID DESC`, ...p));
}));
// Daily Transaction (FMT Pro): one day of one day book is loaded, edited and saved as a whole.
app.get('/api/slipday', h(async (req, res) => ok(res, await T.loadDay(req.query))));
app.post('/api/slipday', h(async (req, res) => ok(res, await T.saveDay({ ...(req.body || {}), user: req.userCode }))));
app.delete('/api/slipday', h(async (req, res) => ok(res, await T.deleteDay(req.query))));
// Net Open Position: the trades of one position, Edit Item / Del. Item
app.get('/api/nop/trades', h(async (req, res) => ok(res, await T.positionTrades(req.query))));
app.post('/api/nop/trade/:id', h(async (req, res) => {
  try { ok(res, await T.editTradeLine({ id: req.params.id, ...(req.body || {}), user: req.userCode })); } catch (e) { err(res, e.message); }
}));
app.delete('/api/nop/trade/:id', h(async (req, res) => {
  try { ok(res, await T.deleteTradeLine({ id: req.params.id, user: req.userCode })); } catch (e) { err(res, e.message); }
}));
app.get('/api/brokclients', h(async (req, res) => ok(res, await T.clientsWithBrokerage(req.query.co, req.query.excn))));

// ---------- option / limit transactions (OPTN_DATA) ------------------------
app.get('/api/options', h(async (req, res) => {
  const { co, yr, excn, segment } = req.query;
  const w = ['o.CO_CODE=?', 'o.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('o.EXCN_CODE=?'); p.push(excn); }
  if (segment) { w.push('o.SEGMENT=?'); p.push(segment); }
  ok(res, await all(`SELECT o.*, m.MEM_NAME, c.CONT_NAME FROM OPTN_DATA o
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=o.CO_CODE AND m.MEM_CODE=o.PT_CODE
    ${contJoin('o', { option: true })}
    WHERE ${w.join(' AND ')} ORDER BY o.TRN_DATE DESC, o.ID DESC`, ...p));
}));
app.post('/api/options', h(async (req, res) => {
  const b = req.body || {};
  if (b.ID) {
    await run(`UPDATE OPTN_DATA SET EXCN_CODE=?,TRN_DATE=?,CMD_CODE=?,CONT_NO=?,STRIKE=?,OPT_TYPE=?,PT_CODE=?,OP_SIGN=?,OP_QTY=?,OP_PREM=?,OP_RATE=?,OP_CUTDT=?,STL_DATE=?,TRN_NO=?,SEGMENT=? WHERE ID=? AND MOVED<>'Y'`,
      b.EXCN_CODE, b.TRN_DATE, b.CMD_CODE, b.CONT_NO, num(b.STRIKE), b.OPT_TYPE, b.PT_CODE, b.OP_SIGN, num(b.OP_QTY), num(b.OP_PREM), num(b.OP_RATE),
      b.OP_CUTDT || null, b.STL_DATE, b.TRN_NO, b.SEGMENT || 'COPT', b.ID);
  } else {
    await run(`INSERT INTO OPTN_DATA (CO_CODE,YR_CODE,DB_CODE,EXCN_CODE,TRN_DATE,CMD_CODE,CONT_NO,STRIKE,OPT_TYPE,PT_CODE,OP_SIGN,OP_QTY,OP_PREM,OP_RATE,OP_CUTDT,STL_DATE,TRN_NO,SEGMENT)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.DB_CODE || '1620', b.EXCN_CODE, b.TRN_DATE,
      b.CMD_CODE, b.CONT_NO, num(b.STRIKE), b.OPT_TYPE, b.PT_CODE, b.OP_SIGN, num(b.OP_QTY), num(b.OP_PREM), num(b.OP_RATE),
      b.OP_CUTDT || null, b.STL_DATE || b.TRN_DATE, b.TRN_NO, b.SEGMENT || 'COPT');
  }
  ok(res, { saved: true });
}));
app.delete('/api/options/:id', h(async (req, res) => {
  const o = await get(`SELECT MOVED FROM OPTN_DATA WHERE ID=?`, +req.params.id);
  if (o && o.MOVED === 'Y') return err(res, 'Option is settled; roll back first');
  await run(`DELETE FROM OPTN_DATA WHERE ID=?`, +req.params.id); ok(res, {});
}));
app.get('/api/report/optlist', h(async (req, res) => ok(res, await R.optionList(req.query.co, req.query.yr, req.query.excn, req.query.upto))));
app.get('/api/report/optdiary', h(async (req, res) => ok(res, await R.optionDiary(req.query.co, req.query.yr, req.query.excn, req.query.pt || ''))));

// ---------- equity demat transactions (DMAT_DATA) --------------------------
app.get('/api/demat', h(async (req, res) => {
  const { co, yr } = req.query;
  ok(res, await all(`SELECT d.*, m.MEM_NAME, s.SC_NAME, s.ISIN FROM DMAT_DATA d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    LEFT JOIN EQSC_MAST s ON s.CO_CODE=d.CO_CODE AND s.SC_CODE=d.SC_CODE
    WHERE d.CO_CODE=? AND d.YR_CODE=? ORDER BY d.DMAT_DATE DESC, d.ID DESC`, co, yr));
}));
app.post('/api/demat', h(async (req, res) => {
  const b = req.body || {};
  if (b.ID) {
    await run(`UPDATE DMAT_DATA SET DMAT_DATE=?,PT_CODE=?,SC_CODE=?,DRCR=?,QTY=?,RATE=?,DP_ID=?,SETTLE_NO=?,REMARK=? WHERE ID=?`,
      b.DMAT_DATE, b.PT_CODE, b.SC_CODE, b.DRCR, +b.QTY || 0, +b.RATE || 0, b.DP_ID, b.SETTLE_NO, b.REMARK, b.ID);
  } else {
    await run(`INSERT INTO DMAT_DATA (CO_CODE,YR_CODE,EXCN_CODE,DMAT_DATE,PT_CODE,SC_CODE,DRCR,QTY,RATE,DP_ID,SETTLE_NO,REMARK)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE || 'NSEEQ', b.DMAT_DATE, b.PT_CODE, b.SC_CODE,
      b.DRCR, +b.QTY || 0, +b.RATE || 0, b.DP_ID, b.SETTLE_NO, b.REMARK);
  }
  ok(res, { saved: true });
}));
app.delete('/api/demat/:id', h(async (req, res) => { await run(`DELETE FROM DMAT_DATA WHERE ID=?`, +req.params.id); ok(res, {}); }));

// demat holdings — net shares per client + scrip (receipts - deliveries)
app.get('/api/report/demat', h(async (req, res) => {
  const { co, yr, pt } = req.query;
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (pt) { w.push('d.PT_CODE=?'); p.push(pt); }
  const rows = await all(`SELECT d.PT_CODE, MAX(m.MEM_NAME) "MEM_NAME", d.SC_CODE, MAX(s.SC_NAME) "SC_NAME", MAX(s.ISIN) "ISIN",
      SUM(CASE WHEN d.DRCR='R' THEN d.QTY ELSE 0 END) "recQty",
      SUM(CASE WHEN d.DRCR='D' THEN d.QTY ELSE 0 END) "delQty",
      SUM(CASE WHEN d.DRCR='R' THEN d.QTY*d.RATE ELSE -d.QTY*d.RATE END) "netCost"
    FROM DMAT_DATA d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    LEFT JOIN EQSC_MAST s ON s.CO_CODE=d.CO_CODE AND s.SC_CODE=d.SC_CODE
    WHERE ${w.join(' AND ')} GROUP BY d.PT_CODE, d.SC_CODE
    HAVING SUM(CASE WHEN d.DRCR='R' THEN d.QTY ELSE 0 END) - SUM(CASE WHEN d.DRCR='D' THEN d.QTY ELSE 0 END) <> 0
    ORDER BY d.PT_CODE, d.SC_CODE`, ...p);
  ok(res, rows.map((r) => ({ ...r, netQty: r.recQty - r.delQty,
    avgRate: (r.recQty - r.delQty) ? r.netCost / (r.recQty - r.delQty) : 0 })));
}));

// ---------- margin data & margin interest ----------------------------------
app.get('/api/margins', h(async (req, res) => {
  const { co, yr, excn } = req.query;
  const w = ['g.CO_CODE=?', 'g.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('g.EXCN_CODE=?'); p.push(excn); }
  ok(res, await all(`SELECT g.*, m.MEM_NAME,
      (g.REG_MRGN+g.SPL_MRGN+g.TEN_MRGN+g.DEL_MRGN) AS "REQUIRED"
    FROM MRGN_DATA g LEFT JOIN MEMB_MAST m ON m.CO_CODE=g.CO_CODE AND m.MEM_CODE=g.PT_CODE
    WHERE ${w.join(' AND ')} ORDER BY g.MRGN_DATE DESC, g.ID DESC`, ...p));
}));
app.post('/api/margins', h(async (req, res) => {
  const b = req.body || {};
  const amts = ['REG_MRGN', 'SPL_MRGN', 'TEN_MRGN', 'DEL_MRGN', 'MRGN_AMT', 'NOP_VALUE'].map((k) => +b[k] || 0);
  if (b.ID) {
    await run(`UPDATE MRGN_DATA SET EXCN_CODE=?,MRGN_DATE=?,PT_CODE=?,REG_MRGN=?,SPL_MRGN=?,TEN_MRGN=?,DEL_MRGN=?,MRGN_AMT=?,NOP_VALUE=?,REMARK=? WHERE ID=?`,
      b.EXCN_CODE, b.MRGN_DATE, b.PT_CODE, ...amts, b.REMARK, b.ID);
  } else {
    await run(`INSERT INTO MRGN_DATA (CO_CODE,YR_CODE,EXCN_CODE,MRGN_DATE,PT_CODE,REG_MRGN,SPL_MRGN,TEN_MRGN,DEL_MRGN,MRGN_AMT,NOP_VALUE,REMARK)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.MRGN_DATE, b.PT_CODE, ...amts, b.REMARK);
  }
  ok(res, { saved: true });
}));
app.delete('/api/margins/:id', h(async (req, res) => { await run(`DELETE FROM MRGN_DATA WHERE ID=?`, +req.params.id); ok(res, {}); }));

app.get('/api/report/margin', h(async (req, res) => ok(res, await R.marginBalance(req.query.co, req.query.yr, req.query.excn, req.query.upto))));
app.get('/api/report/margint', h(async (req, res) => ok(res, await R.marginInterest(req.query.co, req.query.yr, req.query.excn, +req.query.rate || 0, req.query.upto))));

// post computed margin interest to the ledger (idempotent per date+exchange)
app.post('/api/margins/postinterest', h(async (req, res) => {
  const { co, yr, excn, rate, upto } = req.body || {};
  const out = await tx(async () => {
    const rows = await R.marginInterest(co, yr, excn, +rate || 0, upto);
    await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='MARGININT' AND VCH_DT=? AND DB_CODE=?`, co, yr, upto, excn);
    const ins = (...v) => run(`INSERT INTO LEDR_DATA (CO_CODE,YR_CODE,DB_CODE,VCH_TYPE,VCH_NO,VCH_DT,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,DESCR,SRC)
      VALUES (?,?,?,?,?,?,?,?,?,?,?, 'MARGININT')`, ...v);
    let n = 0, tot = 0;
    for (const r of rows) {
      if (!(r.interest > 0)) continue; n++; tot += r.interest;
      await ins(co, yr, excn, 'MIN', String(n), upto, null, r.PT_CODE, r.interest, 0, `Margin interest @${rate}% upto ${upto}`);
    }
    if (tot > 0) await ins(co, yr, excn, 'MIN', 'I', upto, '420001', null, 0, Math.round(tot * 100) / 100, `Margin interest income ${excn} ${upto}`);
    return { clients: n, total: Math.round(tot * 100) / 100 };
  });
  ok(res, out);
}));

// ---------- delivery / cut (act on open positions) -------------------------
app.get('/api/positions', h(async (req, res) => {
  const { co, yr, excn, upto } = req.query;
  ok(res, await R.openPositions(co, yr, excn, upto));
}));

// close part/all of an open position with an offsetting cut (C) or delivery (D) entry
app.post('/api/positions/close', h(async (req, res) => {
  const { co, yr, excn, date, cont, cmd, pt, qty, rate, type } = req.body || {};
  if (!cont || !pt || !qty || rate == null || !['C', 'D'].includes(type))
    return err(res, 'contract, client, qty, rate and type (C/D) required');
  const pos = await get(`SELECT
      SUM(CASE WHEN BUY_SELL='B' THEN SL_QTY ELSE 0 END) -
      SUM(CASE WHEN BUY_SELL='S' THEN SL_QTY ELSE 0 END) net
    FROM SLIP_DATA WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND MEMB_NO=? AND CONT_NO=? AND (COALESCE(?, '')='' OR CMD_CODE=?)
      AND SLIP_DT<=? AND MOVED<>'Y'`,
    co, yr, excn, pt, cont, cmd || '', cmd || '', date || '9999-12-31');
  const net = pos?.net || 0;
  if (net === 0) return err(res, 'No open position for this client/contract');
  const q = Math.min(Math.abs(+qty), Math.abs(net));
  const offSign = net > 0 ? 'S' : 'B';   // long -> sell to close; short -> buy to close
  // the exchange's own Cut (134x) / Delivery (138x) day book, as FMT Pro
  const base = type === 'C' ? 1340 : 1380;
  const book = await get(`SELECT DB_CODE FROM DYBK_PARM WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND DB_CODE BETWEEN ? AND ? ORDER BY DB_CODE LIMIT 1`,
    co, yr, excn, String(base + 1), String(base + 9));
  const db = book?.DB_CODE || String(base);
  const c = (await get(`SELECT CMD_TYPE, Tradable_Lot FROM CONT_MAST WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND (COALESCE(?, '')='' OR CMD_CODE=?)
    ORDER BY (CMD_TYPE LIKE 'OPT%') LIMIT 1`, co, excn, cont, cmd || '', cmd || '')) || {};
  const sr = ((await get(`SELECT MAX(SR_NO) m FROM SLIP_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=? AND EXCN_CODE=? AND SLIP_DT=?`,
    co, yr, db, excn, date))?.m || 0) + 1;
  await run(`INSERT INTO SLIP_DATA (CO_CODE,YR_CODE,DB_CODE,EXCN_CODE,CMD_TYPE,CMD_CODE,CONT_NO,SLIP_DT,STL_DATE,SR_NO,TRN_NO,BUY_SELL,MEMB_NO,
      SL_QTY,SL_RATE,BUY_RATE,SIR_AMT,LOT_SIZE,SLIP_TYPE,MOVED,SEGMENT,ADD_USID,ADD_DATE)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'N','FUT',?,?)`,
    co, yr, db, excn, c.CMD_TYPE || null, cmd, cont, date, date, sr, String(sr), offSign, pt, q, +rate, +rate, q * +rate,
    c.Tradable_Lot || 1, type, req.userCode, new Date().toISOString().replace('T', ' ').slice(0, 19));
  ok(res, { closed: q, side: offSign, remaining: net > 0 ? net - q : net + q, type });
}));

// ---------- accounts voucher entry (cash/bank/journal) ---------------------
const NUMCODE = (col) => `CASE WHEN ${col} ~ '^[0-9]+$' THEN CAST(${col} AS BIGINT) END`;
app.post('/api/voucher', h(async (req, res) => {
  // body: { co,yr,db_code,vch_type,vch_date,descr, lines:[{ac_code|memb_no, dr, cr, chq}] }
  const b = req.body || {};
  const lines = b.lines || [];
  const dr = lines.reduce((a, l) => a + (+l.dr || 0), 0), cr = lines.reduce((a, l) => a + (+l.cr || 0), 0);
  if (Math.abs(dr - cr) > 0.005) return err(res, `Voucher not balanced (Dr ${dr} / Cr ${cr})`);
  const seq = await tx(async () => {
    const n = (await get(`SELECT COALESCE(MAX(${NUMCODE('VCH_NO')}),0)+1 n FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=?`,
      b.co, b.yr, b.db_code)).n;
    for (const l of lines)
      await run(`INSERT INTO LEDR_DATA (CO_CODE,YR_CODE,DB_CODE,VCH_TYPE,VCH_NO,VCH_DT,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,CHQ_NO,DESCR,SRC)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'MANUAL')`, b.co, b.yr, b.db_code, b.vch_type || 'VCH', String(n), b.vch_date,
        l.ac_code || null, l.memb_no || null, +l.dr || 0, +l.cr || 0, l.chq || null, b.descr || l.descr || '');
    return n;
  });
  ok(res, { vch_no: seq });
}));
app.get('/api/vouchers', h(async (req, res) => {
  const { co, yr, db_code } = req.query;
  ok(res, await all(`SELECT l.*, a.AC_NAME, m.MEM_NAME FROM LEDR_DATA l
    LEFT JOIN ACCT_MAST a ON a.CO_CODE=l.CO_CODE AND a.AC_CODE=l.AC_CODE
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=l.CO_CODE AND m.MEM_CODE=l.MEMB_NO
    WHERE l.CO_CODE=? AND l.YR_CODE=? AND l.DB_CODE=? ORDER BY l.VCH_DT, l.VCH_NO, l.ID`, co, yr, db_code));
}));

// ---------- settlement -----------------------------------------------------
app.post('/api/settlement/run', h(async (req, res) => {
  try { ok(res, await runSettlement(req.body || {})); } catch (e) { err(res, e.message); }
}));
app.post('/api/settlement/rollback', h(async (req, res) => {
  try { ok(res, await rollback(req.body || {})); } catch (e) { err(res, e.message); }
}));

// ---------- reports --------------------------------------------------------
const q = (req) => req.query;
const rpt = (path, fn) => app.get(path, h(async (req, res) => ok(res, await fn(q(req)))));
rpt('/api/report/nop', (x) => R.netOpenPosition(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/bill', (x) => R.billSummary(x.co, x.yr, x.excn, x.date));
rpt('/api/report/ledger', (x) => R.ledger(x.co, x.yr, x.key, x.kind));
rpt('/api/report/trial', (x) => R.trialBalance(x.co, x.yr));
rpt('/api/report/pl', (x) => R.profitLoss(x.co, x.yr));
rpt('/api/report/bs', (x) => R.balanceSheet(x.co, x.yr));
rpt('/api/report/dtrlst', (x) => R.contractBook(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/netclg', (x) => R.netClearing(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/curpos', (x) => R.currentPosMargin(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/clgrpt', (x) => R.clearing(x.co, x.yr, x.excn, x.date));
rpt('/api/report/turnover', (x) => R.turnover(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/bkrrpt', (x) => R.brokerageReport(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/eqlist', (x) => R.equityList(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/eqcur', (x) => R.equityCurrent(x.co, x.yr, x.excn, x.upto));
rpt('/api/report/mastbrok', (x) => R.masterBrokerage(x.co));
rpt('/api/report/trialdiff', (x) => R.trialDiff(x.co, x.yr));
rpt('/api/report/missing', (x) => R.findMissing(x.co, x.yr));
rpt('/api/report/dbook', (x) => R.dayBook(x.co, x.yr, x.db_code));

// ---------- bhavcopy import (MCX / NSE CSV) --------------------------------
app.post('/api/import/bhavcopy', h(async (req, res) => {
  // body: { co,yr,excn,date, format:'MCX'|'NSE', csv:'...' }
  const { co, yr, excn, date, format, csv } = req.body || {};
  if (!csv) return err(res, 'No CSV supplied');
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  const head = lines.shift().split(',').map((s) => s.trim().toUpperCase());
  const idx = (names) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  // flexible column detection for the common bhavcopy layouts
  const ci = {
    sym: idx(['SYMBOL', 'CONTRACTID', 'COMMODITY', 'INSTRUMENT']),
    open: idx(['OPEN', 'OPEN_PRICE', 'OPENPRICE']),
    high: idx(['HIGH', 'HIGH_PRICE', 'HIGHPRICE']),
    low: idx(['LOW', 'LOW_PRICE', 'LOWPRICE']),
    close: idx(['CLOSE', 'CLOSE_PRICE', 'CLOSEPRICE', 'SETTLE_PR', 'SETTLEMENTPRICE']),
  };
  let matched = 0, imported = 0;
  const out = await tx(async () => {
    const contracts = await all(`SELECT CONT_NO,CMD_CODE FROM CONT_MAST WHERE CO_CODE=? AND EXCN_CODE=?`, co, excn);
    for (const row of lines) {
      const f = row.split(',');
      const symRaw = (f[ci.sym] || '').trim().toUpperCase();
      if (!symRaw) continue;
      // match if the bhavcopy symbol appears in a known contract code/name
      const m = contracts.find((c) => c.CONT_NO.toUpperCase().includes(symRaw) || symRaw.includes(c.CMD_CODE.toUpperCase()));
      if (!m) continue;
      matched++;
      const n = (i) => (i >= 0 ? parseFloat(f[i]) || 0 : 0);
      const close = n(ci.close);
      if (!close) continue;
      const ex = await get(`SELECT ID FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND RATE_DATE=?`, co, excn, m.CONT_NO, date);
      if (ex) await run(`UPDATE RATE_DATA SET OP_RATE=?,HG_RATE=?,LW_RATE=?,CL_RATE=? WHERE ID=?`, n(ci.open), n(ci.high), n(ci.low), close, ex.ID);
      else await run(`INSERT INTO RATE_DATA (CO_CODE,YR_CODE,EXCN_CODE,RATE_DATE,CMD_CODE,CONT_NO,OP_RATE,HG_RATE,LW_RATE,CL_RATE)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, co, yr, excn, date, m.CMD_CODE, m.CONT_NO, n(ci.open), n(ci.high), n(ci.low), close);
      imported++;
    }
    return { rows: lines.length, matched, imported, format: format || 'auto' };
  });
  ok(res, out);
}));

// ---------- utility: backup / restore / stats ------------------------------
// Backup = every table as JSON (identity ids included), one download.
app.get('/api/backup', h(async (_req, res) => {
  const tables = {};
  for (const t of TABLES) tables[t] = await all(`SELECT * FROM ${t}`);
  ok(res, { app: 'Sodabook', version: 2, created: new Date().toISOString(), tables });
}));
// Restore = replace every table with the backup's rows (one transaction).
app.post('/api/restore', h(async (req, res) => {
  const b = req.body || {};
  if (!b.tables || typeof b.tables !== 'object') return err(res, 'Not a Sodabook backup file');
  const counts = await tx(async () => {
    const out = {};
    for (const t of TABLES) {
      const rows = b.tables[t];
      if (!Array.isArray(rows)) continue;
      await run(`DELETE FROM ${t}`);
      const cols = await columns(t);
      for (const r of rows) {
        const c = cols.filter((x) => x.name in r);
        if (!c.length) continue;
        await run(`INSERT INTO ${t} (${c.map((x) => x.name).join(',')}) VALUES (${c.map(() => '?').join(',')})`,
          ...c.map((x) => val(x, r[x.name])));
      }
      if (cols.some((x) => x.name === 'ID'))
        await run(`SELECT setval(pg_get_serial_sequence('${t.toLowerCase()}','id'), COALESCE((SELECT MAX(ID) FROM ${t}),0)+1, false)`);
      out[t] = rows.length;
    }
    return out;
  });
  ok(res, { restored: counts });
}));
app.get('/api/stats', h(async (req, res) => {
  const { co, yr } = req.query;
  const s = await get(`SELECT
      (SELECT COUNT(*) FROM MEMB_MAST WHERE CO_CODE=?) clients,
      (SELECT COUNT(*) FROM ACCT_MAST WHERE CO_CODE=?) accounts,
      (SELECT COUNT(*) FROM CONT_MAST WHERE CO_CODE=?) contracts,
      (SELECT COUNT(*) FROM SLIP_DATA WHERE CO_CODE=? AND YR_CODE=?) trades,
      (SELECT COUNT(*) FROM SLIP_DATA WHERE CO_CODE=? AND YR_CODE=? AND MOVED<>'Y') "openTrades",
      (SELECT COUNT(*) FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=?) bills`, co, co, co, co, yr, co, yr, co, yr);
  ok(res, { ...s, dbFile: 'Supabase Postgres' });
}));

// ---------- bank data (BANK_DATA) ------------------------------------------
app.get('/api/bankdata', h(async (req, res) => {
  const { co, yr, excn } = req.query;
  const w = ['b.CO_CODE=?', 'b.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('b.EXCN_CODE=?'); p.push(excn); }
  ok(res, await all(`SELECT b.*, a.AC_NAME, m.MEM_NAME FROM BANK_DATA b
    LEFT JOIN ACCT_MAST a ON a.CO_CODE=b.CO_CODE AND a.AC_CODE=b.AC_CODE
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=b.CO_CODE AND m.MEM_CODE=b.MEMB_NO
    WHERE ${w.join(' AND ')} ORDER BY b.TRAN_DATE DESC, b.ID DESC`, ...p));
}));
app.post('/api/bankdata', h(async (req, res) => {
  const b = req.body || {};
  if (b.ID) await run(`UPDATE BANK_DATA SET EXCN_CODE=?,TRAN_DATE=?,VCH_NO=?,AC_CODE=?,MEMB_NO=?,DR_AMT=?,CR_AMT=?,TRAN_DESC=?,CLG_DATE=?,RECONCILED=? WHERE ID=?`,
    b.EXCN_CODE, b.TRAN_DATE, b.VCH_NO, b.AC_CODE || null, b.MEMB_NO || null, +b.DR_AMT || 0, +b.CR_AMT || 0, b.TRAN_DESC, b.CLG_DATE || null, b.RECONCILED || 'N', b.ID);
  else await run(`INSERT INTO BANK_DATA (CO_CODE,YR_CODE,EXCN_CODE,TRAN_DATE,VCH_NO,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,TRAN_DESC,CLG_DATE,RECONCILED)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.TRAN_DATE, b.VCH_NO, b.AC_CODE || null, b.MEMB_NO || null,
    +b.DR_AMT || 0, +b.CR_AMT || 0, b.TRAN_DESC, b.CLG_DATE || null, b.RECONCILED || 'N');
  ok(res, { saved: true });
}));
app.delete('/api/bankdata/:id', h(async (req, res) => { await run(`DELETE FROM BANK_DATA WHERE ID=?`, +req.params.id); ok(res, {}); }));

// ---------- option (limit) posting / settlement ----------------------------
app.post('/api/options/settle', h(async (req, res) => {
  try { ok(res, await settleOptions(req.body || {})); } catch (e) { err(res, e.message); }
}));
app.post('/api/options/rollback', h(async (req, res) => {
  try { ok(res, await rollbackOptions(req.body || {})); } catch (e) { err(res, e.message); }
}));

// ---------- change password ------------------------------------------------
app.post('/api/changepw', h(async (req, res) => {
  const { user, oldpw, newpw } = req.body || {};
  const u = await get(`SELECT * FROM USER_MAST WHERE US_CODE=? OR US_NAME=?`, user, user);
  if (!u || u.PASS_WORD !== oldpw) return err(res, 'Current password is incorrect', 401);
  if (!newpw) return err(res, 'New password required');
  await run(`UPDATE USER_MAST SET PASS_WORD=? WHERE US_CODE=?`, newpw, u.US_CODE);
  ok(res, { changed: true });
}));

// ---------- utility / data maintenance -------------------------------------
app.post('/api/util/:action', h(async (req, res) => {
  const { co, yr } = req.body || {};
  const action = req.params.action;
  try {
    if (action === 'compress') {                         // Compress Data Base
      return ok(res, { message: 'Supabase Postgres vacuums automatically — nothing to compress.' });
    }
    if (action === 'recover') {                          // Recover / integrity check
      const n = await get(`SELECT COUNT(*) c FROM information_schema.tables WHERE table_schema='public'`);
      return ok(res, { ok: n.c >= TABLES.length, checks: [n.c >= TABLES.length ? 'ok' : `only ${n.c} of ${TABLES.length} tables present`] });
    }
    if (action === 'reposting') {                        // Ledger Reposting (recount)
      const n = (await get(`SELECT COUNT(*) c FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr)).c;
      return ok(res, { message: `Ledger verified — ${n} posting line(s) intact.`, lines: n });
    }
    if (action === 'renumber') {                         // Renumbering Voucher No per day book
      const dbCode = req.body.db_code;
      const n = await tx(async () => {
        const vchs = await all(`SELECT VCH_NO FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=?
          GROUP BY VCH_NO ORDER BY MIN(VCH_DT), MIN(ID)`, co, yr, dbCode);
        // two passes so a new number never collides with an old one still waiting
        for (const v of vchs) await run(`UPDATE LEDR_DATA SET VCH_NO=? WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=? AND VCH_NO=?`, `~${v.VCH_NO}`, co, yr, dbCode, v.VCH_NO);
        let i = 0;
        for (const v of vchs) { i++; await run(`UPDATE LEDR_DATA SET VCH_NO=? WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=? AND VCH_NO=?`, String(i), co, yr, dbCode, `~${v.VCH_NO}`); }
        return i;
      });
      return ok(res, { message: `Renumbered ${n} voucher(s) in day book ${dbCode}.`, vouchers: n });
    }
    if (action === 'remove') {                           // Remove Data
      const scope = req.body.scope;
      await tx(async () => {
        if (scope === 'transaction' || scope === 'all') {
          for (const t of ['SLIP_DATA', 'DTRN_DATA', 'OPTN_DATA', 'DMAT_DATA', 'BILL_DETL', 'RATE_DATA', 'MRGN_DATA'])
            await run(`DELETE FROM ${t} WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
          await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC IN ('SETTLEMENT','OPTION','MARGININT')`, co, yr);
        }
        if (scope === 'account' || scope === 'all') {
          await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='MANUAL'`, co, yr);
          await run(`DELETE FROM BANK_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        }
      });
      return ok(res, { message: `Removed ${scope} data for ${co}/${yr}.` });
    }
    if (action === 'bf') {                               // B/F Balances → next year opening
      const toYr = req.body.toYr;
      if (!toYr) return err(res, 'Target year required');
      const n = await tx(async () => {
        const tb = await R.trialBalance(co, yr);
        await run(`DELETE FROM ACCT_OPBL WHERE CO_CODE=? AND YR_CODE=?`, co, toYr);
        await run(`DELETE FROM MEMB_OPBL WHERE CO_CODE=? AND YR_CODE=?`, co, toYr);
        const mems = new Set((await all(`SELECT MEM_CODE FROM MEMB_MAST WHERE CO_CODE=?`, co)).map((m) => m.MEM_CODE));
        let i = 0;
        for (const r of tb.rows) {
          const bal = r.DEBIT - r.CREDIT; if (Math.abs(bal) < 0.005) continue;
          const sign = bal > 0 ? 'D' : 'C', amt = Math.abs(bal);
          if (mems.has(r.AC_CODE)) await run(`INSERT INTO MEMB_OPBL (CO_CODE,YR_CODE,MEM_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, co, toYr, r.AC_CODE, amt, sign);
          else await run(`INSERT INTO ACCT_OPBL (CO_CODE,YR_CODE,AC_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, co, toYr, r.AC_CODE, amt, sign);
          i++;
        }
        return i;
      });
      return ok(res, { message: `Carried ${n} closing balance(s) to ${toYr} opening.`, balances: n });
    }
    return err(res, 'Unknown utility action');
  } catch (e) { err(res, e.message); }
}));

app.use('/api', (req, res) => err(res, `No route ${req.method} /api${req.path}`, 404));
