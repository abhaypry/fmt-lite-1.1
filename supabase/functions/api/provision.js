// FMT Lite 1.1 - company provisioning.
// Builds the standard accounting skeleton for a company: groups, core accounts
// (ZERO opening balances), tax masters, day books, exchanges and the parameter
// masters. No transactional or client data. When demo=true, also loads sample
// clients / commodities / contracts / scrips and a balanced opening capital.
// opts: { name, add1, city, state, phone, email, pan, remark, yr, yrName, opdt, cldt }
import { get, run, tx } from './db.js';

export function provisionCompany(CO, opts = {}, { demo = false } = {}) {
  return tx(async () => {
    if (!CO) throw new Error('Company code is required');
    if (await get(`SELECT 1 x FROM COMP_PARM WHERE CO_CODE=?`, CO)) throw new Error(`Company ${CO} already exists`);
    const YR = opts.yr || '2526';
    const yrName = opts.yrName || '2025-2026';
    const opdt = opts.opdt || '2025-04-01';
    const cldt = opts.cldt || '2026-03-31';

    await run(`INSERT INTO COMP_PARM (CO_CODE,CO_NAME,CO_ADD1,CO_CITY,CO_STATE,CO_PHONE,CO_EMAIL,PAN_NO,FIGURSIN,CO_REMARK)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, CO, opts.name || 'New Company', opts.add1 || '', opts.city || '', opts.state || '',
      opts.phone || '', opts.email || '', opts.pan || '', 1, opts.remark || '');
    await run(`INSERT INTO COMP_REMK (CO_CODE) VALUES (?)`, CO);
    await run(`INSERT INTO YEAR_MAST (CO_CODE,YR_CODE,YR_NAME,YR_OPDT,YR_CLDT,YR_STATUS) VALUES (?,?,?,?,?, 'O')`,
      CO, YR, yrName, opdt, cldt);

    const exch = [['MCX', 'Multi Commodity Exchange'], ['NCDEX', 'Natl Commodity & Deriv. Exchange'],
      ['NSEFO', 'NSE Futures & Options'], ['NSEEQ', 'NSE Equity'], ['BSEEQ', 'BSE Equity']];
    for (const [c, nm] of exch)
      await run(`INSERT INTO EXCN_MAST (CO_CODE,EXCN_CODE,EXCN_NAME,CITY,STATE) VALUES (?,?,?,?,?)`, CO, c, nm, opts.city || '', opts.state || '');

    const grp = [['1000', 'Current Assets', 'A'], ['1100', 'Bank Accounts', 'A'], ['1200', 'Cash in Hand', 'A'],
      ['2000', 'Clients (Sundry Debtors)', 'A'], ['3000', 'Current Liabilities', 'L'], ['3100', 'Capital Account', 'L'],
      ['4000', 'Brokerage & Commission', 'I'], ['4100', 'Other Income', 'I'], ['5000', 'Direct Expenses', 'E'],
      ['5100', 'Exchange & Statutory Charges', 'E']];
    for (const g of grp) await run(`INSERT INTO BSGR_MAST (CO_CODE,GR_CODE,GR_NAME,GR_TYPE) VALUES (?,?,?,?)`, CO, ...g);

    // core ledger accounts — ZERO opening (clean books; user enters own openings)
    const acc = [['100001', 'Cash Account', '1200'], ['110001', 'Bank Account', '1100'],
      ['310001', 'Capital Account', '3100'],
      ['410001', 'Brokerage Income', '4000'], ['410002', 'Option Premium Income', '4000'], ['420001', 'Interest on Margin', '4100'],
      ['510001', 'Exchange Transaction Charges', '5100'], ['510002', 'STT Paid', '5100'], ['510003', 'Stamp Duty', '5100'],
      ['920001', 'Exchange Settlement A/c', '3000']];
    for (const [c, nm, gr] of acc) await run(`INSERT INTO ACCT_MAST (CO_CODE,AC_CODE,AC_NAME,GR_CODE) VALUES (?,?,?,?)`, CO, c, nm, gr);

    // Tax masters (STT / SEBI / stamp / GST) — statutory rates
    const taxM = [
      ['100', 'STAX', 'SERVICE TAX RECEIVABLE', 'SERVICE TAX', 'S', 'P', 18, 100],
      ['200', 'STT', 'SECURITY TRAN. TAX RECEIVABLE', 'ON FUTURE', 'S', 'P', 0.02, 100],
      ['300', 'STCR', 'SEBI TRAN.CHARG RECEIVABLE', 'ON FUTURE', 'T', 'P', 0.0035, 100],
      ['500', 'SDT', 'STAMP DUTY', 'STAMP DUTY', 'T', 'P', 0.002, 100],
      ['999', 'NOTX', 'NO TAX', 'NO TAX', 'B', 'P', 0, 100],
    ];
    for (const t of taxM)
      await run(`INSERT INTO STAX_MAST (CO_CODE,TAX_CODE,SHORT_NAME,TAX_DESC,TAX_TRNTYPE,TAX_ON,TAX_MTHD,TAX_RATE,TAX_PER) VALUES (?,?,?,?,?,?,?,?,?)`, CO, ...t);
    const taxD = [
      ['200', 'ON FUTURE', 'S', 'P', 0.02, 100, 0], ['200', 'ON OPTION', 'S', 'P', 0.05, 100, 0],
      ['200', 'ON TRADING', 'S', 'P', 0.025, 100, 0], ['200', 'ON DELIVERY', 'B', 'P', 0.1, 100, 0],
      ['300', 'ON FUTURE', 'T', 'P', 0.0035, 100, 0], ['300', 'ON OPTION', 'T', 'P', 0.0495, 100, 0],
      ['500', 'STAMP DUTY', 'B', 'P', 0.002, 100, 0],
      ['100', 'SERVICE TAX', 'B', 'P', 18, 100, 0],
    ];
    let i = 0;
    for (const t of taxD)
      await run(`INSERT INTO STAX_DETL (CO_CODE,TAX_CODE,SR_NO,TRAN_TYPE,TAX_ON,TAX_MTHD,TAX_RATE,TAX_PER,MIN_TAX) VALUES (?,?,?,?,?,?,?,?,?)`,
        CO, t[0], i++, t[1], t[2], t[3], t[4], t[5], t[6]);

    // Day books
    const dyb = [['0100', 'Cash Book', 'CB', '0'], ['0200', 'Bank Book', 'BB', '0'], ['0300', 'Journal Voucher', 'JV', '0'],
      ['0325', 'Rojmel', 'RJ', '0'], ['0350', 'Clearing Transaction', 'CL', '0'], ['1000', 'Rate Register', 'RR', '1'],
      ['1320', 'Customer Transaction', 'CT', '1'], ['1330', 'Exchange Transaction', 'ET', '1'],
      ['2020', 'Equity Client Transaction', 'EC', '1']];
    for (const d of dyb) await run(`INSERT INTO DYBK_PARM (CO_CODE,YR_CODE,DB_CODE,DB_NAME,DB_SORT,ERP_MODL) VALUES (?,?,?,?,?,?)`, CO, YR, ...d);

    // Standard reference masters (client types, instrument types, ledger/settlement params)
    // client types as in FMT Pro (PARM_PARM MTYP)
    for (const [c, n, r] of [['01', 'EXCHANGES', 0], ['11', 'CLIENT AND BROKER', 0], ['12', 'OTHER CLIENT', 0]])
      await run(`INSERT INTO CLTY_MAST (CO_CODE,CT_CODE,CT_NAME,BROK_RATE,REMARK) VALUES (?,?,?,?,'')`, CO, c, n, r);
    for (const [ex, c, n] of [['MCX', 'FUTCOM', 'Commodity Future'], ['MCX', 'OPTFUT', 'Options on Commodity Future'],
      ['NSEFO', 'FUTIDX', 'Index Future'], ['NSEFO', 'FUTSTK', 'Stock Future'], ['NSEFO', 'OPTIDX', 'Index Option'], ['NSEEQ', 'EQ', 'Equity Cash']])
      await run(`INSERT INTO INST_MAST (CO_CODE,EXCN_CODE,INST_CODE,INST_NAME) VALUES (?,?,?,?)`, CO, ex, c, n);
    const insLp = (db, sr, d, ac) => run(`INSERT INTO LEDR_PARM (CO_CODE,YR_CODE,DB_CODE,SR_NO,AC_DESC,AC_CODE,MEM_NO) VALUES (?,?,?,?,?,?,'')`, CO, YR, db, sr, d, ac);
    await insLp('0100', 1, 'Cash Book control', '100001');
    await insLp('0200', 1, 'Bank Book control', '110001');
    const insSp = (ex, sr, d, ac, db) => run(`INSERT INTO SETL_PARM (CO_CODE,YR_CODE,EXCN_CODE,SR_NO,AC_DESC,AC_CODE,DB_CODE) VALUES (?,?,?,?,?,?,?)`, CO, YR, ex, sr, d, ac, db);
    await insSp('MCX', 1, 'Exchange Settlement A/c', '920001', 'MCX');
    await insSp('MCX', 2, 'Brokerage Income', '410001', 'MCX');
    await insSp('NSEFO', 1, 'Exchange Settlement A/c', '920001', 'NSEFO');

    if (demo) {
      // balanced opening capital (demo only)
      await run(`INSERT INTO ACCT_OPBL (CO_CODE,YR_CODE,AC_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, CO, YR, '110001', 500000, 'D');
      await run(`INSERT INTO ACCT_OPBL (CO_CODE,YR_CODE,AC_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`, CO, YR, '310001', 500000, 'C');
      for (const m of [['C0001', 'Rajesh Traders', 'RAJESH', '11', '2000'], ['C0002', 'Priya Investments', 'PRIYA', '11', '2000'],
        ['C0003', 'Amit Commodities', 'AMIT', '11', '2000'], ['S0001', 'Partner Sub-Broker A', 'SUBBRK', '11', '2000']])
        await run(`INSERT INTO MEMB_MAST (CO_CODE,MEM_CODE,MEM_NAME,SORT_NAME,MEM_TYPE,AC_CODE,MEM_DATE) VALUES (?,?,?,?,?,?,?)`, CO, ...m, opdt);
      // brokerage detail: per lot on MCX, per lakh of turnover on NSE F&O
      for (const m of ['C0001', 'C0002', 'C0003']) {
        await run(`INSERT INTO COMM_MAST (CO_CODE,MEM_CODE,MEM_DATE,SR_NO,EXCN_CODE,CMD_TYPE,CMD_CODE,COM_OPT,CAL_MTHD,COM_RATE,COM_PER,MIN_COM)
          VALUES (?,?,?,1,'MCX','','','T','Q',100,1,0)`, CO, m, opdt);
        await run(`INSERT INTO COMM_MAST (CO_CODE,MEM_CODE,MEM_DATE,SR_NO,EXCN_CODE,CMD_TYPE,CMD_CODE,COM_OPT,CAL_MTHD,COM_RATE,COM_PER,MIN_COM)
          VALUES (?,?,?,2,'NSEFO','','','T','P',30,100000,0)`, CO, m, opdt);
      }
      // instrument types are INST_MAST codes, as in FMT Pro (FUTCOM, FUTIDX ...)
      for (const c of [['MCX', 'FUTCOM', 'GOLD', 'Gold', 'BULLION', 100, 1], ['MCX', 'FUTCOM', 'SILVER', 'Silver', 'BULLION', 30, 1],
        ['MCX', 'FUTCOM', 'CRUDEOIL', 'Crude Oil', 'ENERGY', 100, 1], ['NSEFO', 'FUTIDX', 'NIFTY', 'Nifty 50', 'INDEX', 50, 1], ['NSEFO', 'FUTIDX', 'BANKNIFTY', 'Bank Nifty', 'INDEX', 15, 1]])
        await run(`INSERT INTO CMDT_MAST (CO_CODE,EXCN_CODE,CMD_TYPE,CMD_CODE,CMD_NAME,CMD_GROP,LOT_SIZE,RAT_UNIT) VALUES (?,?,?,?,?,?,?,?)`, CO, ...c);
      for (const c of [['MCX', 'FUTCOM', 'GOLD', 'GOLD25FEB', 'Gold Feb 2025', '2025-02-05', 72000, 100],
        ['MCX', 'FUTCOM', 'SILVER', 'SILVER25MAR', 'Silver Mar 2025', '2025-03-05', 86000, 30],
        ['NSEFO', 'FUTIDX', 'NIFTY', 'NIFTY25JAN', 'Nifty Jan 2025', '2025-01-30', 23500, 50]])
        await run(`INSERT INTO CONT_MAST (CO_CODE,EXCN_CODE,CMD_TYPE,CMD_CODE,CONT_NO,CONT_NAME,Expiry_Date,Base_Price,Tradable_Lot) VALUES (?,?,?,?,?,?,?,?,?)`, CO, ...c);
      for (const s of [['RELIANCE', 'Reliance Industries Ltd', 'INE002A01018'], ['TCS', 'Tata Consultancy Services', 'INE467B01029'],
        ['INFY', 'Infosys Ltd', 'INE009A01021'], ['HDFCBANK', 'HDFC Bank Ltd', 'INE040A01034']])
        await run(`INSERT INTO EQSC_MAST (CO_CODE,SC_CODE,SC_NAME,ISIN,EXCN_CODE) VALUES (?,?,?,?, 'NSEEQ')`, CO, ...s);
    }
    return { CO_CODE: CO, YR_CODE: YR };
  });
}
