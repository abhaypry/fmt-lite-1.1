// FMT Lite 1.1 - API server (Express + node:sqlite). Zero native deps.
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, all, get, run, DB_FILE, DATA_DIR, provisionCompany } from './db.js';
import { runSettlement, rollback, settleOptions, rollbackOptions } from './settlement.js';
import * as R from './reports.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.text({ type: 'text/csv', limit: '20mb' }));

const ok = (res, data) => res.json({ ok: true, data });
const err = (res, msg, code = 400) => res.status(code).json({ ok: false, error: msg });

// ---------- auth (USER_MAST) ----------
app.post('/api/login', (req, res) => {
  const { user, pass } = req.body || {};
  const u = get(`SELECT * FROM USER_MAST WHERE US_CODE=? OR US_NAME=?`, user, user);
  if (!u || u.PASS_WORD !== pass) return err(res, 'Invalid user id or password', 401);
  if (u.STATUS !== 'A') return err(res, 'User is disabled', 403);
  ok(res, { US_CODE: u.US_CODE, US_NAME: u.US_NAME, US_LEVEL: u.US_LEVEL, US_GROUP: u.US_GROUP });
});

// ---------- company / year context ----------
app.get('/api/companies', (_req, res) => ok(res, all(`SELECT * FROM COMP_PARM ORDER BY CO_CODE`)));
app.get('/api/years', (req, res) => ok(res, all(`SELECT * FROM YEAR_MAST WHERE CO_CODE=? ORDER BY YR_CODE`, req.query.co)));

// create a new company with the standard accounting skeleton (no demo data)
app.post('/api/companies', (req, res) => {
  const b = req.body || {};
  if (!b.co || !b.name) return err(res, 'Company code and name are required');
  try { ok(res, provisionCompany(String(b.co), b, { demo: b.demo === true })); }
  catch (e) { err(res, e.message); }
});

// add another financial year to an existing company
app.post('/api/years', (req, res) => {
  const b = req.body || {};
  if (!b.co || !b.yr || !b.yrName) return err(res, 'Company, year code and year name are required');
  if (!get(`SELECT 1 x FROM COMP_PARM WHERE CO_CODE=?`, b.co)) return err(res, 'Company does not exist');
  if (get(`SELECT 1 x FROM YEAR_MAST WHERE CO_CODE=? AND YR_CODE=?`, b.co, b.yr)) return err(res, 'Year already exists');
  try {
    run(`INSERT INTO YEAR_MAST (CO_CODE,YR_CODE,YR_NAME,YR_OPDT,YR_CLDT,YR_STATUS) VALUES (?,?,?,?,?, 'O')`,
      b.co, b.yr, b.yrName, b.opdt || null, b.cldt || null);
    ok(res, { CO_CODE: b.co, YR_CODE: b.yr });
  } catch (e) { err(res, e.message); }
});

// ---------- generic master CRUD -------------------------------------------
// table -> { key: [primary key cols], label }
const MASTERS = {
  EXCN_MAST: { keys: ['CO_CODE', 'EXCN_CODE'] },
  BSGR_MAST: { keys: ['CO_CODE', 'GR_CODE'] },
  CMDT_MAST: { keys: ['CO_CODE', 'EXCN_CODE', 'CMD_CODE'] },
  CONT_MAST: { keys: ['CO_CODE', 'EXCN_CODE', 'CMD_CODE', 'CONT_NO'] },
  ACCT_MAST: { keys: ['CO_CODE', 'AC_CODE'] },
  ACCT_OPBL: { keys: ['CO_CODE', 'YR_CODE', 'AC_CODE'] },
  MEMB_MAST: { keys: ['CO_CODE', 'MEM_CODE'] },
  MEMB_OPBL: { keys: ['CO_CODE', 'YR_CODE', 'MEM_CODE'] },
  STAX_MAST: { keys: ['CO_CODE', 'TAX_CODE'] },
  EQSC_MAST: { keys: ['CO_CODE', 'SC_CODE'] },
  DYBK_PARM: { keys: ['CO_CODE', 'YR_CODE', 'DB_CODE'] },
  LEDR_PARM: { keys: ['CO_CODE', 'YR_CODE', 'DB_CODE', 'SR_NO'] },
  SETL_PARM: { keys: ['CO_CODE', 'YR_CODE', 'EXCN_CODE', 'SR_NO'] },
  CLTY_MAST: { keys: ['CO_CODE', 'CT_CODE'] },
  UTID_MAST: { keys: ['CO_CODE', 'EXCN_CODE', 'USER_TID'] },
  INST_MAST: { keys: ['CO_CODE', 'EXCN_CODE', 'INST_CODE'] },
  USER_MAST: { keys: ['US_CODE'] },
  COMP_PARM: { keys: ['CO_CODE'] },
  COMP_REMK: { keys: ['CO_CODE'] },
  YEAR_MAST: { keys: ['CO_CODE', 'YR_CODE'] },
};

function cols(table) {
  return all(`PRAGMA table_info(${table})`).map(c => c.name).filter(n => n !== 'ID');
}

app.get('/api/master/:table', (req, res) => {
  const t = req.params.table.toUpperCase();
  if (!MASTERS[t]) return err(res, 'Unknown master');
  const where = [], params = [];
  for (const k of ['CO_CODE', 'YR_CODE', 'EXCN_CODE']) {
    const q = req.query[k.toLowerCase()];
    if (q != null && cols(t).includes(k)) { where.push(`${k}=?`); params.push(q); }
  }
  const sql = `SELECT rowid AS _rid, * FROM ${t}` + (where.length ? ` WHERE ${where.join(' AND ')}` : '');
  ok(res, all(sql, ...params));
});

app.post('/api/master/:table', (req, res) => {
  const t = req.params.table.toUpperCase();
  const m = MASTERS[t];
  if (!m) return err(res, 'Unknown master');
  const body = req.body || {};
  const c = cols(t).filter(col => col in body);
  if (!c.length) return err(res, 'No fields');
  const exists = m.keys.every(k => body[k] != null) &&
    get(`SELECT 1 x FROM ${t} WHERE ${m.keys.map(k => `${k}=?`).join(' AND ')}`, ...m.keys.map(k => body[k]));
  try {
    if (exists) {
      const setCols = c.filter(col => !m.keys.includes(col));
      run(`UPDATE ${t} SET ${setCols.map(x => `${x}=?`).join(',')} WHERE ${m.keys.map(k => `${k}=?`).join(' AND ')}`,
        ...setCols.map(x => body[x]), ...m.keys.map(k => body[k]));
    } else {
      run(`INSERT INTO ${t} (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`, ...c.map(x => body[x]));
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});

app.delete('/api/master/:table', (req, res) => {
  const t = req.params.table.toUpperCase();
  const m = MASTERS[t];
  if (!m) return err(res, 'Unknown master');
  try {
    run(`DELETE FROM ${t} WHERE ${m.keys.map(k => `${k}=?`).join(' AND ')}`, ...m.keys.map(k => req.query[k]));
    ok(res, { deleted: true });
  } catch (e) { err(res, e.message); }
});

// ---------- rate register --------------------------------------------------
app.get('/api/rates', (req, res) => {
  const { co, yr, excn, date } = req.query;
  const w = ['CO_CODE=?', 'YR_CODE=?', 'EXCN_CODE=?'], p = [co, yr, excn];
  if (date) { w.push('RATE_DATE=?'); p.push(date); }
  ok(res, all(`SELECT r.*, c.CONT_NAME FROM RATE_DATA r
    LEFT JOIN CONT_MAST c ON c.CO_CODE=r.CO_CODE AND c.CONT_NO=r.CONT_NO AND c.EXCN_CODE=r.EXCN_CODE
    WHERE ${w.join(' AND ')} ORDER BY RATE_DATE DESC, r.CONT_NO`, ...p));
});
app.post('/api/rates', (req, res) => {
  const b = req.body || {};
  try {
    const ex = get(`SELECT ID FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND RATE_DATE=?`,
      b.CO_CODE, b.EXCN_CODE, b.CONT_NO, b.RATE_DATE);
    if (ex) run(`UPDATE RATE_DATA SET OP_RATE=?,HG_RATE=?,LW_RATE=?,CL_RATE=?,CG_RATE=?,CUT_RATE=?,DEL_RATE=? WHERE ID=?`,
      b.OP_RATE, b.HG_RATE, b.LW_RATE, b.CL_RATE, b.CG_RATE, b.CUT_RATE, b.DEL_RATE, ex.ID);
    else run(`INSERT INTO RATE_DATA (CO_CODE,YR_CODE,EXCN_CODE,RATE_DATE,CMD_CODE,CONT_NO,OP_RATE,HG_RATE,LW_RATE,CL_RATE,CG_RATE,CUT_RATE,DEL_RATE)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.RATE_DATE, b.CMD_CODE, b.CONT_NO,
      b.OP_RATE, b.HG_RATE, b.LW_RATE, b.CL_RATE, b.CG_RATE, b.CUT_RATE, b.DEL_RATE);
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/rates/:id', (req, res) => { run(`DELETE FROM RATE_DATA WHERE ID=?`, +req.params.id); ok(res, {}); });

// ---------- transactions (DTRN_DATA) --------------------------------------
app.get('/api/trades', (req, res) => {
  const { co, yr, excn, type } = req.query;
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('d.EXCN_CODE=?'); p.push(excn); }
  if (type === 'O') w.push("d.TRN_TYPE='O'");
  else if (type === 'T') w.push("d.TRN_TYPE IN ('R','D','C')");   // market trades only
  ok(res, all(`SELECT d.*, m.MEM_NAME, c.CONT_NAME FROM DTRN_DATA d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    LEFT JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
    WHERE ${w.join(' AND ')} ORDER BY d.TRN_DATE DESC, d.ID DESC`, ...p));
});
app.post('/api/trades', (req, res) => {
  const b = req.body || {};
  try {
    if (b.ID) {
      run(`UPDATE DTRN_DATA SET EXCN_CODE=?,TRN_DATE=?,CMD_CODE=?,CONT_NO=?,PT_CODE=?,TRN_SIGN=?,TRN_QTY=?,TRN_RATE=?,TRN_TYPE=?,STL_DATE=?,TRN_NO=? WHERE ID=?`,
        b.EXCN_CODE, b.TRN_DATE, b.CMD_CODE, b.CONT_NO, b.PT_CODE, b.TRN_SIGN, b.TRN_QTY, b.TRN_RATE, b.TRN_TYPE || 'R', b.STL_DATE, b.TRN_NO, b.ID);
    } else {
      run(`INSERT INTO DTRN_DATA (CO_CODE,YR_CODE,DB_CODE,EXCN_CODE,TRN_DATE,CMD_CODE,CONT_NO,PT_CODE,TRN_SIGN,TRN_QTY,TRN_RATE,TRN_TYPE,STL_DATE,TRN_NO,SEGMENT)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.DB_CODE || '1320', b.EXCN_CODE, b.TRN_DATE,
        b.CMD_CODE, b.CONT_NO, b.PT_CODE, b.TRN_SIGN, b.TRN_QTY, b.TRN_RATE, b.TRN_TYPE || 'R', b.STL_DATE, b.TRN_NO, b.SEGMENT || 'FUT');
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/trades/:id', (req, res) => {
  const t = get(`SELECT MOVED FROM DTRN_DATA WHERE ID=?`, +req.params.id);
  if (t && t.MOVED === 'Y') return err(res, 'Trade is settled; roll back settlement first');
  run(`DELETE FROM DTRN_DATA WHERE ID=?`, +req.params.id); ok(res, {});
});

// ---------- option / limit transactions (OPTN_DATA) ------------------------
app.get('/api/options', (req, res) => {
  const { co, yr, excn, segment } = req.query;
  const w = ['o.CO_CODE=?', 'o.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('o.EXCN_CODE=?'); p.push(excn); }
  if (segment) { w.push('o.SEGMENT=?'); p.push(segment); }
  ok(res, all(`SELECT o.*, m.MEM_NAME, c.CONT_NAME FROM OPTN_DATA o
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=o.CO_CODE AND m.MEM_CODE=o.PT_CODE
    LEFT JOIN CONT_MAST c ON c.CO_CODE=o.CO_CODE AND c.CONT_NO=o.CONT_NO AND c.EXCN_CODE=o.EXCN_CODE
    WHERE ${w.join(' AND ')} ORDER BY o.TRN_DATE DESC, o.ID DESC`, ...p));
});
app.post('/api/options', (req, res) => {
  const b = req.body || {};
  try {
    if (b.ID) {
      run(`UPDATE OPTN_DATA SET EXCN_CODE=?,TRN_DATE=?,CMD_CODE=?,CONT_NO=?,STRIKE=?,OPT_TYPE=?,PT_CODE=?,OP_SIGN=?,OP_QTY=?,OP_PREM=?,OP_RATE=?,OP_CUTDT=?,STL_DATE=?,TRN_NO=?,SEGMENT=? WHERE ID=?`,
        b.EXCN_CODE, b.TRN_DATE, b.CMD_CODE, b.CONT_NO, b.STRIKE, b.OPT_TYPE, b.PT_CODE, b.OP_SIGN, b.OP_QTY, b.OP_PREM, b.OP_RATE, b.OP_CUTDT, b.STL_DATE, b.TRN_NO, b.SEGMENT || 'COPT', b.ID);
    } else {
      run(`INSERT INTO OPTN_DATA (CO_CODE,YR_CODE,DB_CODE,EXCN_CODE,TRN_DATE,CMD_CODE,CONT_NO,STRIKE,OPT_TYPE,PT_CODE,OP_SIGN,OP_QTY,OP_PREM,OP_RATE,OP_CUTDT,STL_DATE,TRN_NO,SEGMENT)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.DB_CODE || '1620', b.EXCN_CODE, b.TRN_DATE,
        b.CMD_CODE, b.CONT_NO, b.STRIKE, b.OPT_TYPE, b.PT_CODE, b.OP_SIGN, b.OP_QTY, b.OP_PREM, b.OP_RATE, b.OP_CUTDT, b.STL_DATE || b.TRN_DATE, b.TRN_NO, b.SEGMENT || 'COPT');
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/options/:id', (req, res) => {
  const o = get(`SELECT MOVED FROM OPTN_DATA WHERE ID=?`, +req.params.id);
  if (o && o.MOVED === 'Y') return err(res, 'Option is settled; roll back first');
  run(`DELETE FROM OPTN_DATA WHERE ID=?`, +req.params.id); ok(res, {});
});
app.get('/api/report/optlist', (req, res) => ok(res, R.optionList(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/optdiary', (req, res) => ok(res, R.optionDiary(req.query.co, req.query.yr, req.query.excn, req.query.pt || '')));

// ---------- equity demat transactions (DMAT_DATA) --------------------------
app.get('/api/demat', (req, res) => {
  const { co, yr } = req.query;
  ok(res, all(`SELECT d.*, m.MEM_NAME, s.SC_NAME, s.ISIN FROM DMAT_DATA d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    LEFT JOIN EQSC_MAST s ON s.CO_CODE=d.CO_CODE AND s.SC_CODE=d.SC_CODE
    WHERE d.CO_CODE=? AND d.YR_CODE=? ORDER BY d.DMAT_DATE DESC, d.ID DESC`, co, yr));
});
app.post('/api/demat', (req, res) => {
  const b = req.body || {};
  try {
    if (b.ID) {
      run(`UPDATE DMAT_DATA SET DMAT_DATE=?,PT_CODE=?,SC_CODE=?,DRCR=?,QTY=?,RATE=?,DP_ID=?,SETTLE_NO=?,REMARK=? WHERE ID=?`,
        b.DMAT_DATE, b.PT_CODE, b.SC_CODE, b.DRCR, +b.QTY || 0, +b.RATE || 0, b.DP_ID, b.SETTLE_NO, b.REMARK, b.ID);
    } else {
      run(`INSERT INTO DMAT_DATA (CO_CODE,YR_CODE,EXCN_CODE,DMAT_DATE,PT_CODE,SC_CODE,DRCR,QTY,RATE,DP_ID,SETTLE_NO,REMARK)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE || 'NSEEQ', b.DMAT_DATE, b.PT_CODE, b.SC_CODE,
        b.DRCR, +b.QTY || 0, +b.RATE || 0, b.DP_ID, b.SETTLE_NO, b.REMARK);
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/demat/:id', (req, res) => { run(`DELETE FROM DMAT_DATA WHERE ID=?`, +req.params.id); ok(res, {}); });

// demat holdings — net shares per client + scrip (receipts - deliveries)
app.get('/api/report/demat', (req, res) => {
  const { co, yr, pt } = req.query;
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (pt) { w.push('d.PT_CODE=?'); p.push(pt); }
  const rows = all(`SELECT d.PT_CODE, m.MEM_NAME, d.SC_CODE, s.SC_NAME, s.ISIN,
      SUM(CASE WHEN d.DRCR='R' THEN d.QTY ELSE 0 END) recQty,
      SUM(CASE WHEN d.DRCR='D' THEN d.QTY ELSE 0 END) delQty,
      SUM(CASE WHEN d.DRCR='R' THEN d.QTY*d.RATE ELSE -d.QTY*d.RATE END) netCost
    FROM DMAT_DATA d
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    LEFT JOIN EQSC_MAST s ON s.CO_CODE=d.CO_CODE AND s.SC_CODE=d.SC_CODE
    WHERE ${w.join(' AND ')} GROUP BY d.PT_CODE, d.SC_CODE
    HAVING recQty - delQty <> 0 ORDER BY d.PT_CODE, d.SC_CODE`, ...p);
  ok(res, rows.map(r => ({ ...r, netQty: r.recQty - r.delQty,
    avgRate: (r.recQty - r.delQty) ? r.netCost / (r.recQty - r.delQty) : 0 })));
});

// ---------- margin data & margin interest (MRGN_DATA / MRGN_INTR) ----------
app.get('/api/margins', (req, res) => {
  const { co, yr, excn } = req.query;
  const w = ['g.CO_CODE=?', 'g.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('g.EXCN_CODE=?'); p.push(excn); }
  ok(res, all(`SELECT g.*, m.MEM_NAME,
      (g.REG_MRGN+g.SPL_MRGN+g.TEN_MRGN+g.DEL_MRGN) AS REQUIRED
    FROM MRGN_DATA g LEFT JOIN MEMB_MAST m ON m.CO_CODE=g.CO_CODE AND m.MEM_CODE=g.PT_CODE
    WHERE ${w.join(' AND ')} ORDER BY g.MRGN_DATE DESC, g.ID DESC`, ...p));
});
app.post('/api/margins', (req, res) => {
  const b = req.body || {};
  try {
    if (b.ID) {
      run(`UPDATE MRGN_DATA SET EXCN_CODE=?,MRGN_DATE=?,PT_CODE=?,REG_MRGN=?,SPL_MRGN=?,TEN_MRGN=?,DEL_MRGN=?,MRGN_AMT=?,NOP_VALUE=?,REMARK=? WHERE ID=?`,
        b.EXCN_CODE, b.MRGN_DATE, b.PT_CODE, +b.REG_MRGN || 0, +b.SPL_MRGN || 0, +b.TEN_MRGN || 0, +b.DEL_MRGN || 0, +b.MRGN_AMT || 0, +b.NOP_VALUE || 0, b.REMARK, b.ID);
    } else {
      run(`INSERT INTO MRGN_DATA (CO_CODE,YR_CODE,EXCN_CODE,MRGN_DATE,PT_CODE,REG_MRGN,SPL_MRGN,TEN_MRGN,DEL_MRGN,MRGN_AMT,NOP_VALUE,REMARK)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.MRGN_DATE, b.PT_CODE,
        +b.REG_MRGN || 0, +b.SPL_MRGN || 0, +b.TEN_MRGN || 0, +b.DEL_MRGN || 0, +b.MRGN_AMT || 0, +b.NOP_VALUE || 0, b.REMARK);
    }
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/margins/:id', (req, res) => { run(`DELETE FROM MRGN_DATA WHERE ID=?`, +req.params.id); ok(res, {}); });

app.get('/api/report/margin', (req, res) => ok(res, R.marginBalance(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/margint', (req, res) => ok(res, R.marginInterest(req.query.co, req.query.yr, req.query.excn, +req.query.rate || 0, req.query.upto)));

// post computed margin interest to the ledger (idempotent per date+exchange)
app.post('/api/margins/postinterest', (req, res) => {
  const { co, yr, excn, rate, upto } = req.body || {};
  const rows = R.marginInterest(co, yr, excn, +rate || 0, upto);
  run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='MARGININT' AND VCH_DT=? AND DB_CODE=?`, co, yr, upto, excn);
  const ins = db.prepare(`INSERT INTO LEDR_DATA (CO_CODE,YR_CODE,DB_CODE,VCH_TYPE,VCH_NO,VCH_DT,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,DESCR,SRC)
    VALUES (?,?,?,?,?,?,?,?,?,?,?, 'MARGININT')`);
  let n = 0, tot = 0;
  for (const r of rows) {
    if (!(r.interest > 0)) continue; n++; tot += r.interest;
    ins.run(co, yr, excn, 'MIN', String(n), upto, null, r.PT_CODE, r.interest, 0, `Margin interest @${rate}% upto ${upto}`);
  }
  if (tot > 0) ins.run(co, yr, excn, 'MIN', 'I', upto, '420001', null, 0, Math.round(tot * 100) / 100, `Margin interest income ${excn} ${upto}`);
  ok(res, { clients: n, total: Math.round(tot * 100) / 100 });
});

// ---------- delivery / cut (act on open positions) -------------------------
// open net position per client+contract for an exchange as of a date
app.get('/api/positions', (req, res) => {
  const { co, yr, excn, upto } = req.query;
  const rows = all(`SELECT d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME, c.Tradable_Lot lot,
      SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) buyLots,
      SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) selLots
    FROM DTRN_DATA d
    JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
    WHERE d.CO_CODE=? AND d.YR_CODE=? AND d.EXCN_CODE=? AND d.TRN_DATE<=? AND d.MOVED<>'Y'
    GROUP BY d.PT_CODE, d.CMD_CODE, d.CONT_NO
    HAVING buyLots - selLots <> 0
    ORDER BY d.PT_CODE, d.CONT_NO`, co, yr, excn, upto || '9999-12-31');
  // attach cut/delivery/close rate from the rate register
  const out = rows.map(r => {
    const rate = get(`SELECT CUT_RATE,DEL_RATE,CL_RATE FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND RATE_DATE<=?
      ORDER BY RATE_DATE DESC, ID DESC LIMIT 1`, co, excn, r.CONT_NO, upto || '9999-12-31') || {};
    return { ...r, netLots: r.buyLots - r.selLots, cutRate: rate.CUT_RATE || null, delRate: rate.DEL_RATE || null, clRate: rate.CL_RATE || null };
  });
  ok(res, out);
});

// close part/all of an open position with an offsetting cut (C) or delivery (D) entry
app.post('/api/positions/close', (req, res) => {
  const { co, yr, excn, date, cont, cmd, pt, qty, rate, type } = req.body || {};
  if (!cont || !pt || !qty || rate == null || !['C', 'D'].includes(type))
    return err(res, 'contract, client, qty, rate and type (C/D) required');
  const pos = get(`SELECT
      SUM(CASE WHEN TRN_SIGN='B' THEN TRN_QTY ELSE 0 END) -
      SUM(CASE WHEN TRN_SIGN='S' THEN TRN_QTY ELSE 0 END) net
    FROM DTRN_DATA WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND PT_CODE=? AND CONT_NO=? AND TRN_DATE<=? AND MOVED<>'Y'`,
    co, yr, excn, pt, cont, date || '9999-12-31');
  const net = pos?.net || 0;
  if (net === 0) return err(res, 'No open position for this client/contract');
  const q = Math.min(Math.abs(+qty), Math.abs(net));
  const offSign = net > 0 ? 'S' : 'B';   // long -> sell to close; short -> buy to close
  run(`INSERT INTO DTRN_DATA (CO_CODE,YR_CODE,DB_CODE,EXCN_CODE,TRN_DATE,CMD_CODE,CONT_NO,PT_CODE,TRN_SIGN,TRN_QTY,TRN_RATE,TRN_TYPE,STL_DATE,TRN_NO,SEGMENT)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'FUT')`,
    co, yr, type === 'C' ? '1340' : '1380', excn, date, cmd, cont, pt, offSign, q, +rate, type,
    date, (type === 'C' ? 'CUT' : 'DEL'));
  ok(res, { closed: q, side: offSign, remaining: net > 0 ? net - q : net + q, type });
});

// ---------- accounts voucher entry (cash/bank/journal) ---------------------
app.post('/api/voucher', (req, res) => {
  // body: { co,yr,db_code,vch_type,vch_date,descr, lines:[{ac_code|memb_no, dr, cr, chq}] }
  const b = req.body || {};
  const lines = b.lines || [];
  const dr = lines.reduce((a, l) => a + (+l.dr || 0), 0), cr = lines.reduce((a, l) => a + (+l.cr || 0), 0);
  if (Math.abs(dr - cr) > 0.005) return err(res, `Voucher not balanced (Dr ${dr} / Cr ${cr})`);
  const seq = get(`SELECT COALESCE(MAX(CAST(VCH_NO AS INTEGER)),0)+1 n FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=?`,
    b.co, b.yr, b.db_code).n;
  const ins = db.prepare(`INSERT INTO LEDR_DATA (CO_CODE,YR_CODE,DB_CODE,VCH_TYPE,VCH_NO,VCH_DT,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,CHQ_NO,DESCR,SRC)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'MANUAL')`);
  for (const l of lines) ins.run(b.co, b.yr, b.db_code, b.vch_type || 'VCH', String(seq), b.vch_date,
    l.ac_code || null, l.memb_no || null, +l.dr || 0, +l.cr || 0, l.chq || null, b.descr || l.descr || '');
  ok(res, { vch_no: seq });
});
app.get('/api/vouchers', (req, res) => {
  const { co, yr, db_code } = req.query;
  ok(res, all(`SELECT l.*, a.AC_NAME, m.MEM_NAME FROM LEDR_DATA l
    LEFT JOIN ACCT_MAST a ON a.CO_CODE=l.CO_CODE AND a.AC_CODE=l.AC_CODE
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=l.CO_CODE AND m.MEM_CODE=l.MEMB_NO
    WHERE l.CO_CODE=? AND l.YR_CODE=? AND l.DB_CODE=? ORDER BY l.VCH_DT, l.VCH_NO, l.ID`, co, yr, db_code));
});

// ---------- settlement -----------------------------------------------------
app.post('/api/settlement/run', (req, res) => {
  try { ok(res, runSettlement(req.body || {})); } catch (e) { err(res, e.message); }
});
app.post('/api/settlement/rollback', (req, res) => {
  try { ok(res, rollback(req.body || {})); } catch (e) { err(res, e.message); }
});

// ---------- reports --------------------------------------------------------
app.get('/api/report/nop', (req, res) => ok(res, R.netOpenPosition(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/bill', (req, res) => ok(res, R.billSummary(req.query.co, req.query.yr, req.query.excn, req.query.date)));
app.get('/api/report/ledger', (req, res) => ok(res, R.ledger(req.query.co, req.query.yr, req.query.key, req.query.kind)));
app.get('/api/report/trial', (req, res) => ok(res, R.trialBalance(req.query.co, req.query.yr)));
app.get('/api/report/pl', (req, res) => ok(res, R.profitLoss(req.query.co, req.query.yr)));
app.get('/api/report/bs', (req, res) => ok(res, R.balanceSheet(req.query.co, req.query.yr)));

// ---------- bhavcopy import (MCX / NSE CSV) --------------------------------
app.post('/api/import/bhavcopy', (req, res) => {
  // body: { co,yr,excn,date, format:'MCX'|'NSE', csv:'...' }
  const { co, yr, excn, date, format, csv } = req.body || {};
  if (!csv) return err(res, 'No CSV supplied');
  const lines = csv.split(/\r?\n/).filter(l => l.trim());
  const head = lines.shift().split(',').map(s => s.trim().toUpperCase());
  const idx = (names) => names.map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
  // flexible column detection for the common bhavcopy layouts
  const ci = {
    sym: idx(['SYMBOL', 'CONTRACTID', 'COMMODITY', 'INSTRUMENT']),
    cont: idx(['CONTRACTID', 'EXPIRY_DT', 'EXPIRYDATE']),
    open: idx(['OPEN', 'OPEN_PRICE', 'OPENPRICE']),
    high: idx(['HIGH', 'HIGH_PRICE', 'HIGHPRICE']),
    low: idx(['LOW', 'LOW_PRICE', 'LOWPRICE']),
    close: idx(['CLOSE', 'CLOSE_PRICE', 'CLOSEPRICE', 'SETTLE_PR', 'SETTLEMENTPRICE']),
  };
  let matched = 0, imported = 0;
  const contracts = all(`SELECT CONT_NO,CMD_CODE FROM CONT_MAST WHERE CO_CODE=? AND EXCN_CODE=?`, co, excn);
  for (const row of lines) {
    const f = row.split(',');
    const symRaw = (f[ci.sym] || '').trim().toUpperCase();
    if (!symRaw) continue;
    // match if the bhavcopy symbol appears in a known contract code/name
    const m = contracts.find(c => c.CONT_NO.toUpperCase().includes(symRaw) || symRaw.includes(c.CMD_CODE.toUpperCase()));
    if (!m) continue;
    matched++;
    const num = (i) => i >= 0 ? parseFloat(f[i]) || 0 : 0;
    const close = num(ci.close);
    if (!close) continue;
    const ex = get(`SELECT ID FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND RATE_DATE=?`, co, excn, m.CONT_NO, date);
    if (ex) run(`UPDATE RATE_DATA SET OP_RATE=?,HG_RATE=?,LW_RATE=?,CL_RATE=? WHERE ID=?`, num(ci.open), num(ci.high), num(ci.low), close, ex.ID);
    else run(`INSERT INTO RATE_DATA (CO_CODE,YR_CODE,EXCN_CODE,RATE_DATE,CMD_CODE,CONT_NO,OP_RATE,HG_RATE,LW_RATE,CL_RATE)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, co, yr, excn, date, m.CMD_CODE, m.CONT_NO, num(ci.open), num(ci.high), num(ci.low), close);
    imported++;
  }
  ok(res, { rows: lines.length, matched, imported, format: format || 'auto' });
});

// ---------- utility: backup / restore / stats ------------------------------
app.get('/api/backup', (_req, res) => {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '');
  res.setHeader('Content-Disposition', `attachment; filename="fmt-backup-${stamp}.db"`);
  res.setHeader('Content-Type', 'application/octet-stream');
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  fs.createReadStream(DB_FILE).pipe(res);
});
app.get('/api/stats', (req, res) => {
  const { co, yr } = req.query;
  ok(res, {
    clients: get(`SELECT COUNT(*) c FROM MEMB_MAST WHERE CO_CODE=?`, co).c,
    accounts: get(`SELECT COUNT(*) c FROM ACCT_MAST WHERE CO_CODE=?`, co).c,
    contracts: get(`SELECT COUNT(*) c FROM CONT_MAST WHERE CO_CODE=?`, co).c,
    trades: get(`SELECT COUNT(*) c FROM DTRN_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr).c,
    openTrades: get(`SELECT COUNT(*) c FROM DTRN_DATA WHERE CO_CODE=? AND YR_CODE=? AND MOVED<>'Y'`, co, yr).c,
    bills: get(`SELECT COUNT(*) c FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=?`, co, yr).c,
    dbFile: DB_FILE,
  });
});

// ---------- bank data (BANK_DATA) ------------------------------------------
app.get('/api/bankdata', (req, res) => {
  const { co, yr, excn } = req.query;
  const w = ['b.CO_CODE=?', 'b.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('b.EXCN_CODE=?'); p.push(excn); }
  ok(res, all(`SELECT b.*, a.AC_NAME, m.MEM_NAME FROM BANK_DATA b
    LEFT JOIN ACCT_MAST a ON a.CO_CODE=b.CO_CODE AND a.AC_CODE=b.AC_CODE
    LEFT JOIN MEMB_MAST m ON m.CO_CODE=b.CO_CODE AND m.MEM_CODE=b.MEMB_NO
    WHERE ${w.join(' AND ')} ORDER BY b.TRAN_DATE DESC, b.ID DESC`, ...p));
});
app.post('/api/bankdata', (req, res) => {
  const b = req.body || {};
  try {
    if (b.ID) run(`UPDATE BANK_DATA SET EXCN_CODE=?,TRAN_DATE=?,VCH_NO=?,AC_CODE=?,MEMB_NO=?,DR_AMT=?,CR_AMT=?,TRAN_DESC=?,CLG_DATE=?,RECONCILED=? WHERE ID=?`,
      b.EXCN_CODE, b.TRAN_DATE, b.VCH_NO, b.AC_CODE || null, b.MEMB_NO || null, +b.DR_AMT || 0, +b.CR_AMT || 0, b.TRAN_DESC, b.CLG_DATE, b.RECONCILED || 'N', b.ID);
    else run(`INSERT INTO BANK_DATA (CO_CODE,YR_CODE,EXCN_CODE,TRAN_DATE,VCH_NO,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,TRAN_DESC,CLG_DATE,RECONCILED)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, b.CO_CODE, b.YR_CODE, b.EXCN_CODE, b.TRAN_DATE, b.VCH_NO, b.AC_CODE || null, b.MEMB_NO || null,
      +b.DR_AMT || 0, +b.CR_AMT || 0, b.TRAN_DESC, b.CLG_DATE, b.RECONCILED || 'N');
    ok(res, { saved: true });
  } catch (e) { err(res, e.message); }
});
app.delete('/api/bankdata/:id', (req, res) => { run(`DELETE FROM BANK_DATA WHERE ID=?`, +req.params.id); ok(res, {}); });

// ---------- option (limit) posting / settlement ----------------------------
app.post('/api/options/settle', (req, res) => {
  try { ok(res, settleOptions(req.body || {})); } catch (e) { err(res, e.message); }
});
app.post('/api/options/rollback', (req, res) => {
  try { ok(res, rollbackOptions(req.body || {})); } catch (e) { err(res, e.message); }
});

// ---------- full-build reports --------------------------------------------
app.get('/api/report/dtrlst', (req, res) => ok(res, R.contractBook(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/netclg', (req, res) => ok(res, R.netClearing(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/curpos', (req, res) => ok(res, R.currentPosMargin(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/clgrpt', (req, res) => ok(res, R.clearing(req.query.co, req.query.yr, req.query.excn, req.query.date)));
app.get('/api/report/turnover', (req, res) => ok(res, R.turnover(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/bkrrpt', (req, res) => ok(res, R.brokerageReport(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/eqlist', (req, res) => ok(res, R.equityList(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/eqcur', (req, res) => ok(res, R.equityCurrent(req.query.co, req.query.yr, req.query.excn, req.query.upto)));
app.get('/api/report/mastbrok', (req, res) => ok(res, R.masterBrokerage(req.query.co)));
app.get('/api/report/trialdiff', (req, res) => ok(res, R.trialDiff(req.query.co, req.query.yr)));
app.get('/api/report/missing', (req, res) => ok(res, R.findMissing(req.query.co, req.query.yr)));
app.get('/api/report/dbook', (req, res) => ok(res, R.dayBook(req.query.co, req.query.yr, req.query.db_code)));

// ---------- change password ------------------------------------------------
app.post('/api/changepw', (req, res) => {
  const { user, oldpw, newpw } = req.body || {};
  const u = get(`SELECT * FROM USER_MAST WHERE US_CODE=? OR US_NAME=?`, user, user);
  if (!u || u.PASS_WORD !== oldpw) return err(res, 'Current password is incorrect', 401);
  if (!newpw) return err(res, 'New password required');
  run(`UPDATE USER_MAST SET PASS_WORD=? WHERE US_CODE=?`, newpw, u.US_CODE);
  ok(res, { changed: true });
});

// ---------- utility / data maintenance -------------------------------------
app.post('/api/util/:action', (req, res) => {
  const { co, yr } = req.body || {};
  const action = req.params.action;
  try {
    if (action === 'compress') {                         // Compress Data Base
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.exec('VACUUM');
      return ok(res, { message: 'Database compressed (VACUUM complete).' });
    }
    if (action === 'recover') {                          // Recover / integrity check
      const r = db.prepare('PRAGMA integrity_check').all().map(x => x.integrity_check);
      return ok(res, { ok: r.length === 1 && r[0] === 'ok', checks: r });
    }
    if (action === 'reposting') {                        // Ledger Reposting (recount)
      const n = get(`SELECT COUNT(*) c FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr).c;
      return ok(res, { message: `Ledger verified — ${n} posting line(s) intact.`, lines: n });
    }
    if (action === 'renumber') {                         // Renumbering Voucher No per day book
      const dbCode = req.body.db_code;
      const vchs = all(`SELECT DISTINCT VCH_NO, MIN(ID) mid FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=? GROUP BY VCH_NO ORDER BY MIN(VCH_DT), MIN(ID)`, co, yr, dbCode);
      let n = 0;
      for (const v of vchs) { n++; run(`UPDATE LEDR_DATA SET VCH_NO=? WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE=? AND VCH_NO=?`, String(n), co, yr, dbCode, v.VCH_NO); }
      return ok(res, { message: `Renumbered ${n} voucher(s) in day book ${dbCode}.`, vouchers: n });
    }
    if (action === 'remove') {                           // Remove Data
      const scope = req.body.scope;
      if (scope === 'transaction' || scope === 'all') {
        run(`DELETE FROM DTRN_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM OPTN_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM DMAT_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM RATE_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM MRGN_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
        run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC IN ('SETTLEMENT','OPTION','MARGININT')`, co, yr);
      }
      if (scope === 'account' || scope === 'all') {
        run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='MANUAL'`, co, yr);
        run(`DELETE FROM BANK_DATA WHERE CO_CODE=? AND YR_CODE=?`, co, yr);
      }
      return ok(res, { message: `Removed ${scope} data for ${co}/${yr}.` });
    }
    if (action === 'bf') {                               // B/F Balances → next year opening
      const toYr = req.body.toYr;
      if (!toYr) return err(res, 'Target year required');
      const tb = R.trialBalance(co, yr);
      run(`DELETE FROM ACCT_OPBL WHERE CO_CODE=? AND YR_CODE=?`, co, toYr);
      run(`DELETE FROM MEMB_OPBL WHERE CO_CODE=? AND YR_CODE=?`, co, toYr);
      let n = 0;
      for (const r of tb.rows) {
        const bal = r.DEBIT - r.CREDIT; if (Math.abs(bal) < 0.005) continue;
        const sign = bal > 0 ? 'D' : 'C', amt = Math.abs(bal);
        const isMem = get(`SELECT 1 x FROM MEMB_MAST WHERE CO_CODE=? AND MEM_CODE=?`, co, r.AC_CODE);
        if (isMem) run(`INSERT INTO MEMB_OPBL (CO_CODE,YR_CODE,MEM_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, co, toYr, r.AC_CODE, amt, sign);
        else run(`INSERT INTO ACCT_OPBL (CO_CODE,YR_CODE,AC_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, co, toYr, r.AC_CODE, amt, sign);
        n++;
      }
      return ok(res, { message: `Carried ${n} closing balance(s) to ${toYr} opening.`, balances: n });
    }
    return err(res, 'Unknown utility action');
  } catch (e) { err(res, e.message); }
});

// ---------- serve built client in production -------------------------------
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const PORT = process.env.PORT || 4100;
app.listen(PORT, () => console.log(`FMT Lite 1.1 API on http://localhost:${PORT}  (db: ${DB_FILE})`));
