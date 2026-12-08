// FMT Lite 1.1 - report builders (maps to the original REPORTS menu).
import { all, get } from './db.js';
import { TRD } from './trades.js';

const END = '9999-12-31';
const r2 = (n) => Math.round(n * 100) / 100;

// latest close/cut/delivery rate on or before a date, for every contract of an exchange
export async function latestRates(co, excn, upto) {
  const rows = await all(
    `SELECT DISTINCT ON (CONT_NO) CONT_NO, CL_RATE, CUT_RATE, DEL_RATE FROM RATE_DATA
      WHERE CO_CODE=? AND EXCN_CODE=? AND RATE_DATE<=?
      ORDER BY CONT_NO, RATE_DATE DESC, ID DESC`, co, excn, upto || END);
  return new Map(rows.map((r) => [r.CONT_NO, r]));
}

// Net Open Position ("Oliya") — open qty per client+contract from unsettled trades
export async function netOpenPosition(co, yr, excn, upto) {
  const rows = await all(
    `SELECT d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME,
            SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) "buyLots",
            SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) "selLots",
            SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY*d.TRN_RATE*c.Tradable_Lot ELSE 0 END) "buyVal",
            SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY*d.TRN_RATE*c.Tradable_Lot ELSE 0 END) "selVal"
       FROM ${TRD} d
       JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
      WHERE d.CO_CODE=? AND d.YR_CODE=? AND d.EXCN_CODE=? AND d.TRN_DATE<=? AND d.MOVED<>'Y'
      GROUP BY d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME
      ORDER BY d.PT_CODE, d.CONT_NO`, co, yr, excn, upto || END);
  return rows.map((r) => ({ ...r, netLots: r.buyLots - r.selLots, netVal: r.buyVal - r.selVal }));
}

// Open positions with the cut / delivery / close rate (Cut & Delivery screens)
export async function openPositions(co, yr, excn, upto) {
  const rows = await all(
    `SELECT d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME, c.Tradable_Lot lot,
        SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) "buyLots",
        SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) "selLots"
      FROM ${TRD} d
      JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
      LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
      WHERE d.CO_CODE=? AND d.YR_CODE=? AND d.EXCN_CODE=? AND d.TRN_DATE<=? AND d.MOVED<>'Y'
      GROUP BY d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME, c.Tradable_Lot
      HAVING SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) - SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) <> 0
      ORDER BY d.PT_CODE, d.CONT_NO`, co, yr, excn, upto || END);
  const rates = await latestRates(co, excn, upto);
  return rows.map((r) => {
    const rate = rates.get(r.CONT_NO) || {};
    return { ...r, netLots: r.buyLots - r.selLots, cutRate: rate.CUT_RATE || null, delRate: rate.DEL_RATE || null, clRate: rate.CL_RATE || null };
  });
}

// Bill / contract-note summary for a settlement
export async function billSummary(co, yr, excn, stlDate) {
  const rows = await all(
    `SELECT b.*, m.MEM_NAME FROM BILL_DETL b
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=b.CO_CODE AND m.MEM_CODE=b.PT_CODE
      WHERE b.CO_CODE=? AND b.YR_CODE=? AND b.EXCN_CODE=? AND b.STL_DATE=?
      ORDER BY b.PT_CODE, b.CONT_NO`, co, yr, excn, stlDate);
  const tot = rows.reduce((a, r) => {
    a.profit += r.PROFIT; a.brokerage += r.BROKERAGE; a.stt += r.STT;
    a.exch += r.EXCH_CHG; a.stamp += r.STAMP; a.serv += r.SER_TAX; a.net += r.NET_AMT; return a;
  }, { profit: 0, brokerage: 0, stt: 0, exch: 0, stamp: 0, serv: 0, net: 0 });
  return { rows, tot };
}

// Option List — net open option position per client + contract + strike + type
export async function optionList(co, yr, excn, upto) {
  const rows = await all(
    `SELECT o.PT_CODE, MAX(m.MEM_NAME) "MEM_NAME", MAX(o.CMD_CODE) "CMD_CODE", o.CONT_NO, MAX(c.CONT_NAME) "CONT_NAME", o.STRIKE, o.OPT_TYPE,
            SUM(CASE WHEN o.OP_SIGN='B' THEN o.OP_QTY ELSE 0 END) "buyLots",
            SUM(CASE WHEN o.OP_SIGN='S' THEN o.OP_QTY ELSE 0 END) "selLots",
            SUM(CASE WHEN o.OP_SIGN='B' THEN o.OP_QTY*o.OP_PREM*COALESCE(c.Tradable_Lot,1) ELSE 0 END) "buyPrem",
            SUM(CASE WHEN o.OP_SIGN='S' THEN o.OP_QTY*o.OP_PREM*COALESCE(c.Tradable_Lot,1) ELSE 0 END) "selPrem"
       FROM OPTN_DATA o
       LEFT JOIN CONT_MAST c ON c.CO_CODE=o.CO_CODE AND c.CONT_NO=o.CONT_NO AND c.EXCN_CODE=o.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=o.CO_CODE AND m.MEM_CODE=o.PT_CODE
      WHERE o.CO_CODE=? AND o.YR_CODE=? AND o.EXCN_CODE=? AND o.TRN_DATE<=? AND o.MOVED<>'Y'
      GROUP BY o.PT_CODE, o.CONT_NO, o.STRIKE, o.OPT_TYPE
      ORDER BY o.PT_CODE, o.CONT_NO, o.OPT_TYPE, o.STRIKE`, co, yr, excn, upto || END);
  return rows.map((r) => ({ ...r, netLots: r.buyLots - r.selLots, netPrem: r.buyPrem - r.selPrem }));
}

// Option Diary — chronological option trades (optionally one client)
export async function optionDiary(co, yr, excn, pt) {
  const w = ['o.CO_CODE=?', 'o.YR_CODE=?', 'o.EXCN_CODE=?'], p = [co, yr, excn];
  if (pt) { w.push('o.PT_CODE=?'); p.push(pt); }
  return (await all(
    `SELECT o.*, m.MEM_NAME, c.CONT_NAME, COALESCE(c.Tradable_Lot,1) lot
       FROM OPTN_DATA o
       LEFT JOIN CONT_MAST c ON c.CO_CODE=o.CO_CODE AND c.CONT_NO=o.CONT_NO AND c.EXCN_CODE=o.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=o.CO_CODE AND m.MEM_CODE=o.PT_CODE
      WHERE ${w.join(' AND ')} ORDER BY o.TRN_DATE, o.ID`, ...p))
    .map((r) => ({ ...r, premVal: r.OP_QTY * r.OP_PREM * r.lot }));
}

// Margin Balance — latest margin entry per client: required vs collected
export async function marginBalance(co, yr, excn, upto) {
  const rows = await all(
    `SELECT g.*, m.MEM_NAME FROM MRGN_DATA g
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=g.CO_CODE AND m.MEM_CODE=g.PT_CODE
      WHERE g.CO_CODE=? AND g.YR_CODE=? AND g.EXCN_CODE=? AND g.MRGN_DATE<=?
      ORDER BY g.PT_CODE, g.MRGN_DATE DESC, g.ID DESC`, co, yr, excn, upto || END);
  const seen = new Set(); const out = [];
  for (const r of rows) {
    if (seen.has(r.PT_CODE)) continue; seen.add(r.PT_CODE);
    const required = (r.REG_MRGN || 0) + (r.SPL_MRGN || 0) + (r.TEN_MRGN || 0) + (r.DEL_MRGN || 0);
    const bal = (r.MRGN_AMT || 0) - required;        // + excess, - shortfall
    out.push({ PT_CODE: r.PT_CODE, MEM_NAME: r.MEM_NAME, MRGN_DATE: r.MRGN_DATE, required,
      collected: r.MRGN_AMT || 0, NOP_VALUE: r.NOP_VALUE || 0, balance: bal,
      shortfall: bal < 0 ? -bal : 0, excess: bal > 0 ? bal : 0 });
  }
  return out;
}

// Margin Interest — product method on margin shortfall over each holding period.
// For a client, order margin entries; each shortfall accrues from its date to the
// next entry's date (last one to `upto`). interest = Σ(shortfall*days) * rate /36500.
export async function marginInterest(co, yr, excn, rate, upto) {
  const end = upto || END;
  const rows = await all(`SELECT g.*, m.MEM_NAME FROM MRGN_DATA g
      LEFT JOIN MEMB_MAST m ON m.CO_CODE=g.CO_CODE AND m.MEM_CODE=g.PT_CODE
     WHERE g.CO_CODE=? AND g.YR_CODE=? AND g.EXCN_CODE=? AND g.MRGN_DATE<=?
     ORDER BY g.PT_CODE, g.MRGN_DATE, g.ID`, co, yr, excn, end);
  const byPt = new Map();
  for (const r of rows) { if (!byPt.has(r.PT_CODE)) byPt.set(r.PT_CODE, []); byPt.get(r.PT_CODE).push(r); }
  const days = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 86400000));
  const out = [];
  for (const [PT_CODE, entries] of byPt) {
    let product = 0, maxSf = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const required = (e.REG_MRGN || 0) + (e.SPL_MRGN || 0) + (e.TEN_MRGN || 0) + (e.DEL_MRGN || 0);
      const sf = Math.max(0, required - (e.MRGN_AMT || 0));
      maxSf = Math.max(maxSf, sf);
      const next = i + 1 < entries.length ? entries[i + 1].MRGN_DATE : end;
      const d = days(e.MRGN_DATE, next === END ? e.MRGN_DATE : next);
      product += sf * d;
    }
    const interest = r2(product * rate / 36500);
    if (interest > 0 || maxSf > 0) out.push({ PT_CODE, MEM_NAME: entries[0].MEM_NAME, product: Math.round(product), peakShortfall: maxSf, rate, interest });
  }
  return out;
}

// Client / account ledger with running balance
export async function ledger(co, yr, key, kind /* 'member'|'account' */) {
  const col = kind === 'account' ? 'AC_CODE' : 'MEMB_NO';
  const o = kind === 'account'
    ? await get(`SELECT OP_BAL,OP_SIGN FROM ACCT_OPBL WHERE CO_CODE=? AND YR_CODE=? AND AC_CODE=?`, co, yr, key)
    : await get(`SELECT OP_BAL,OP_SIGN FROM MEMB_OPBL WHERE CO_CODE=? AND YR_CODE=? AND MEM_CODE=?`, co, yr, key);
  const ob = o ? (o.OP_SIGN === 'C' ? -o.OP_BAL : o.OP_BAL) : 0;
  const rows = await all(
    `SELECT VCH_DT,VCH_TYPE,VCH_NO,DB_CODE,DESCR,DR_AMT,CR_AMT,BILL_NO FROM LEDR_DATA
      WHERE CO_CODE=? AND YR_CODE=? AND ${col}=? ORDER BY VCH_DT, ID`, co, yr, key);
  let bal = ob;
  const lines = rows.map((r) => { bal += (r.DR_AMT || 0) - (r.CR_AMT || 0); return { ...r, BAL: bal }; });
  return { openingBal: ob, lines, closingBal: bal };
}

// Signed net balance per account + member (opening + ledger movement).
// bal > 0 => Debit, bal < 0 => Credit. Members get GR_TYPE by sign
// (Dr = Sundry Debtor/Asset, Cr = Sundry Creditor/Liability).
async function accountBalances(co, yr) {
  const out = [];
  const accts = await all(
    `SELECT a.AC_CODE, a.AC_NAME, g.GR_NAME, g.GR_TYPE,
            COALESCE((SELECT CASE WHEN o.OP_SIGN='C' THEN -o.OP_BAL ELSE o.OP_BAL END FROM ACCT_OPBL o
                       WHERE o.CO_CODE=a.CO_CODE AND o.YR_CODE=? AND o.AC_CODE=a.AC_CODE), 0)
          + COALESCE((SELECT SUM(l.DR_AMT) - SUM(l.CR_AMT) FROM LEDR_DATA l
                       WHERE l.CO_CODE=a.CO_CODE AND l.YR_CODE=? AND l.AC_CODE=a.AC_CODE), 0) bal
       FROM ACCT_MAST a LEFT JOIN BSGR_MAST g ON g.CO_CODE=a.CO_CODE AND g.GR_CODE=a.GR_CODE
      WHERE a.CO_CODE=? ORDER BY a.AC_CODE`, yr, yr, co);
  for (const a of accts) {
    if (Math.abs(a.bal) < 0.005) continue;
    out.push({ code: a.AC_CODE, name: a.AC_NAME, grName: a.GR_NAME || 'Ungrouped', grType: a.GR_TYPE || 'A', bal: a.bal });
  }
  const mems = await all(
    `SELECT m.MEM_CODE, m.MEM_NAME,
            COALESCE((SELECT CASE WHEN o.OP_SIGN='C' THEN -o.OP_BAL ELSE o.OP_BAL END FROM MEMB_OPBL o
                       WHERE o.CO_CODE=m.CO_CODE AND o.YR_CODE=? AND o.MEM_CODE=m.MEM_CODE), 0)
          + COALESCE((SELECT SUM(l.DR_AMT) - SUM(l.CR_AMT) FROM LEDR_DATA l
                       WHERE l.CO_CODE=m.CO_CODE AND l.YR_CODE=? AND l.MEMB_NO=m.MEM_CODE), 0) bal
       FROM MEMB_MAST m WHERE m.CO_CODE=? ORDER BY m.MEM_CODE`, yr, yr, co);
  for (const m of mems) {
    if (Math.abs(m.bal) < 0.005) continue;
    out.push({ code: m.MEM_CODE, name: m.MEM_NAME + ' (Client)',
      grName: m.bal >= 0 ? 'Sundry Debtors' : 'Sundry Creditors', grType: m.bal >= 0 ? 'A' : 'L', bal: m.bal });
  }
  return out;
}

// Trial balance — every account/member with its Dr or Cr balance
export async function trialBalance(co, yr) {
  const out = (await accountBalances(co, yr)).map((r) => ({ AC_CODE: r.code, AC_NAME: r.name, GR_NAME: r.grName,
    GR_TYPE: r.grType, DEBIT: r.bal > 0 ? r.bal : 0, CREDIT: r.bal < 0 ? -r.bal : 0 }));
  const tot = out.reduce((a, r) => { a.dr += r.DEBIT; a.cr += r.CREDIT; return a; }, { dr: 0, cr: 0 });
  return { rows: out, tot };
}

// group rows (array) into [{grName, rows:[{name,amount}], total}]
function groupBy(rows, amountFn) {
  const g = new Map();
  for (const r of rows) {
    if (!g.has(r.grName)) g.set(r.grName, { grName: r.grName, rows: [], total: 0 });
    const amt = amountFn(r); const bucket = g.get(r.grName);
    bucket.rows.push({ code: r.code, name: r.name, amount: amt }); bucket.total += amt;
  }
  return [...g.values()];
}

function plFrom(bals) {
  const expenses = groupBy(bals.filter((r) => r.grType === 'E'), (r) => r.bal);        // Dr positive
  const incomes = groupBy(bals.filter((r) => r.grType === 'I'), (r) => -r.bal);        // Cr positive
  const totExp = expenses.reduce((a, g) => a + g.total, 0);
  const totInc = incomes.reduce((a, g) => a + g.total, 0);
  return { expenses, incomes, totExp, totInc, net: totInc - totExp };
}

// Profit & Loss — Expenses (Dr) vs Income (Cr); net profit/loss balances it
export async function profitLoss(co, yr) {
  return plFrom(await accountBalances(co, yr));
}

// Balance Sheet — Liabilities + Capital (Cr) vs Assets (Dr); carries net P/L
export async function balanceSheet(co, yr) {
  const bals = await accountBalances(co, yr);
  const assets = groupBy(bals.filter((r) => r.grType === 'A'), (r) => r.bal);          // Dr positive
  const liabilities = groupBy(bals.filter((r) => r.grType === 'L'), (r) => -r.bal);    // Cr positive
  const { net } = plFrom(bals);
  // net profit increases liabilities (owner's funds); net loss shown on assets side
  if (net >= 0) liabilities.push({ grName: 'Profit & Loss A/c', rows: [{ name: 'Net Profit for the year', amount: net }], total: net });
  else assets.push({ grName: 'Profit & Loss A/c', rows: [{ name: 'Net Loss for the year', amount: -net }], total: -net });
  const totAssets = assets.reduce((a, g) => a + g.total, 0);
  const totLiab = liabilities.reduce((a, g) => a + g.total, 0);
  return { assets, liabilities, totAssets, totLiab };
}

// ---- full-build reports (mirror the original REPORTS menu leaves) ----------

// Contract Book (DTRLST) — chronological list of every trade with value.
export async function contractBook(co, yr, excn, upto, segment) {
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('d.EXCN_CODE=?'); p.push(excn); }
  if (upto) { w.push('d.TRN_DATE<=?'); p.push(upto); }
  if (segment) { w.push('d.SEGMENT=?'); p.push(segment); }
  return (await all(`SELECT d.*, m.MEM_NAME, c.CONT_NAME, COALESCE(c.Tradable_Lot,1) lot
       FROM ${TRD} d
       LEFT JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
      WHERE ${w.join(' AND ')} ORDER BY d.TRN_DATE, d.ID`, ...p))
    .map((r) => ({ ...r, value: r.TRN_QTY * r.TRN_RATE * r.lot }));
}

// Net Clearing / Valan (NETCLG) — net lots per client+contract valued at the
// latest settlement (close) rate up to the date; MTM against net average rate.
export async function netClearing(co, yr, excn, upto) {
  const end = upto || END;
  const rows = await all(
    `SELECT d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME, COALESCE(c.Tradable_Lot,1) lot,
            SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) "buyLots",
            SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) "selLots",
            SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY*d.TRN_RATE ELSE 0 END) "buyRateQ",
            SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY*d.TRN_RATE ELSE 0 END) "selRateQ"
       FROM ${TRD} d
       JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
      WHERE d.CO_CODE=? AND d.YR_CODE=? AND d.EXCN_CODE=? AND d.TRN_DATE<=? AND d.MOVED<>'Y'
      GROUP BY d.PT_CODE, m.MEM_NAME, d.CMD_CODE, d.CONT_NO, c.CONT_NAME, c.Tradable_Lot
      HAVING SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY ELSE 0 END) - SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY ELSE 0 END) <> 0
      ORDER BY d.PT_CODE, d.CONT_NO`, co, yr, excn, end);
  const rates = await latestRates(co, excn, end);
  return rows.map((r) => {
    const net = r.buyLots - r.selLots;
    const rate = rates.get(r.CONT_NO);
    const clRate = rate ? rate.CL_RATE : null;
    const avg = net > 0 ? (r.buyLots ? r.buyRateQ / r.buyLots : 0) : (r.selLots ? r.selRateQ / r.selLots : 0);
    const mtm = clRate != null ? r2(Math.abs(net) * (clRate - avg) * (net > 0 ? 1 : -1) * r.lot) : null;
    return { PT_CODE: r.PT_CODE, MEM_NAME: r.MEM_NAME, CONT_NO: r.CONT_NO, CONT_NAME: r.CONT_NAME,
      netLots: net, avgRate: r2(avg), clRate, mtm };
  });
}

// Current Position & Margin (CURPOS) — open position value + latest margin status.
export async function currentPosMargin(co, yr, excn, upto) {
  const nop = (await netOpenPosition(co, yr, excn, upto || END)).filter((r) => r.netLots !== 0);
  const mb = await marginBalance(co, yr, excn, upto);
  const mByPt = new Map(mb.map((r) => [r.PT_CODE, r]));
  const byPt = new Map();
  for (const r of nop) {
    if (!byPt.has(r.PT_CODE)) byPt.set(r.PT_CODE, { PT_CODE: r.PT_CODE, MEM_NAME: r.MEM_NAME, posValue: 0, lots: 0 });
    const b = byPt.get(r.PT_CODE); b.posValue += r.netVal; b.lots += r.netLots;
  }
  return [...byPt.values()].map((b) => {
    const m = mByPt.get(b.PT_CODE) || {};
    return { ...b, posValue: r2(b.posValue),
      required: m.required || 0, collected: m.collected || 0,
      shortfall: m.shortfall || 0, excess: m.excess || 0 };
  });
}

// Clearing Report / ANKADA (CLGRPT) — client-wise settled bill totals for a date.
export async function clearing(co, yr, excn, stlDate) {
  const rows = await all(
    `SELECT b.PT_CODE, MAX(m.MEM_NAME) "MEM_NAME",
            SUM(b.PROFIT) profit, SUM(b.NET_VAL) "netVal",
            SUM(b.BROKERAGE) brokerage, SUM(b.STT+b.EXCH_CHG+b.STAMP+b.SER_TAX) charges,
            SUM(b.NET_AMT) "netAmt"
       FROM BILL_DETL b LEFT JOIN MEMB_MAST m ON m.CO_CODE=b.CO_CODE AND m.MEM_CODE=b.PT_CODE
      WHERE b.CO_CODE=? AND b.YR_CODE=? AND b.EXCN_CODE=? AND b.STL_DATE=?
      GROUP BY b.PT_CODE ORDER BY b.PT_CODE`, co, yr, excn, stlDate);
  const tot = rows.reduce((a, r) => { a.profit += r.profit; a.netVal += r.netVal; a.brokerage += r.brokerage; a.charges += r.charges; a.netAmt += r.netAmt; return a; },
    { profit: 0, netVal: 0, brokerage: 0, charges: 0, netAmt: 0 });
  return { rows, tot };
}

// Turn Over Report (TUROVR) — buy/sell/total turnover per client.
export async function turnover(co, yr, excn, upto) {
  const w = ['d.CO_CODE=?', 'd.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('d.EXCN_CODE=?'); p.push(excn); }
  if (upto) { w.push('d.TRN_DATE<=?'); p.push(upto); }
  const rows = await all(
    `SELECT d.PT_CODE, MAX(m.MEM_NAME) "MEM_NAME",
            SUM(CASE WHEN d.TRN_SIGN='B' THEN d.TRN_QTY*d.TRN_RATE*COALESCE(c.Tradable_Lot,1) ELSE 0 END) "buyTO",
            SUM(CASE WHEN d.TRN_SIGN='S' THEN d.TRN_QTY*d.TRN_RATE*COALESCE(c.Tradable_Lot,1) ELSE 0 END) "selTO"
       FROM ${TRD} d
       JOIN CONT_MAST c ON c.CO_CODE=d.CO_CODE AND c.CONT_NO=d.CONT_NO AND c.EXCN_CODE=d.EXCN_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=d.CO_CODE AND m.MEM_CODE=d.PT_CODE
      WHERE ${w.join(' AND ')}
      GROUP BY d.PT_CODE ORDER BY d.PT_CODE`, ...p);
  const out = rows.map((r) => ({ ...r, totalTO: r.buyTO + r.selTO }));
  const tot = out.reduce((a, r) => { a.buyTO += r.buyTO; a.selTO += r.selTO; a.totalTO += r.totalTO; return a; }, { buyTO: 0, selTO: 0, totalTO: 0 });
  return { rows: out, tot };
}

// Brokerage Report (BKRRPT) — brokerage billed per client over settled bills.
export async function brokerageReport(co, yr, excn, upto) {
  const w = ['b.CO_CODE=?', 'b.YR_CODE=?'], p = [co, yr];
  if (excn) { w.push('b.EXCN_CODE=?'); p.push(excn); }
  if (upto) { w.push('b.STL_DATE<=?'); p.push(upto); }
  const rows = await all(
    `SELECT b.PT_CODE, MAX(m.MEM_NAME) "MEM_NAME", SUM(b.BROKERAGE) brokerage, SUM(b.SER_TAX) gst,
            COUNT(*) bills, SUM(b.BUY_VAL+b.SEL_VAL) turnover
       FROM BILL_DETL b LEFT JOIN MEMB_MAST m ON m.CO_CODE=b.CO_CODE AND m.MEM_CODE=b.PT_CODE
      WHERE ${w.join(' AND ')}
      GROUP BY b.PT_CODE ORDER BY b.PT_CODE`, ...p);
  const tot = rows.reduce((a, r) => { a.brokerage += r.brokerage; a.gst += r.gst; a.turnover += r.turnover; return a; }, { brokerage: 0, gst: 0, turnover: 0 });
  return { rows, tot };
}

// Equity Transaction List (segment EQ) and Current Holdings from trades.
export function equityList(co, yr, excn, upto) { return contractBook(co, yr, excn, upto, 'EQ'); }
export function equityCurrent(co, yr, excn, upto) { return netClearing(co, yr, excn, upto); }

// Brokerage Master report — every client's brokerage detail (Client Master → Brokerage Detail).
export function masterBrokerage(co) {
  return all(`SELECT m.MEM_CODE, m.MEM_NAME, c.MEM_DATE, c.EXCN_CODE, c.CMD_TYPE, c.CMD_CODE, c.COM_OPT, c.CAL_MTHD,
                     c.COM_RATE, c.COM_PER, c.MIN_COM
                FROM MEMB_MAST m
                JOIN COMM_MAST c ON c.CO_CODE=m.CO_CODE AND c.MEM_CODE=m.MEM_CODE
               WHERE m.CO_CODE=? ORDER BY m.MEM_CODE, c.MEM_DATE, c.SR_NO`, co);
}

// Trial Balance Difference — Dr vs Cr totals and the difference.
export async function trialDiff(co, yr) {
  const { tot } = await trialBalance(co, yr);
  return { dr: tot.dr, cr: tot.cr, difference: r2(tot.dr - tot.cr) };
}

// Find Master Missing — clients/accounts with no group / control mapping, and
// trades/vouchers that reference a client/account that does not exist.
export async function findMissing(co, yr) {
  const acctNoGroup = await all(`SELECT AC_CODE, AC_NAME FROM ACCT_MAST
     WHERE CO_CODE=? AND (GR_CODE IS NULL OR GR_CODE='' OR GR_CODE NOT IN (SELECT GR_CODE FROM BSGR_MAST WHERE CO_CODE=?))`, co, co);
  const tradeNoClient = await all(`SELECT DISTINCT d.PT_CODE FROM ${TRD} d
     WHERE d.CO_CODE=? AND d.PT_CODE NOT IN (SELECT MEM_CODE FROM MEMB_MAST WHERE CO_CODE=?)`, co, co);
  const ledgerNoAcct = await all(`SELECT DISTINCT l.AC_CODE FROM LEDR_DATA l
     WHERE l.CO_CODE=? AND l.AC_CODE IS NOT NULL AND l.AC_CODE<>''
       AND l.AC_CODE NOT IN (SELECT AC_CODE FROM ACCT_MAST WHERE CO_CODE=?)`, co, co);
  return { acctNoGroup, tradeNoClient: tradeNoClient.map((r) => r.PT_CODE), ledgerNoAcct: ledgerNoAcct.map((r) => r.AC_CODE) };
}

// Day-book report — vouchers/ledger of one day book with a running total.
export async function dayBook(co, yr, dbCode) {
  const rows = await all(
    `SELECT l.VCH_DT, l.VCH_NO, l.VCH_TYPE, l.DESCR, l.CHQ_NO,
            l.AC_CODE, l.MEMB_NO, a.AC_NAME, m.MEM_NAME, l.DR_AMT, l.CR_AMT
       FROM LEDR_DATA l
       LEFT JOIN ACCT_MAST a ON a.CO_CODE=l.CO_CODE AND a.AC_CODE=l.AC_CODE
       LEFT JOIN MEMB_MAST m ON m.CO_CODE=l.CO_CODE AND m.MEM_CODE=l.MEMB_NO
      WHERE l.CO_CODE=? AND l.YR_CODE=? AND l.DB_CODE=? ORDER BY l.VCH_DT, l.VCH_NO, l.ID`, co, yr, dbCode);
  const tot = rows.reduce((a, r) => { a.dr += r.DR_AMT || 0; a.cr += r.CR_AMT || 0; return a; }, { dr: 0, cr: 0 });
  return { rows, tot };
}
