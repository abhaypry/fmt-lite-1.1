// FMT Lite 1.1 - settlement engine.
// Replicates the original "Close Settlement" flow: take trades up to a
// settlement date, net them per client+contract, compute realized P/L,
// brokerage and statutory charges from the tax masters, build bill lines
// and post double-entry ledger vouchers. Each run is one transaction.
import { all, get, run, tx } from './db.js';
import { TRD, contJoin } from './trades.js';

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
// numeric value of a text code ('12' -> 12, 'B' -> NULL) for MAX()
const NUMCODE = (col) => `CASE WHEN ${col} ~ '^[0-9]+$' THEN CAST(${col} AS BIGINT) END`;

const LEDGER_INS = `INSERT INTO LEDR_DATA (CO_CODE,YR_CODE,DB_CODE,VCH_TYPE,VCH_NO,VCH_DT,AC_CODE,MEMB_NO,DR_AMT,CR_AMT,DESCR,BILL_NO,SRC)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`;

// pull the tax rate for a given tax code + transaction-type + side
async function taxRate(co, taxCode, tranType, side) {
  const rows = await all(
    `SELECT TAX_ON,TAX_RATE,TAX_PER FROM STAX_DETL WHERE CO_CODE=? AND TAX_CODE=? AND TRAN_TYPE=?`,
    co, taxCode, tranType);
  let rate = 0;
  for (const row of rows) {
    // TAX_ON: B=both, S=sell, T=turnover(both), B/S/T applies to the side
    if (row.TAX_ON === 'B' || row.TAX_ON === 'T') rate += row.TAX_RATE / (row.TAX_PER || 100);
    else if (row.TAX_ON === side) rate += row.TAX_RATE / (row.TAX_PER || 100);
  }
  return rate; // as a fraction of 1 (TAX_RATE is a percentage number)
}

/**
 * Run close settlement for a company/year/exchange up to stlDate.
 * Returns the generated bill rows. Idempotent per (co,yr,excn,stlDate):
 * existing settlement output for that key is cleared first.
 */
export function runSettlement({ co, yr, excn, stlDate, brokPerLot = 0, brokPct = 0 }) {
  return tx(async () => {
    const comp = (await get(`SELECT * FROM COMP_REMK WHERE CO_CODE=?`, co)) || {};
    // 1. collect unsettled client trades for this exchange up to the date
    const trades = await all(
      `SELECT d.*, c.CMD_CODE cc, c.CMD_TYPE ctype, c.Tradable_Lot lot, cm.CMD_GROP grp
         FROM ${TRD} d
         ${contJoin('d', { inner: true })}
         LEFT JOIN CMDT_MAST cm ON cm.CO_CODE=d.CO_CODE AND cm.CMD_CODE=d.CMD_CODE AND cm.EXCN_CODE=d.EXCN_CODE AND cm.CMD_TYPE=c.CMD_TYPE
        WHERE d.CO_CODE=? AND d.YR_CODE=? AND d.EXCN_CODE=? AND d.TRN_DATE<=? AND d.MOVED<>'Y'
        ORDER BY d.PT_CODE, d.CMD_CODE, d.CONT_NO, d.TRN_DATE, d.ID`,
      co, yr, excn, stlDate);

    // settlement rates (last rate on/before stlDate per contract)
    // (of the symbol: FMT Pro's contract number is the expiry date, shared by many symbols)
    const rateFor = async (cont, cmd) => {
      const row = await get(
        `SELECT CL_RATE FROM RATE_DATA WHERE CO_CODE=? AND EXCN_CODE=? AND CONT_NO=? AND COALESCE(CMD_CODE, '') IN ('', ?) AND RATE_DATE<=?
          ORDER BY RATE_DATE DESC, (COALESCE(CMD_CODE, '')='') , ID DESC LIMIT 1`, co, excn, cont, cmd || '', stlDate);
      return row ? row.CL_RATE : null;
    };

    // client brokerage detail (Client Master): rows of the latest date on/before stlDate,
    // most specific match first (symbol, then instrument type, then whole exchange)
    const brokCache = new Map();
    const clientBrok = async (pt, cmd, type) => {
      if (!brokCache.has(pt)) {
        const d = await get(`SELECT MAX(MEM_DATE) d FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND MEM_DATE<=? AND EXCN_CODE=?`, co, pt, stlDate, excn);
        brokCache.set(pt, d && d.d ? await all(`SELECT * FROM COMM_MAST WHERE CO_CODE=? AND MEM_CODE=? AND MEM_DATE=? AND EXCN_CODE=? ORDER BY SR_NO`, co, pt, d.d, excn) : []);
      }
      const rows = brokCache.get(pt);
      return rows.find((r) => r.CMD_CODE && r.CMD_CODE === cmd)
        || rows.find((r) => !r.CMD_CODE && r.CMD_TYPE && r.CMD_TYPE === type)
        || rows.find((r) => !r.CMD_CODE && !r.CMD_TYPE) || null;
    };

    // 2. group by client + contract
    const groups = new Map();
    for (const t of trades) {
      const k = t.PT_CODE + '|' + t.CMD_CODE + '|' + t.CONT_NO;
      if (!groups.has(k)) groups.set(k, { pt: t.PT_CODE, cont: t.CONT_NO, cmd: t.CMD_CODE, type: t.ctype || '', lot: t.lot || 1, grp: t.grp || '', rows: [] });
      groups.get(k).rows.push(t);
    }

    // clear prior output for this settlement key
    await run(`DELETE FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND STL_DATE=?`, co, yr, excn, stlDate);
    await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='SETTLEMENT' AND VCH_DT=? AND DB_CODE=?`, co, yr, stlDate, excn);

    const bills = [];
    const perClient = new Map(); // pt -> net amount to post to ledger
    let billSeq = (await get(`SELECT COALESCE(MAX(${NUMCODE('BILL_NO')}),0) m FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=?`, co, yr)).m;

    const tranType = 'ON FUTURE';
    const rSTT = comp.SECU_TRAN_TAX === 'N' ? 0 : await taxRate(co, '200', tranType, 'S');
    const rEXC = comp.REGU_TRAN_CHGS === 'N' ? 0 : await taxRate(co, '300', tranType, 'T');
    const rSTM = comp.STAMP_DUTY === 'N' ? 0 : await taxRate(co, '500', 'STAMP DUTY', 'B');
    const rSRV = comp.SERVICE_TAX === 'N' ? 0 : await taxRate(co, '100', 'SERVICE TAX', 'B');

    for (const g of groups.values()) {
      let buyQty = 0, buyVal = 0, selQty = 0, selVal = 0, turnover = 0;
      for (const t of g.rows) {
        const qty = t.TRN_QTY * g.lot;         // absolute units
        const val = qty * t.TRN_RATE;
        if (t.TRN_SIGN === 'B') { buyQty += qty; buyVal += val; }
        else { selQty += qty; selVal += val; }
        turnover += val;
      }
      const netQty = buyQty - selQty;          // + long, - short
      const settleRate = await rateFor(g.cont, g.cmd);
      // realized profit on squared quantity
      const sqQty = Math.min(buyQty, selQty);
      const avgBuy = buyQty ? buyVal / buyQty : 0;
      const avgSel = selQty ? selVal / selQty : 0;
      const profit = r2(sqQty * (avgSel - avgBuy));
      // mark-to-market open position against settlement rate (if available)
      let netVal = 0;
      if (settleRate != null && netQty !== 0) {
        const openAvg = netQty > 0 ? avgBuy : avgSel;
        netVal = r2(Math.abs(netQty) * (settleRate - openAvg) * (netQty > 0 ? 1 : -1));
      }

      // charges
      let brokerage = 0;
      if (comp.BROKERAGE !== 'N') {
        const rule = await clientBrok(g.pt, g.cmd, g.type);
        // brokerage worked out when the day was saved, kept on each slip (FMT Pro)
        const stored = g.rows.filter((t) => t.SEL_BKRG_OPT || t.BUY_BKRG_OPT);
        if (stored.length) {
          brokerage = g.rows.reduce((a, t) => a + (t.SEL_BKRG_AMT || 0) + (t.BUY_BKRG_AMT || 0), 0);
          if (rule && rule.MIN_COM && brokerage < rule.MIN_COM) brokerage = rule.MIN_COM;
          brokerage = r2(brokerage);
        } else if (rule) {
          // basis side per Bkrg. Cal. Opt: S sells only, B buys only, else both sides
          const side = rule.COM_OPT === 'S' ? [selQty, selVal] : rule.COM_OPT === 'B' ? [buyQty, buyVal] : [buyQty + selQty, turnover];
          const per = rule.COM_PER || 1;
          brokerage = rule.CAL_MTHD === 'Q' ? (side[0] / (g.lot || 1)) * rule.COM_RATE / per : side[1] * rule.COM_RATE / per;
          if (side[0] && rule.MIN_COM && brokerage < rule.MIN_COM) brokerage = rule.MIN_COM;
          brokerage = r2(brokerage);
        } else {
          const lots = (buyQty + selQty) / (g.lot || 1);
          brokerage = r2(brokPerLot * lots + (brokPct / 100) * turnover);
        }
      }
      const stt = r2(selVal * rSTT);
      const exch = r2(turnover * rEXC);
      const stamp = r2(buyVal * rSTM);
      const serv = r2(brokerage * rSRV);

      // net amount: client pays charges, receives/pays P/L.
      const netAmt = r2(profit + netVal - brokerage - stt - exch - stamp - serv);
      billSeq += 1;
      const billNo = String(billSeq);
      const bill = {
        CO_CODE: co, YR_CODE: yr, EXCN_CODE: excn, STL_DATE: stlDate, PT_CODE: g.pt,
        CMD_CODE: g.cmd, CONT_NO: g.cont, BUY_QTY: buyQty, BUY_VAL: r2(buyVal), SEL_QTY: selQty,
        SEL_VAL: r2(selVal), NET_QTY: netQty, NET_VAL: netVal, PROFIT: profit,
        BROKERAGE: brokerage, STT: stt, EXCH_CHG: exch, STAMP: stamp, SER_TAX: serv,
        NET_AMT: netAmt, BILL_NO: billNo, CNOTE_NO: billNo,
      };
      const cols = Object.keys(bill);
      await run(`INSERT INTO BILL_DETL (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...cols.map((c) => bill[c]));
      bills.push(bill);

      perClient.set(g.pt, (perClient.get(g.pt) || 0) + netAmt);
      // mark squared trades as moved
      await run(`UPDATE SLIP_DATA SET MOVED='Y' WHERE ID = ANY(?::bigint[])`, `{${g.rows.map((t) => t.ID).join(',')}}`);
    }

    // 3. post ledger vouchers (double entry) per client + income/charge accounts
    let totBrok = 0, totStt = 0, totExch = 0, totStamp = 0;
    for (const b of bills) { totBrok += b.BROKERAGE; totStt += b.STT; totExch += b.EXCH_CHG; totStamp += b.STAMP; }
    const postL = (...v) => run(LEDGER_INS, ...v, 'SETTLEMENT');
    let vno = 0;
    for (const [pt, amt] of perClient) {
      vno += 1;
      // amt>0 => client credit (we owe client); client ledger credited, contra debit
      const dr = amt < 0 ? -amt : 0, cr = amt > 0 ? amt : 0;
      await postL(co, yr, excn, 'STL', String(vno), stlDate, null, pt, dr, cr, `Settlement ${excn} ${stlDate}`, '');
    }
    if (totBrok) await postL(co, yr, excn, 'STL', 'B', stlDate, '410001', null, 0, r2(totBrok), 'Brokerage earned', '');
    if (totStt) await postL(co, yr, excn, 'STL', 'S', stlDate, '510002', null, r2(totStt), 0, 'STT recovered', '');
    if (totExch) await postL(co, yr, excn, 'STL', 'E', stlDate, '510001', null, r2(totExch), 0, 'Exchange charges', '');
    if (totStamp) await postL(co, yr, excn, 'STL', 'D', stlDate, '510003', null, r2(totStamp), 0, 'Stamp duty', '');

    // balancing contra → Exchange Settlement A/c keeps the voucher batch double-entry.
    const sums = await get(`SELECT COALESCE(SUM(DR_AMT),0) dr, COALESCE(SUM(CR_AMT),0) cr FROM LEDR_DATA
      WHERE CO_CODE=? AND YR_CODE=? AND SRC='SETTLEMENT' AND VCH_DT=? AND DB_CODE=?`, co, yr, stlDate, excn);
    const diff = r2(sums.dr - sums.cr);
    if (Math.abs(diff) >= 0.005)
      await postL(co, yr, excn, 'STL', 'X', stlDate, '920001', null, diff < 0 ? -diff : 0, diff > 0 ? diff : 0, 'Exchange settlement contra', '');

    return { count: bills.length, bills };
  });
}

/**
 * Option (Limit) Posting — settle option trades up to a date. Nets premium per
 * client+contract+strike+type, computes realized premium P/L on squared lots,
 * posts a ledger voucher per client with an Option Premium Income contra, marks MOVED.
 * Idempotent per (co,yr,excn,stlDate).
 */
export function settleOptions({ co, yr, excn, stlDate }) {
  return tx(async () => {
    const opts = await all(
      `SELECT o.*, COALESCE(c.Tradable_Lot,1) lot FROM OPTN_DATA o
         ${contJoin('o', { option: true })}
        WHERE o.CO_CODE=? AND o.YR_CODE=? AND o.EXCN_CODE=? AND o.TRN_DATE<=? AND o.MOVED<>'Y'
        ORDER BY o.PT_CODE, o.CMD_CODE, o.CONT_NO, o.STRIKE, o.OPT_TYPE`, co, yr, excn, stlDate);
    if (!opts.length) return { count: 0, clients: 0, perClient: [] };

    const groups = new Map();
    for (const o of opts) {
      const k = [o.PT_CODE, o.CMD_CODE, o.CONT_NO, o.STRIKE, o.OPT_TYPE].join('|');
      if (!groups.has(k)) groups.set(k, { pt: o.PT_CODE, lot: o.lot, rows: [] });
      groups.get(k).rows.push(o);
    }

    const perClient = new Map();
    for (const g of groups.values()) {
      let buyQ = 0, buyP = 0, selQ = 0, selP = 0;
      for (const o of g.rows) {
        const units = o.OP_QTY * g.lot, prem = units * o.OP_PREM;
        if (o.OP_SIGN === 'B') { buyQ += units; buyP += prem; } else { selQ += units; selP += prem; }
      }
      const sq = Math.min(buyQ, selQ);
      const avgBuy = buyQ ? buyP / buyQ : 0, avgSel = selQ ? selP / selQ : 0;
      const realized = r2(sq * (avgSel - avgBuy));   // option buyer pays premium; seller receives
      perClient.set(g.pt, (perClient.get(g.pt) || 0) + realized);
      await run(`UPDATE OPTN_DATA SET MOVED='Y', STL_DATE=? WHERE ID = ANY(?::bigint[])`, stlDate, `{${g.rows.map((o) => o.ID).join(',')}}`);
    }

    await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='OPTION' AND VCH_DT=? AND DB_CODE=?`, co, yr, stlDate, excn);
    const postL = (...v) => run(LEDGER_INS, ...v, '', 'OPTION');
    let vno = 0, tot = 0;
    const out = [];
    for (const [pt, amt] of perClient) {
      vno += 1; tot += amt;
      const dr = amt < 0 ? -amt : 0, cr = amt > 0 ? amt : 0;
      await postL(co, yr, excn, 'OPT', String(vno), stlDate, null, pt, dr, cr, `Option premium settlement ${excn} ${stlDate}`);
      out.push({ PT_CODE: pt, premium: r2(amt) });
    }
    if (Math.abs(tot) >= 0.005)
      await postL(co, yr, excn, 'OPT', 'P', stlDate, '410002', null, tot > 0 ? r2(tot) : 0, tot < 0 ? r2(-tot) : 0, 'Option premium income contra');
    return { count: groups.size, clients: perClient.size, perClient: out };
  });
}

export function rollbackOptions({ co, yr, excn, stlDate }) {
  return tx(async () => {
    await run(`UPDATE OPTN_DATA SET MOVED='N' WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND TRN_DATE<=? AND MOVED='Y'`, co, yr, excn, stlDate);
    await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='OPTION' AND VCH_DT=? AND DB_CODE=?`, co, yr, stlDate, excn);
    return { reopened: true };
  });
}

export function rollback({ co, yr, excn, stlDate }) {
  return tx(async () => {
    // reopen trades and remove generated output
    const bills = await all(`SELECT ID FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND STL_DATE=?`, co, yr, excn, stlDate);
    await run(`UPDATE SLIP_DATA SET MOVED='N' WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND SLIP_DT<=? AND MOVED='Y'`, co, yr, excn, stlDate);
    await run(`DELETE FROM BILL_DETL WHERE CO_CODE=? AND YR_CODE=? AND EXCN_CODE=? AND STL_DATE=?`, co, yr, excn, stlDate);
    await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='SETTLEMENT' AND VCH_DT=? AND DB_CODE=?`, co, yr, stlDate, excn);
    // settlement journal brought over from FMT Pro (its clearing JV day books 035x) for the reopened days
    const pro = await run(`DELETE FROM LEDR_DATA WHERE CO_CODE=? AND YR_CODE=? AND SRC='SETTLEMENT' AND EXCN_CODE=? AND DB_CODE<>? AND VCH_DT<=?`,
      co, yr, excn, excn, stlDate);
    return { reopened: bills.length + (pro.changes ? 1 : 0) };
  });
}
