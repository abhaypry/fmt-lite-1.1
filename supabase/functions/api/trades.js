// Sodabook - trade slips (SLIP_DATA), the way FMT Pro keeps them.
// One day of one day book is loaded, edited in a grid and saved as a whole,
// as FMT Pro's Daily Transaction screen does (Save = the whole grid,
// Delete = the whole day, Del. Item = one line).
import { all, get, run, tx } from './db.js';

/* SLIP_DATA under the names the reports and the settlement read
   (d.PT_CODE, d.TRN_SIGN, d.TRN_QTY, d.TRN_RATE, d.TRN_DATE, d.TRN_TYPE ...).
   db.js gives the lower-case aliases their upper-case spelling back. */
export const TRD = `(SELECT ID, CO_CODE, YR_CODE, DB_CODE, EXCN_CODE, CMD_TYPE, CMD_CODE, CONT_NO, SR_NO, STL_DATE, MOVED, SEGMENT,
    SLIP_TYPE, LOT_SIZE, SEL_BKRG_AMT, BUY_BKRG_AMT, SEL_BKRG_OPT, BUY_BKRG_OPT,
    SLIP_DT AS trn_date, MEMB_NO AS pt_code, MEM_NO AS pt_code1, BUY_SELL AS trn_sign,
    SL_QTY AS trn_qty, SL_RATE AS trn_rate, TRADE_NO AS trn_no,
    CASE SLIP_TYPE WHEN 'C' THEN 'C' WHEN 'K' THEN 'O' WHEN 'D' THEN 'D' ELSE 'R' END AS trn_type
  FROM SLIP_DATA)`;

/* The contract of a trade / rate / option row (alias a) as `c`. FMT Pro's contract number is
   the expiry date (2026-08-05), so many symbols share it: the symbol is part of the match, and
   of a symbol's futures and options contracts (FUTSTK / OPTSTK) the row's own type comes first. */
export const contJoin = (a, { inner = false, option = false } = {}) =>
  `${inner ? '' : 'LEFT '}JOIN LATERAL (SELECT * FROM CONT_MAST k WHERE k.CO_CODE=${a}.CO_CODE AND k.EXCN_CODE=${a}.EXCN_CODE
     AND k.CONT_NO=${a}.CONT_NO AND (COALESCE(${a}.CMD_CODE, '')='' OR k.CMD_CODE=${a}.CMD_CODE)
     ORDER BY ${option ? "(k.CMD_TYPE LIKE 'OPT%') DESC" : `(k.CMD_TYPE IS NOT DISTINCT FROM ${a}.CMD_TYPE) DESC, (k.CMD_TYPE LIKE 'OPT%')`}, k.CMD_CODE
     LIMIT 1) c ON TRUE`;

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const r4 = (n) => Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
const num = (v) => (v === '' || v == null || Number.isNaN(+v) ? null : +v);
const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

/* What a day book holds, from its number (1321 → 1320 client ...). */
export function bookKind(db) {
  const base = Math.floor(+db / 10) * 10;
  const k = {
    1320: { pair: true, brok: true }, 1330: { pair: true, exch: true },
    1340: { slip: 'C' }, 1350: { slip: 'K' }, 1380: { slip: 'D' },
    2020: { pair: true, brok: true, eq: true }, 2030: { pair: true, exch: true, eq: true },
  }[base];
  return k ? { ...k, base: String(base) } : null;
}

/* Client brokerage rule (Client Master → Brokerage Detail): the rows of the latest
   date on/before the trade date, the most specific match first (symbol, then
   instrument type, then the whole exchange). */
export function brokRules() {
  const cache = new Map();
  return async (co, excn, pt, date, cmd, type) => {
    const key = pt + '|' + excn + '|' + date;
    if (!cache.has(key)) {
      const d = await get(`SELECT MAX(MEM_DATE) d FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND EXCN_CODE=? AND MEM_DATE<=?`, co, pt, excn, date);
      cache.set(key, d && d.d ? await all(`SELECT * FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND EXCN_CODE=? AND MEM_DATE=? ORDER BY SR_NO`,
        co, pt, excn, d.d) : []);
    }
    const rows = cache.get(key);
    return rows.find((r) => r.CMD_CODE && r.CMD_CODE === cmd)
      || rows.find((r) => !r.CMD_CODE && r.CMD_TYPE && r.CMD_TYPE === type)
      || rows.find((r) => !r.CMD_CODE && !r.CMD_TYPE) || null;
  };
}

/* Brokerage of one side of a line, as FMT Pro stores it on the row.
   COM_OPT S = on sells only, B = on buys only, else both sides.
   CAL_MTHD Q = per lot (OPT 'Q'), else on value (OPT 'P', rate per unit). */
function brokOf(rule, side, qty, rate, lot) {
  if (!rule || (rule.COM_OPT === 'S' && side === 'B') || (rule.COM_OPT === 'B' && side === 'S')) return null;
  const per = rule.COM_PER || 1;
  if (rule.CAL_MTHD === 'Q') {
    const r = rule.COM_RATE / per;
    return { rate: r4(r), amt: r2(qty * r), opt: 'Q', mthd: rule.COM_OPT || '' };
  }
  const r = rate * rule.COM_RATE / per;               // per unit, like FMT Pro's 3010 × 0.05 % = 1.505
  return { rate: r4(r), amt: r2(qty * lot * r), opt: 'P', mthd: rule.COM_OPT || '' };
}

/* The day's slips of one day book, as grid lines.
   Rows saved before day books were per exchange (1320 / 1330 ...) are shown too;
   saving the day moves them under the exchange's own day book. */
export async function loadDay({ co, yr, db, excn, date }) {
  const kind = bookKind(db);
  if (!kind) throw new Error('Unknown day book ' + db);
  const rows = await all(`SELECT * FROM SLIP_DATA WHERE CO_CODE=? AND YR_CODE=? AND DB_CODE IN (?, ?) AND EXCN_CODE=? AND SLIP_DT=?
    ORDER BY SR_NO, ID`, co, yr, String(db), kind.base, excn, date);
  const lines = [];
  if (kind.pair) {
    const bySr = new Map();
    for (const r of rows) {
      const n = r.SR_NO > 5000 ? r.SR_NO - 5000 : r.SR_NO;
      if (!bySr.has(n)) bySr.set(n, { sr: n });
      const l = bySr.get(n);
      if (r.BUY_SELL === 'S') l.SELLER = r.MEMB_NO; else l.BUYER = r.MEMB_NO;
      if (!l.SELLER && r.BUY_SELL === 'B' && r.MEM_NO) l.SELLER = r.MEM_NO;
      if (!l.BUYER && r.BUY_SELL === 'S' && r.MEM_NO) l.BUYER = r.MEM_NO;
      Object.assign(l, { CMD_CODE: r.CMD_CODE, CONT_NO: r.CONT_NO, QTY: r.SL_QTY, RATE: r.SL_RATE, TYPE: r.SLIP_TYPE === 'D' ? 'D' : 'T',
        TRADE_NO: r.TRADE_NO, TRADE_TIME: r.TRADE_TIME, ODR_NO: r.ODR_NO });
      if (r.MOVED === 'Y') l.moved = true;
    }
    lines.push(...[...bySr.values()].sort((a, b) => a.sr - b.sr));
  } else {
    for (const r of rows) lines.push({ sr: r.SR_NO, CMD_CODE: r.CMD_CODE, CONT_NO: r.CONT_NO, SIGN: r.BUY_SELL, QTY: r.SL_QTY,
      RATE: r.SL_RATE, PT: r.MEMB_NO, TRADE_NO: r.TRADE_NO, TRADE_TIME: r.TRADE_TIME, moved: r.MOVED === 'Y' });
  }
  return { lines, settled: rows.some((r) => r.MOVED === 'Y') };
}

const dayWhere = `CO_CODE=? AND YR_CODE=? AND DB_CODE IN (?, ?) AND EXCN_CODE=? AND SLIP_DT=?`;

/* Save the whole day of a day book: the grid replaces what was there. */
export async function saveDay({ co, yr, db, excn, date, lines, user }) {
  const kind = bookKind(db);
  if (!kind) throw new Error('Unknown day book ' + db);
  const args = [co, yr, String(db), kind.base, excn, date];
  // check every line first, so nothing is half saved
  const clean = [];
  (lines || []).forEach((l, i) => {
    const n = i + 1;
    if (!l.CONT_NO && !l.QTY) return;                                   // empty row
    if (!l.CONT_NO) throw new Error(`Line ${n}: ${kind.eq ? 'Script' : 'Cont.No'} is required`);
    if (!(num(l.QTY) > 0)) throw new Error(`Line ${n}: Qty is required`);
    if (num(l.RATE) == null) throw new Error(`Line ${n}: Rate is required`);
    if (kind.pair && !l.SELLER && !l.BUYER) throw new Error(`Line ${n}: enter the Seller or the Buyer`);
    if (!kind.pair && !l.PT) throw new Error(`Line ${n}: Client Code is required`);
    if (!kind.pair && !['B', 'S'].includes(l.SIGN)) throw new Error(`Line ${n}: Sel/Buy must be S or B`);
    clean.push(l);
  });
  return tx(async () => {
    const old = await all(`SELECT MOVED, ADD_USID, ADD_DATE FROM SLIP_DATA WHERE ${dayWhere}`, ...args);
    if (old.some((r) => r.MOVED === 'Y')) throw new Error('This day is settled; roll back the settlement first');
    await run(`DELETE FROM SLIP_DATA WHERE ${dayWhere}`, ...args);
    // futures contracts by symbol + contract number (FMT Pro's contract number is the expiry date)
    const conts = new Map((await all(`SELECT CONT_NO, CMD_CODE, CMD_TYPE, Tradable_Lot FROM CONT_MAST WHERE CO_CODE=? AND EXCN_CODE=?
      ORDER BY (CMD_TYPE LIKE 'OPT%') DESC`, co, excn)).map((c) => [c.CMD_CODE + '|' + c.CONT_NO, c]));
    const rule = brokRules();
    const added = old[0] || { ADD_USID: user, ADD_DATE: stamp() };
    const edit = old.length ? [user, stamp()] : [null, null];
    const ins = (o) => {
      const cols = Object.keys(o);
      return run(`INSERT INTO SLIP_DATA (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...cols.map((c) => o[c]));
    };
    let n = 0;
    for (const l of clean) {
      n += 1;
      const c = conts.get((l.CMD_CODE || '') + '|' + l.CONT_NO) || {};
      const lot = kind.eq ? 1 : (c.Tradable_Lot || 1);
      const qty = num(l.QTY), rate = num(l.RATE);
      const cmd = kind.eq ? l.CONT_NO : (c.CMD_CODE || l.CMD_CODE);
      const type = kind.eq ? 'EQ' : (c.CMD_TYPE || null);
      const base = {
        CO_CODE: co, YR_CODE: yr, DB_CODE: String(db), EXCN_CODE: excn, CMD_TYPE: type, CMD_CODE: cmd, CONT_NO: l.CONT_NO,
        SLIP_DT: date, STL_DATE: date, SL_QTY: qty, SL_RATE: rate, BUY_RATE: rate, SIR_AMT: r2(qty * rate), BUY_SIR: r2(qty * rate),
        TRADE_NO: l.TRADE_NO || null, TRADE_TIME: l.TRADE_TIME || null, ODR_NO: l.ODR_NO || null, LOT_SIZE: lot,
        SEGMENT: kind.eq ? 'EQ' : 'FUT', MOVED: 'N', ADD_USID: added.ADD_USID, ADD_DATE: added.ADD_DATE, EDIT_USID: edit[0], EDIT_DATE: edit[1],
      };
      if (kind.pair) {
        const slip = kind.eq && l.TYPE === 'D' ? 'D' : null;
        for (const [side, pt, other, sr] of [['S', l.SELLER, l.BUYER, n], ['B', l.BUYER, l.SELLER, 5000 + n]]) {
          if (!pt) continue;
          const b = kind.brok ? brokOf(await rule(co, excn, pt, date, cmd, type), side, qty, rate, lot) : null;
          const pre = side === 'S' ? 'SEL' : 'BUY';
          await ins({ ...base, SR_NO: sr, TRN_NO: String(sr), BUY_SELL: side, MEMB_NO: pt, MEM_NO: other || null, SLIP_TYPE: slip,
            ...(b ? { [pre + '_BKRG_RATE']: b.rate, [pre + '_BKRG_AMT']: b.amt, [pre + '_BKRG_OPT']: b.opt, [pre + '_BKRG_MTHD']: b.mthd } : {}) });
        }
      } else {
        await ins({ ...base, SR_NO: n, TRN_NO: String(n), BUY_SELL: l.SIGN, MEMB_NO: l.PT, SLIP_TYPE: kind.slip });
      }
    }
    return { lines: n };
  });
}

/* Delete the whole day of a day book (FMT Pro's Delete button). */
export async function deleteDay({ co, yr, db, excn, date }) {
  const kind = bookKind(db);
  if (!kind) throw new Error('Unknown day book ' + db);
  const args = [co, yr, String(db), kind.base, excn, date];
  return tx(async () => {
    const old = await all(`SELECT MOVED FROM SLIP_DATA WHERE ${dayWhere}`, ...args);
    if (old.some((r) => r.MOVED === 'Y')) throw new Error('This day is settled; roll back the settlement first');
    const r = await run(`DELETE FROM SLIP_DATA WHERE ${dayWhere}`, ...args);
    return { deleted: r.changes };
  });
}

/* Clients with no brokerage detail for an exchange — FMT Pro warns
   "Brokerage and Margine not define for this Client" when one is entered. */
export async function clientsWithBrokerage(co, excn) {
  return (await all(`SELECT DISTINCT MEM_CODE FROM COMM_MAST WHERE CO_CODE=? AND EXCN_CODE=?`, co, excn)).map((r) => r.MEM_CODE);
}

/* ---------- Net Open Position: the trades behind one position, Edit Item / Del. Item ----------
   A position is client + symbol + contract. Edit and delete go through the day of the trade's
   day book (load → change the line → save), so the pair line and its brokerage stay right. */
export async function positionTrades({ co, yr, excn, pt, cmd, cont, upto }) {
  return all(`SELECT s.ID, s.SLIP_DT, s.DB_CODE, s.SR_NO, s.BUY_SELL, s.SL_QTY, s.SL_RATE, s.MEMB_NO, s.MEM_NO, s.SLIP_TYPE,
      s.TRADE_NO, s.CMD_CODE, s.CONT_NO, m.MEM_NAME "otherName"
    FROM SLIP_DATA s LEFT JOIN MEMB_MAST m ON m.CO_CODE=s.CO_CODE AND m.MEM_CODE=s.MEM_NO
    WHERE s.CO_CODE=? AND s.YR_CODE=? AND s.EXCN_CODE=? AND s.MEMB_NO=? AND s.CONT_NO=? AND (?='' OR s.CMD_CODE=?)
      AND s.SLIP_DT<=? AND s.MOVED<>'Y'
    ORDER BY s.SLIP_DT, s.DB_CODE, s.SR_NO`, co, yr, excn, pt, cont, cmd || '', cmd || '', upto || '9999-12-31');
}

async function withLine(id, user, change) {
  const r = await get(`SELECT * FROM SLIP_DATA WHERE ID=?`, +id);
  if (!r) throw new Error('This trade no longer exists — refresh the report');
  if (r.MOVED === 'Y') throw new Error('This trade is settled; roll back the settlement first');
  const day = { co: r.CO_CODE, yr: r.YR_CODE, db: r.DB_CODE, excn: r.EXCN_CODE, date: String(r.SLIP_DT).slice(0, 10) };
  const { lines } = await loadDay(day);
  const kind = bookKind(r.DB_CODE);
  const sr = kind.pair && r.SR_NO > 5000 ? r.SR_NO - 5000 : r.SR_NO;
  const i = lines.findIndex((l) => l.sr === sr);
  if (i < 0) throw new Error('Trade line not found');
  const next = change(lines, i);
  return saveDay({ ...day, lines: next, user });
}

export const editTradeLine = ({ id, qty, rate, user }) => {
  if (!(num(qty) > 0)) throw new Error('Quantity Should not be Zero');
  if (num(rate) == null) throw new Error('Rate is required');
  return withLine(id, user, (lines, i) => lines.map((l, j) => (j === i ? { ...l, QTY: num(qty), RATE: num(rate) } : l)));
};
export const deleteTradeLine = ({ id, user }) => withLine(id, user, (lines, i) => lines.filter((_, j) => j !== i));
