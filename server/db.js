// FMT Lite 1.1 - database layer (built-in node:sqlite, zero native deps)
// Mirrors the original FMT (MS-Access/Jet) back-office schema in SQLite.
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
export const DB_FILE = process.env.FMT_DB || path.join(DATA_DIR, 'fmt.db');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// ---- schema ---------------------------------------------------------------
// Column names kept close to the original Jet tables so the domain stays 1:1.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS USER_MAST (
  US_CODE TEXT PRIMARY KEY, US_NAME TEXT, PASS_WORD TEXT,
  US_LEVEL TEXT, US_GROUP TEXT, STATUS TEXT DEFAULT 'A',
  AED_COM TEXT DEFAULT 'Y', ADD_DEL TEXT DEFAULT 'Y', CHNG_RGHT TEXT DEFAULT 'Y'
);

CREATE TABLE IF NOT EXISTS COMP_PARM (
  CO_CODE TEXT PRIMARY KEY, CO_NAME TEXT, CO_ADD1 TEXT, CO_ADD2 TEXT, CO_ADD3 TEXT,
  CO_CITY TEXT, CO_PIN TEXT, CO_STATE TEXT, CO_COUNTRY TEXT DEFAULT 'INDIA',
  CO_PHONE TEXT, CO_EMAIL TEXT, PAN_NO TEXT, SERVICE_TAX_NO TEXT,
  FIGURSIN INTEGER DEFAULT 1, CO_REMARK TEXT
);

CREATE TABLE IF NOT EXISTS YEAR_MAST (
  CO_CODE TEXT, YR_CODE TEXT, YR_NAME TEXT, YR_OPDT TEXT, YR_CLDT TEXT,
  YR_STATUS TEXT DEFAULT 'O', PRIMARY KEY (CO_CODE, YR_CODE)
);

CREATE TABLE IF NOT EXISTS EXCN_MAST (
  CO_CODE TEXT, EXCN_CODE TEXT, EXCN_NAME TEXT, CITY TEXT, STATE TEXT,
  PHONE TEXT, EMAIL TEXT, PRIMARY KEY (CO_CODE, EXCN_CODE)
);

CREATE TABLE IF NOT EXISTS BSGR_MAST (
  CO_CODE TEXT, GR_CODE TEXT, GR_NAME TEXT,
  GR_TYPE TEXT DEFAULT 'A',          -- A=Asset L=Liability I=Income E=Expense
  PRIMARY KEY (CO_CODE, GR_CODE)
);

CREATE TABLE IF NOT EXISTS CMDT_MAST (
  CO_CODE TEXT, EXCN_CODE TEXT, CMD_TYPE TEXT DEFAULT 'FUT', CMD_CODE TEXT,
  CMD_NAME TEXT, CMD_GROP TEXT, LOT_SIZE REAL DEFAULT 1, RAT_UNIT REAL DEFAULT 1,
  NOP_LIMIT REAL DEFAULT 0, STT_OPT TEXT DEFAULT 'Y', REMARKS TEXT,
  PRIMARY KEY (CO_CODE, EXCN_CODE, CMD_CODE)
);

CREATE TABLE IF NOT EXISTS CONT_MAST (
  CO_CODE TEXT, EXCN_CODE TEXT, CMD_TYPE TEXT, CMD_CODE TEXT, CONT_NO TEXT,
  CONT_NAME TEXT, Expiry_Date TEXT, Base_Price REAL, Tradable_Lot REAL DEFAULT 1,
  Price_Tick REAL DEFAULT 0.05, Record_Deleted TEXT DEFAULT 'N', Remarks TEXT,
  PRIMARY KEY (CO_CODE, EXCN_CODE, CMD_CODE, CONT_NO)
);

CREATE TABLE IF NOT EXISTS ACCT_MAST (
  CO_CODE TEXT, AC_CODE TEXT, AC_NAME TEXT, GR_CODE TEXT, CON_PRSN TEXT,
  ADD1 TEXT, CITY TEXT, STATE TEXT, PHONE TEXT, MOBILE TEXT, EMAIL TEXT,
  PAN_NO TEXT, REC_INT REAL DEFAULT 0, PAY_INT REAL DEFAULT 0,
  PRIMARY KEY (CO_CODE, AC_CODE)
);

CREATE TABLE IF NOT EXISTS ACCT_OPBL (
  CO_CODE TEXT, YR_CODE TEXT, AC_CODE TEXT, OP_BAL REAL DEFAULT 0,
  OP_SIGN TEXT DEFAULT 'D', PRIMARY KEY (CO_CODE, YR_CODE, AC_CODE)
);

CREATE TABLE IF NOT EXISTS MEMB_MAST (
  CO_CODE TEXT, MEM_CODE TEXT, MEM_NAME TEXT, SORT_NAME TEXT, MEM_TYPE TEXT DEFAULT 'C',
  REC_INT REAL DEFAULT 0, PAY_INT REAL DEFAULT 0, CON_PRSN TEXT, ADD1 TEXT,
  CITY TEXT, STATE TEXT, PHONE TEXT, MOBILE TEXT, EMAIL TEXT, PAN_NO TEXT,
  AC_CODE TEXT,    -- linked ledger/control account
  PRIMARY KEY (CO_CODE, MEM_CODE)
);

CREATE TABLE IF NOT EXISTS MEMB_OPBL (
  CO_CODE TEXT, YR_CODE TEXT, MEM_CODE TEXT, OP_BAL REAL DEFAULT 0,
  OP_SIGN TEXT DEFAULT 'D', PRIMARY KEY (CO_CODE, YR_CODE, MEM_CODE)
);

CREATE TABLE IF NOT EXISTS STAX_MAST (
  CO_CODE TEXT, TAX_CODE TEXT, SHORT_NAME TEXT, TAX_DESC TEXT, TAX_TRNTYPE TEXT,
  TAX_ON TEXT, TAX_MTHD TEXT, TAX_RATE REAL DEFAULT 0, TAX_PER REAL DEFAULT 100,
  PRIMARY KEY (CO_CODE, TAX_CODE)
);
CREATE TABLE IF NOT EXISTS STAX_DETL (
  CO_CODE TEXT, TAX_CODE TEXT, SR_NO INTEGER, TRAN_TYPE TEXT, TAX_ON TEXT,
  TAX_MTHD TEXT, TAX_RATE REAL DEFAULT 0, TAX_PER REAL DEFAULT 100, MIN_TAX REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS DYBK_PARM (
  CO_CODE TEXT, YR_CODE TEXT, DB_CODE TEXT, DB_NAME TEXT, DB_SORT TEXT,
  ERP_MODL TEXT, PRIMARY KEY (CO_CODE, YR_CODE, DB_CODE)
);

CREATE TABLE IF NOT EXISTS SETL_PARM (
  CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT, SR_NO INTEGER, AC_DESC TEXT,
  AC_CODE TEXT, DB_CODE TEXT
);

-- company-wide switches / brokerage & tax flags (one row per company)
CREATE TABLE IF NOT EXISTS COMP_REMK (
  CO_CODE TEXT PRIMARY KEY, BROKERAGE TEXT DEFAULT 'Y', SERVICE_TAX TEXT DEFAULT 'Y',
  SECU_TRAN_TAX TEXT DEFAULT 'Y', REGU_TRAN_CHGS TEXT DEFAULT 'Y', STAMP_DUTY TEXT DEFAULT 'Y',
  OTHER_CHARGES TEXT DEFAULT 'N', SOFTWARE_STYLE TEXT DEFAULT 'C', DOLLAR_RUPEE_OPT TEXT DEFAULT 'R'
);

-- Rate register (daily settlement rates per contract)
CREATE TABLE IF NOT EXISTS RATE_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT,
  RATE_DATE TEXT, CMD_CODE TEXT, CONT_NO TEXT,
  OP_RATE REAL, HG_RATE REAL, LW_RATE REAL, CL_RATE REAL, CG_RATE REAL,
  CUT_RATE REAL, DEL_RATE REAL
);

-- Futures / commodity trades (one row per trade, client side)
CREATE TABLE IF NOT EXISTS DTRN_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, DB_CODE TEXT,
  EXCN_CODE TEXT, TRN_DATE TEXT, CMD_CODE TEXT, CONT_NO TEXT,
  PT_CODE TEXT,                     -- party (member/client) code
  TRN_SIGN TEXT,                    -- B=buy S=sell
  TRN_QTY REAL, TRN_RATE REAL, TRN_TYPE TEXT DEFAULT 'R', -- R regular / D delivery / C cut
  STL_DATE TEXT, TRN_NO TEXT, MOVED TEXT DEFAULT 'N',
  SEGMENT TEXT DEFAULT 'FUT'        -- FUT / EQ
);

-- Settlement result rows (bill lines) produced by the settlement engine
CREATE TABLE IF NOT EXISTS BILL_DETL (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT,
  STL_DATE TEXT, PT_CODE TEXT, CMD_CODE TEXT, CONT_NO TEXT,
  BUY_QTY REAL, BUY_VAL REAL, SEL_QTY REAL, SEL_VAL REAL,
  NET_QTY REAL, NET_VAL REAL,       -- net open position
  PROFIT REAL,                      -- realized p/l on squared qty
  BROKERAGE REAL, STT REAL, EXCH_CHG REAL, STAMP REAL, SER_TAX REAL,
  NET_AMT REAL, BILL_NO TEXT, CNOTE_NO TEXT
);

-- Ledger / voucher entries (accounts + member ledger combined, double entry)
CREATE TABLE IF NOT EXISTS LEDR_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, DB_CODE TEXT,
  VCH_TYPE TEXT, VCH_NO TEXT, VCH_DT TEXT,
  AC_CODE TEXT, MEMB_NO TEXT,       -- either an account or a member
  DR_AMT REAL DEFAULT 0, CR_AMT REAL DEFAULT 0, CHQ_NO TEXT, DESCR TEXT,
  BILL_NO TEXT, SRC TEXT DEFAULT 'MANUAL'   -- MANUAL / SETTLEMENT
);

-- Option & Limit transactions (maps original LIMT_DATA / option entry).
-- One row per option trade: CALL/PUT at a strike, premium per unit.
CREATE TABLE IF NOT EXISTS OPTN_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, DB_CODE TEXT,
  EXCN_CODE TEXT, TRN_DATE TEXT, CMD_CODE TEXT, CONT_NO TEXT,
  STRIKE REAL, OPT_TYPE TEXT,        -- CE (call) / PE (put)
  PT_CODE TEXT,                      -- client / member
  OP_SIGN TEXT,                      -- B=buy S=sell
  OP_QTY REAL,                       -- lots
  OP_PREM REAL,                      -- premium per unit
  OP_RATE REAL,                      -- underlying / settlement rate (optional)
  OP_CUTDT TEXT, OP_POSTOPT TEXT DEFAULT 'N',   -- cut-off date / posted flag
  STL_DATE TEXT, TRN_NO TEXT, MOVED TEXT DEFAULT 'N',
  SEGMENT TEXT DEFAULT 'COPT'        -- COPT=commodity option  SOPT=stock option
);

-- Margin data (maps original MRGN_DATA): requirement vs collected per client/date.
CREATE TABLE IF NOT EXISTS MRGN_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT,
  MRGN_DATE TEXT, PT_CODE TEXT,
  REG_MRGN REAL DEFAULT 0, SPL_MRGN REAL DEFAULT 0, TEN_MRGN REAL DEFAULT 0, DEL_MRGN REAL DEFAULT 0,
  MRGN_AMT REAL DEFAULT 0,           -- margin collected / deposited
  NOP_VALUE REAL DEFAULT 0,          -- net open position value (exposure)
  REMARK TEXT
);

-- Equity scrip master (cash-segment shares)
CREATE TABLE IF NOT EXISTS EQSC_MAST (
  CO_CODE TEXT, SC_CODE TEXT, SC_NAME TEXT, ISIN TEXT, EXCN_CODE TEXT DEFAULT 'NSEEQ',
  FACE_VAL REAL DEFAULT 10, PRIMARY KEY (CO_CODE, SC_CODE)
);

-- Equity demat transactions (maps original Equity Demat Transaction, daybook 2180).
-- Share receipt (R=credit to client demat) / delivery (D=debit) per scrip.
CREATE TABLE IF NOT EXISTS DMAT_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT DEFAULT 'NSEEQ',
  DMAT_DATE TEXT, PT_CODE TEXT, SC_CODE TEXT,
  DRCR TEXT,                         -- R=receive(credit)  D=deliver(debit)
  QTY REAL DEFAULT 0, RATE REAL DEFAULT 0,
  DP_ID TEXT, SETTLE_NO TEXT, REMARK TEXT
);

-- Ledger Parameter Master: which ledger account a day book posts into.
CREATE TABLE IF NOT EXISTS LEDR_PARM (
  CO_CODE TEXT, YR_CODE TEXT, DB_CODE TEXT, SR_NO INTEGER,
  AC_DESC TEXT, AC_CODE TEXT, MEM_NO TEXT,
  PRIMARY KEY (CO_CODE, YR_CODE, DB_CODE, SR_NO)
);

-- Settlement Parameter Master: ledger accounts used by the settlement of an exchange.
-- (table already declared above as SETL_PARM)

-- Client Type Master (maps original PARM_PARM type=CLIENTTYPE)
CREATE TABLE IF NOT EXISTS CLTY_MAST (
  CO_CODE TEXT, CT_CODE TEXT, CT_NAME TEXT, BROK_RATE REAL DEFAULT 0, REMARK TEXT,
  PRIMARY KEY (CO_CODE, CT_CODE)
);

-- Terminal User Master (maps original UTID_MAST): exchange trading terminal ids.
CREATE TABLE IF NOT EXISTS UTID_MAST (
  CO_CODE TEXT, EXCN_CODE TEXT, USER_TID TEXT, UTID_NAME TEXT,
  PRO_CLIENT TEXT DEFAULT 'C', MEMB_NO TEXT,
  PRIMARY KEY (CO_CODE, EXCN_CODE, USER_TID)
);

-- Instrument Type Master (maps original INST_MAST)
CREATE TABLE IF NOT EXISTS INST_MAST (
  CO_CODE TEXT, EXCN_CODE TEXT, INST_CODE TEXT, INST_NAME TEXT,
  PRIMARY KEY (CO_CODE, EXCN_CODE, INST_CODE)
);

-- Bank Data (maps original BANK_DATA): settlement-bank statement lines for reconciliation.
CREATE TABLE IF NOT EXISTS BANK_DATA (
  ID INTEGER PRIMARY KEY AUTOINCREMENT, CO_CODE TEXT, YR_CODE TEXT, EXCN_CODE TEXT,
  TRAN_DATE TEXT, VCH_NO TEXT, AC_CODE TEXT, MEMB_NO TEXT,
  DR_AMT REAL DEFAULT 0, CR_AMT REAL DEFAULT 0, TRAN_DESC TEXT,
  CLG_DATE TEXT, RECONCILED TEXT DEFAULT 'N'
);
`;
db.exec(SCHEMA);

// ---- seed -----------------------------------------------------------------
function seedIfEmpty() {
  const n = db.prepare('SELECT COUNT(*) c FROM USER_MAST').get().c;
  if (n > 0) return;
  const CO = '01', YR = '2425';

  db.prepare(`INSERT INTO USER_MAST (US_CODE,US_NAME,PASS_WORD,US_LEVEL,US_GROUP)
    VALUES ('0001','Administrator','admin','9','SA')`).run();

  db.prepare(`INSERT INTO COMP_PARM (CO_CODE,CO_NAME,CO_ADD1,CO_CITY,CO_STATE,CO_PHONE,CO_EMAIL,PAN_NO,FIGURSIN,CO_REMARK)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(CO,'Demo Broking Pvt. Ltd.','123 Market Road','Mumbai','Maharashtra','022-12345678','info@demobroking.in','AAAAA1111A',1,'Member: MCX / NSE F&O');
  db.prepare(`INSERT INTO COMP_REMK (CO_CODE) VALUES (?)`).run(CO);
  db.prepare(`INSERT INTO YEAR_MAST (CO_CODE,YR_CODE,YR_NAME,YR_OPDT,YR_CLDT,YR_STATUS)
    VALUES (?,?,?,?,?, 'O')`).run(CO,YR,'2024-2025','2024-04-01','2025-03-31');

  const exch = [['MCX','Multi Commodity Exchange'],['NCDEX','Natl Commodity & Deriv. Exchange'],
                ['NSEFO','NSE Futures & Options'],['NSEEQ','NSE Equity'],['BSEEQ','BSE Equity']];
  const insExc = db.prepare(`INSERT INTO EXCN_MAST (CO_CODE,EXCN_CODE,EXCN_NAME,CITY,STATE) VALUES (?,?,?,?,?)`);
  for (const [c,nm] of exch) insExc.run(CO,c,nm,'Mumbai','Maharashtra');

  const grp = [['1000','Current Assets','A'],['1100','Bank Accounts','A'],['1200','Cash in Hand','A'],
    ['2000','Clients (Sundry Debtors)','A'],['3000','Current Liabilities','L'],['3100','Capital Account','L'],
    ['4000','Brokerage & Commission','I'],['4100','Other Income','I'],['5000','Direct Expenses','E'],
    ['5100','Exchange & Statutory Charges','E']];
  const insGrp = db.prepare(`INSERT INTO BSGR_MAST (CO_CODE,GR_CODE,GR_NAME,GR_TYPE) VALUES (?,?,?,?)`);
  for (const g of grp) insGrp.run(CO,...g);

  const acc = [['100001','Cash Account','1200','D',0],['110001','HDFC Bank C/A','1100','D',500000],
    ['410001','Brokerage Income','4000','C',0],['420001','Interest on Margin','4100','C',0],['510001','Exchange Transaction Charges','5100','D',0],
    ['510002','STT Paid','5100','D',0],['510003','Stamp Duty','5100','D',0],
    ['920001','Exchange Settlement A/c','3000','C',0],   // clearing contra for settlements
    ['310001','Capital Account','3100','C',500000]];     // balanced against opening bank
  const insAcc = db.prepare(`INSERT INTO ACCT_MAST (CO_CODE,AC_CODE,AC_NAME,GR_CODE) VALUES (?,?,?,?)`);
  const insAob = db.prepare(`INSERT INTO ACCT_OPBL (CO_CODE,YR_CODE,AC_CODE,OP_BAL,OP_SIGN) VALUES (?,?,?,?,?)`);
  for (const [c,nm,gr,sign,ob] of acc){ insAcc.run(CO,c,nm,gr); insAob.run(CO,YR,c,ob,sign); }

  const mem = [['C0001','Rajesh Traders','RAJESH','C','2000'],['C0002','Priya Investments','PRIYA','C','2000'],
    ['C0003','Amit Commodities','AMIT','C','2000'],['S0001','Partner Sub-Broker A','SUBBRK','S','2000']];
  const insMem = db.prepare(`INSERT INTO MEMB_MAST (CO_CODE,MEM_CODE,MEM_NAME,SORT_NAME,MEM_TYPE,AC_CODE) VALUES (?,?,?,?,?,?)`);
  for (const m of mem) insMem.run(CO,...m);

  const cmd = [['MCX','GOLD','Gold','BULLION',100,1],['MCX','SILVER','Silver','BULLION',30,1],
    ['MCX','CRUDEOIL','Crude Oil','ENERGY',100,1],['MCX','COPPER','Copper','METAL',2500,1],
    ['NSEFO','NIFTY','Nifty 50','INDEX',50,1],['NSEFO','BANKNIFTY','Bank Nifty','INDEX',15,1]];
  const insCmd = db.prepare(`INSERT INTO CMDT_MAST (CO_CODE,EXCN_CODE,CMD_CODE,CMD_NAME,CMD_GROP,LOT_SIZE,RAT_UNIT) VALUES (?,?,?,?,?,?,?)`);
  for (const [ex,cc,nm,gp,ls,ru] of cmd) insCmd.run(CO,ex,cc,nm,gp,ls,ru);

  const cont = [['MCX','GOLD','GOLD25FEB','Gold Feb 2025','2025-02-05',72000,100],
    ['MCX','SILVER','SILVER25MAR','Silver Mar 2025','2025-03-05',86000,30],
    ['MCX','CRUDEOIL','CRUDE25JAN','Crude Oil Jan 2025','2025-01-20',6200,100],
    ['NSEFO','NIFTY','NIFTY25JAN','Nifty Jan 2025','2025-01-30',23500,50],
    ['NSEFO','BANKNIFTY','BNF25JAN','Bank Nifty Jan 2025','2025-01-29',51000,15]];
  const insCont = db.prepare(`INSERT INTO CONT_MAST (CO_CODE,EXCN_CODE,CMD_TYPE,CMD_CODE,CONT_NO,CONT_NAME,Expiry_Date,Base_Price,Tradable_Lot) VALUES (?,?,'FUT',?,?,?,?,?,?)`);
  for (const [ex,cc,no,nm,exp,bp,lot] of cont) insCont.run(CO,ex,cc,no,nm,exp,bp,lot);

  // Equity scrips (cash segment)
  const scrips = [['RELIANCE','Reliance Industries Ltd','INE002A01018'],
    ['TCS','Tata Consultancy Services','INE467B01029'],
    ['INFY','Infosys Ltd','INE009A01021'],
    ['HDFCBANK','HDFC Bank Ltd','INE040A01034']];
  const insScrip = db.prepare(`INSERT INTO EQSC_MAST (CO_CODE,SC_CODE,SC_NAME,ISIN,EXCN_CODE) VALUES (?,?,?,?, 'NSEEQ')`);
  for (const s of scrips) insScrip.run(CO,...s);

  // Tax masters (faithful to original FMT STAX_MAST / STAX_DETL)
  const taxM = [
    ['100','STAX','SERVICE TAX RECEIVABLE','SERVICE TAX','S','P',18,100],
    ['200','STT','SECURITY TRAN. TAX RECEIVABLE','ON FUTURE','S','P',0.02,100],
    ['300','STCR','SEBI TRAN.CHARG RECEIVABLE','ON FUTURE','T','P',0.0035,100],
    ['500','SDT','STAMP DUTY','STAMP DUTY','T','P',0.002,100],
    ['999','NOTX','NO TAX','NO TAX','B','P',0,100],
  ];
  const insTM = db.prepare(`INSERT INTO STAX_MAST (CO_CODE,TAX_CODE,SHORT_NAME,TAX_DESC,TAX_TRNTYPE,TAX_ON,TAX_MTHD,TAX_RATE,TAX_PER) VALUES (?,?,?,?,?,?,?,?,?)`);
  for (const t of taxM) insTM.run(CO,...t);
  // STT: sell side 0.02% futures; SEBI/exch: both sides; stamp: buy side
  const taxD = [
    ['200','ON FUTURE','S','P',0.02,100,0],['200','ON OPTION','S','P',0.05,100,0],
    ['200','ON TRADING','S','P',0.025,100,0],['200','ON DELIVERY','B','P',0.1,100,0],
    ['300','ON FUTURE','T','P',0.0035,100,0],['300','ON OPTION','T','P',0.0495,100,0],
    ['500','STAMP DUTY','B','P',0.002,100,0],
    ['100','SERVICE TAX','B','P',18,100,0],
  ];
  const insTD = db.prepare(`INSERT INTO STAX_DETL (CO_CODE,TAX_CODE,SR_NO,TRAN_TYPE,TAX_ON,TAX_MTHD,TAX_RATE,TAX_PER,MIN_TAX) VALUES (?,?,?,?,?,?,?,?,?)`);
  taxD.forEach((t,i)=>insTD.run(CO,t[0],i,t[1],t[2],t[3],t[4],t[5],t[6]));

  // Day books (faithful ranges from original DYBK_HELP)
  const dyb = [['0100','Cash Book','CB','0'],['0200','Bank Book','BB','0'],['0300','Journal Voucher','JV','0'],
    ['0325','Rojmel','RJ','0'],['0350','Clearing Transaction','CL','0'],['1000','Rate Register','RR','1'],
    ['1320','Customer Transaction','CT','1'],['1330','Exchange Transaction','ET','1'],
    ['2020','Equity Client Transaction','EC','1']];
  const insDyb = db.prepare(`INSERT INTO DYBK_PARM (CO_CODE,YR_CODE,DB_CODE,DB_NAME,DB_SORT,ERP_MODL) VALUES (?,?,?,?,?,?)`);
  for (const d of dyb) insDyb.run(CO,YR,...d);

  console.log('[db] seeded demo company/year/masters');
}
seedIfEmpty();

// idempotent: make sure accounts added in later versions exist in older DBs
function ensureAccount(co, code, name, gr) {
  const has = db.prepare(`SELECT 1 x FROM ACCT_MAST WHERE CO_CODE=? AND AC_CODE=?`).get(co, code);
  if (!has) db.prepare(`INSERT INTO ACCT_MAST (CO_CODE,AC_CODE,AC_NAME,GR_CODE) VALUES (?,?,?,?)`).run(co, code, name, gr);
}
for (const c of db.prepare(`SELECT CO_CODE FROM COMP_PARM`).all()) {
  ensureAccount(c.CO_CODE, '420001', 'Interest on Margin', '4100');
  ensureAccount(c.CO_CODE, '920001', 'Exchange Settlement A/c', '3000');
  ensureAccount(c.CO_CODE, '410002', 'Option Premium Income', '4000');
}

// idempotent reference seed for the parameter masters (added in 1.1 full build)
function ensureRows(table, keyCols, rows) {
  for (const r of rows) {
    const where = keyCols.map(k => `${k}=?`).join(' AND ');
    const has = db.prepare(`SELECT 1 x FROM ${table} WHERE ${where}`).get(...keyCols.map(k => r[k]));
    if (!has) {
      const cols = Object.keys(r);
      db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map(k => r[k]));
    }
  }
}
for (const c of db.prepare(`SELECT CO_CODE FROM COMP_PARM`).all()) {
  const CO = c.CO_CODE, YR = '2425';
  ensureRows('CLTY_MAST', ['CO_CODE', 'CT_CODE'], [
    { CO_CODE: CO, CT_CODE: 'C', CT_NAME: 'Client (Retail)', BROK_RATE: 0.03, REMARK: '' },
    { CO_CODE: CO, CT_CODE: 'H', CT_NAME: 'HNI / Large Client', BROK_RATE: 0.02, REMARK: '' },
    { CO_CODE: CO, CT_CODE: 'P', CT_NAME: 'Proprietary', BROK_RATE: 0.01, REMARK: '' },
    { CO_CODE: CO, CT_CODE: 'S', CT_NAME: 'Sub-Broker', BROK_RATE: 0.025, REMARK: '' },
  ]);
  ensureRows('INST_MAST', ['CO_CODE', 'EXCN_CODE', 'INST_CODE'], [
    { CO_CODE: CO, EXCN_CODE: 'MCX', INST_CODE: 'FUTCOM', INST_NAME: 'Commodity Future' },
    { CO_CODE: CO, EXCN_CODE: 'MCX', INST_CODE: 'OPTFUT', INST_NAME: 'Options on Commodity Future' },
    { CO_CODE: CO, EXCN_CODE: 'NSEFO', INST_CODE: 'FUTIDX', INST_NAME: 'Index Future' },
    { CO_CODE: CO, EXCN_CODE: 'NSEFO', INST_CODE: 'FUTSTK', INST_NAME: 'Stock Future' },
    { CO_CODE: CO, EXCN_CODE: 'NSEFO', INST_CODE: 'OPTIDX', INST_NAME: 'Index Option' },
    { CO_CODE: CO, EXCN_CODE: 'NSEEQ', INST_CODE: 'EQ', INST_NAME: 'Equity Cash' },
  ]);
  ensureRows('UTID_MAST', ['CO_CODE', 'EXCN_CODE', 'USER_TID'], [
    { CO_CODE: CO, EXCN_CODE: 'MCX', USER_TID: 'MCX001', UTID_NAME: 'Main Dealing Terminal', PRO_CLIENT: 'C', MEMB_NO: '' },
    { CO_CODE: CO, EXCN_CODE: 'NSEFO', USER_TID: 'FO001', UTID_NAME: 'F&O Terminal', PRO_CLIENT: 'C', MEMB_NO: '' },
  ]);
  // ledger-posting + settlement parameters (accounts the settlement/voucher flow uses)
  ensureRows('LEDR_PARM', ['CO_CODE', 'YR_CODE', 'DB_CODE', 'SR_NO'], [
    { CO_CODE: CO, YR_CODE: YR, DB_CODE: '0100', SR_NO: 1, AC_DESC: 'Cash Book control', AC_CODE: '100001', MEM_NO: '' },
    { CO_CODE: CO, YR_CODE: YR, DB_CODE: '0200', SR_NO: 1, AC_DESC: 'Bank Book control', AC_CODE: '110001', MEM_NO: '' },
  ]);
  ensureRows('SETL_PARM', ['CO_CODE', 'YR_CODE', 'EXCN_CODE', 'SR_NO'], [
    { CO_CODE: CO, YR_CODE: YR, EXCN_CODE: 'MCX', SR_NO: 1, AC_DESC: 'Exchange Settlement A/c', AC_CODE: '920001', DB_CODE: 'MCX' },
    { CO_CODE: CO, YR_CODE: YR, EXCN_CODE: 'MCX', SR_NO: 2, AC_DESC: 'Brokerage Income', AC_CODE: '410001', DB_CODE: 'MCX' },
    { CO_CODE: CO, YR_CODE: YR, EXCN_CODE: 'NSEFO', SR_NO: 1, AC_DESC: 'Exchange Settlement A/c', AC_CODE: '920001', DB_CODE: 'NSEFO' },
  ]);
}

// ---- small helpers used by the API ----------------------------------------
// node:sqlite cannot bind `undefined`; normalise it (and NaN) to null.
const nn = (p) => p.map(v => (v === undefined || (typeof v === 'number' && Number.isNaN(v))) ? null : v);
export function all(sql, ...p){ return db.prepare(sql).all(...nn(p)); }
export function get(sql, ...p){ return db.prepare(sql).get(...nn(p)); }
export function run(sql, ...p){ return db.prepare(sql).run(...nn(p)); }
