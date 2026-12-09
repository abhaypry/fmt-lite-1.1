// Field definitions for each master screen (drives the generic grid+form).
export type FieldType = 'text' | 'num' | 'select' | 'date';
export interface Field { name: string; label: string; type?: FieldType; width?: number;
  options?: () => Promise<{ value: string; label: string }[]>; ro?: boolean; req?: boolean; }
export interface MasterDef { table: string; title: string; sub: string;
  fields: Field[]; grid: string[]; keys: string[]; scoped?: ('CO_CODE'|'YR_CODE'|'EXCN_CODE')[]; }

// Screen layout used by FMT Pro for each master:
//  prop = key fields + Name/Value grid (Exchange, Contract, Terminal User)
//  form = key fields + labelled field panel (Symbol, Client, Account, Opening Balance)
//  list = list on the left, detail on the right (Client Type, Instrument, BS Group, Day Book)
export type Layout = 'prop' | 'form' | 'list';
export const LAYOUT: Record<string, Layout> = {
  EXCN_MAST: 'prop', CONT_MAST: 'prop', UTID_MAST: 'prop', COMP_PARM: 'prop', COMP_REMK: 'prop',
  CMDT_MAST: 'form', EQSC_MAST: 'form', ACCT_MAST: 'form', ACCT_OPBL: 'form', MEMB_MAST: 'form', MEMB_OPBL: 'form',
  BSGR_MAST: 'list', CLTY_MAST: 'list', INST_MAST: 'list', DYBK_PARM: 'list', STAX_MAST: 'list',
  LEDR_PARM: 'list', SETL_PARM: 'list', USER_MAST: 'list',
};

import { api } from './api';

const excnOpts = () => api.master('EXCN_MAST').then((r: any[]) =>
  r.map(x => ({ value: x.EXCN_CODE, label: `${x.EXCN_CODE} — ${x.EXCN_NAME}` })));
const grpOpts = () => api.master('BSGR_MAST').then((r: any[]) =>
  r.map(x => ({ value: x.GR_CODE, label: `${x.GR_CODE} — ${x.GR_NAME}` })));
const acctOpts = () => api.master('ACCT_MAST').then((r: any[]) =>
  r.map(x => ({ value: x.AC_CODE, label: `${x.AC_CODE} — ${x.AC_NAME}` })));
const instOpts = () => api.master('INST_MAST').then((r: any[]) =>
  [...new Map(r.map(x => [x.INST_CODE, { value: x.INST_CODE, label: `${x.INST_CODE} — ${x.INST_NAME}` }])).values()]);
const sdtOpts = () => api.master('STAX_MAST').then((r: any[]) =>
  r.filter(x => /^5\d\d$/.test(String(x.TAX_CODE))).map(x => ({ value: x.TAX_CODE, label: `${x.TAX_CODE} — ${x.SHORT_NAME || x.TAX_DESC || ''}` })));
const dybkOpts = () => api.master('DYBK_PARM').then((r: any[]) =>
  r.map(x => ({ value: x.DB_CODE, label: `${x.DB_CODE} — ${x.DB_NAME}` })));

export const DEFS: Record<string, MasterDef> = {
  EXCN_MAST: { table: 'EXCN_MAST', title: 'Exchange Master', sub: 'Trading exchanges / segments', keys: ['CO_CODE','EXCN_CODE'], scoped: ['CO_CODE'],
    grid: ['EXCN_CODE','EXCN_NAME','CITY','STATE'],
    fields: [{name:'EXCN_CODE',label:'Exchange Code',req:true},{name:'EXCN_NAME',label:'Exchange Name',req:true},
      {name:'CON_PRSN',label:'Contact Person'},{name:'CON_DESG',label:'Designation'},
      {name:'ADD1',label:'Address 1'},{name:'ADD2',label:'Address 2'},{name:'ADD3',label:'Address 3'},
      {name:'CITY',label:'City'},{name:'PIN',label:'Pin'},{name:'STATE',label:'State'},{name:'CONTRY',label:'Country'},
      {name:'PHONE',label:'Phone'},{name:'FAX',label:'Fax'},{name:'EMAIL',label:'Email'},{name:'MOBILE',label:'Mobile'},{name:'URL',label:'URL'}] },

  CMDT_MAST: { table: 'CMDT_MAST', title: 'Symbol Master', sub: 'Tradable commodities / symbols (scripts)', keys:['CO_CODE','EXCN_CODE','CMD_TYPE','CMD_CODE'], scoped:['CO_CODE'],
    grid: ['EXCN_CODE','CMD_TYPE','CMD_CODE','CMD_NAME','LOT_SIZE','MSR_UNIT'],
    fields:[{name:'EXCN_CODE',label:'Exchange Code',type:'select',options:excnOpts,req:true},
      {name:'CMD_CODE',label:'Symbol (Script)',req:true},
      {name:'CMD_TYPE',label:'Instrument Type',type:'select',options:instOpts},
      {name:'CMD_NAME',label:'Symbol Description',req:true},{name:'EXCSC_CODE',label:'Exchange Script Code'},
      {name:'SDT_CODE',label:'Stamp Duty Code',type:'select',options:sdtOpts},
      {name:'LOT_KGS',label:'1 Lot = Units (Kgs/Nos)',type:'num'},{name:'RAT_DECML',label:'Decimal Point For Rate',type:'num'},
      {name:'LOT_UNIT',label:'Tradable Lot (Lot Tick)',type:'num'},{name:'RAT_FRAC',label:'Rate Tick',type:'num'},
      {name:'RAT_UNIT',label:'Rate Quoted For Units (Kgs/Nos)',type:'num'},{name:'MSR_UNIT',label:'Measuring Unit'},
      {name:'LOT_SIZE',label:'Lot Size',type:'num'},{name:'STT_OPT',label:'Calculate CTT Amount',type:'select',options:async()=>[{value:'Y',label:'Y - Yes'},{value:'N',label:'N - No'}]}] },

  CONT_MAST: { table:'CONT_MAST', title:'Contract Master', sub:'Expiry-wise contracts', keys:['CO_CODE','EXCN_CODE','CMD_TYPE','CMD_CODE','CONT_NO'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','CMD_TYPE','CMD_CODE','CONT_NO','CONT_NAME','Expiry_Date','Base_Price','Tradable_Lot'],
    fields:[{name:'EXCN_CODE',label:'Exchange Code',type:'select',options:excnOpts,req:true},
      {name:'CMD_CODE',label:'Symbol (Script) Code',req:true},{name:'CONT_NO',label:'Contract No',req:true},
      {name:'CMD_TYPE',label:'Instrument Type',type:'select',options:instOpts},{name:'CONT_NAME',label:'Contract Name'},
      {name:'Expiry_Date',label:'Expiry Date',type:'date'},{name:'Base_Price',label:'Base Price',type:'num'},
      {name:'Description',label:'Description'},{name:'Quote_Quantity',label:'Quote Quantity',type:'num'},{name:'Quote_Unit',label:'Quote Unit'},
      {name:'Tradable_Lot',label:'Tradable Lot',type:'num'},{name:'Price_Tick',label:'Price Tick',type:'num'},
      {name:'Contract_Start_Date',label:'Contract Start Date',type:'date'},{name:'Contract_End_Date',label:'Contract End Date',type:'date'},{name:'Tender_Start_Date',label:'Tender Start Date',type:'date'},{name:'Tender_End_Date',label:'Tender End Date',type:'date'},{name:'Delivery_Start_Date',label:'Delivery Start Date',type:'date'},{name:'Delivery_End_Date',label:'Delivery End Date',type:'date'},
      {name:'Margin_Indicator',label:'Margin Indicator'},
      {name:'Regular_Buy_Margin',label:'Regular Buy Margin',type:'num'},{name:'Regular_Sell_Margin',label:'Regular Sell Margin',type:'num'},{name:'Special_Buy_Margin',label:'Special Buy Margin',type:'num'},{name:'Special_Sell_Margin',label:'Special Sell Margin',type:'num'},{name:'Tender_Buy_Margin',label:'Tender Buy Margin',type:'num'},{name:'Tender_Sell_Margin',label:'Tender Sell Margin',type:'num'},{name:'Delivery_Buy_Margin',label:'Delivery Buy Margin',type:'num'},{name:'Delivery_Sell_Margin',label:'Delivery Sell Margin',type:'num'},{name:'Limit_For_AllClient',label:'Limit For AllClient',type:'num'},{name:'Limit_ForOnly_AllClient',label:'Limit ForOnly AllClient',type:'num'},{name:'Limit_ForOnly_AllOwn',label:'Limit ForOnly AllOwn',type:'num'},{name:'Limit_PerClient_Account',label:'Limit PerClient Account',type:'num'},{name:'Limit_PerOwn_Account',label:'Limit PerOwn Account',type:'num'}] },

  BSGR_MAST: { table:'BSGR_MAST', title:'Balance Sheet Group Master', sub:'Account groups for final reports', keys:['CO_CODE','GR_CODE'], scoped:['CO_CODE'],
    grid:['GR_CODE','GR_NAME','GR_TYPE'],
    fields:[{name:'GR_CODE',label:'Group Code',req:true},{name:'GR_NAME',label:'Group Name',req:true},
      {name:'GR_TYPE',label:'Type',type:'select',options:async()=>[{value:'A',label:'A - Asset'},{value:'L',label:'L - Liability'},{value:'I',label:'I - Income'},{value:'E',label:'E - Expense'}]}] },

  ACCT_MAST: { table:'ACCT_MAST', title:'Account Master', sub:'Ledger accounts', keys:['CO_CODE','AC_CODE'], scoped:['CO_CODE'],
    grid:['AC_CODE','AC_NAME','GR_CODE','CITY'],
    fields:[{name:'AC_CODE',label:'Account Code',req:true},{name:'AC_NAME',label:'Account Name',req:true},
      {name:'GR_CODE',label:'Group Code',type:'select',options:grpOpts,req:true},
      {name:'CON_PRSN',label:'Contact Person'},{name:'CON_DESG',label:'Designation'},
      {name:'ADD1',label:'Address 1'},{name:'ADD2',label:'Address 2'},{name:'ADD3',label:'Address 3'},
      {name:'CITY',label:'City'},{name:'PIN',label:'Pin'},{name:'STATE',label:'State'},{name:'CONTRY',label:'Country'},
      {name:'PHONE',label:'Phone No.'},{name:'FAX',label:'Fax'},{name:'EMAIL',label:'Email'},{name:'MOBILE',label:'Mobile'},{name:'URL',label:'URL'}] },

  ACCT_OPBL: { table:'ACCT_OPBL', title:'Account Opening Balance', sub:'Year opening balances (accounts)', keys:['CO_CODE','YR_CODE','AC_CODE'], scoped:['CO_CODE','YR_CODE'],
    grid:['AC_CODE','OP_BAL','OP_SIGN'],
    fields:[{name:'AC_CODE',label:'Account Code',req:true},{name:'OP_BAL',label:'Opening Balance',type:'num'},
      {name:'OP_SIGN',label:'Dr/Cr',type:'select',options:async()=>[{value:'D',label:'Debit'},{value:'C',label:'Credit'}]}] },

  MEMB_MAST: { table:'MEMB_MAST', title:'Client Master', sub:'Clients / sub-brokers', keys:['CO_CODE','MEM_CODE'], scoped:['CO_CODE'],
    grid:['MEM_CODE','MEM_NAME','SORT_NAME','MEM_TYPE','CITY','MOBILE','PAN_NO'],
    fields:[{name:'MEM_CODE',label:'Client Code',req:true},{name:'MEM_NAME',label:'Client Name',req:true},
      {name:'SORT_NAME',label:'Short Name'},{name:'MEM_TYPE',label:'Type',type:'select',options:async()=>[{value:'C',label:'C - Client'},{value:'S',label:'S - Sub Broker'},{value:'P',label:'P - Proprietary'}]},
      {name:'CON_PRSN',label:'Contact Person'},{name:'ADD1',label:'Address'},{name:'CITY',label:'City'},{name:'STATE',label:'State'},
      {name:'PHONE',label:'Phone'},{name:'MOBILE',label:'Mobile'},{name:'EMAIL',label:'Email'},{name:'PAN_NO',label:'PAN'},
      {name:'REC_INT',label:'Interest Rec %',type:'num'},{name:'PAY_INT',label:'Interest Pay %',type:'num'}] },

  MEMB_OPBL: { table:'MEMB_OPBL', title:'Client Opening Balance', sub:'Year opening balances (clients)', keys:['CO_CODE','YR_CODE','MEM_CODE'], scoped:['CO_CODE','YR_CODE'],
    grid:['MEM_CODE','OP_BAL','OP_SIGN'],
    fields:[{name:'MEM_CODE',label:'Client Code',req:true},{name:'OP_BAL',label:'Opening Balance',type:'num'},
      {name:'OP_SIGN',label:'Dr/Cr',type:'select',options:async()=>[{value:'D',label:'Debit'},{value:'C',label:'Credit'}]}] },

  STAX_MAST: { table:'STAX_MAST', title:'Tax Master', sub:'STT / SEBI / stamp / service tax', keys:['CO_CODE','TAX_CODE'], scoped:['CO_CODE'],
    grid:['TAX_CODE','SHORT_NAME','TAX_DESC','TAX_ON','TAX_RATE','TAX_PER'],
    fields:[{name:'TAX_CODE',label:'Tax Code',req:true},{name:'SHORT_NAME',label:'Short Name'},{name:'TAX_DESC',label:'Description'},
      {name:'TAX_TRNTYPE',label:'Transaction Type'},{name:'TAX_ON',label:'On (B/S/T)'},{name:'TAX_MTHD',label:'Method (P)'},
      {name:'TAX_RATE',label:'Rate %',type:'num'},{name:'TAX_PER',label:'Per',type:'num'}] },

  EQSC_MAST: { table: 'EQSC_MAST', title: 'Equity Scrip Master', sub: 'Cash-segment shares / ISIN', keys: ['CO_CODE', 'SC_CODE'], scoped: ['CO_CODE'],
    grid: ['SC_CODE', 'SC_NAME', 'ISIN', 'EXCN_CODE', 'FACE_VAL'],
    fields: [{ name: 'SC_CODE', label: 'Scrip Code / Symbol', req: true }, { name: 'SC_NAME', label: 'Scrip Name', req: true },
      { name: 'ISIN', label: 'ISIN' }, { name: 'EXCN_CODE', label: 'Exchange', type: 'select', options: excnOpts },
      { name: 'FACE_VAL', label: 'Face Value', type: 'num' }] },

  DYBK_PARM: { table:'DYBK_PARM', title:'Day Book Master', sub:'Voucher day books', keys:['CO_CODE','YR_CODE','DB_CODE'], scoped:['CO_CODE','YR_CODE'],
    grid:['DB_CODE','DB_NAME','DB_SORT','ERP_MODL'],
    fields:[{name:'DB_CODE',label:'Day Book Code',req:true},{name:'DB_NAME',label:'Name',req:true},{name:'DB_SORT',label:'Short'},
      {name:'ERP_MODL',label:'Module (0=Acct 1=Txn)'}] },

  LEDR_PARM: { table:'LEDR_PARM', title:'Ledger Parameter Master', sub:'Which ledger account each day book posts into', keys:['CO_CODE','YR_CODE','DB_CODE','SR_NO'], scoped:['CO_CODE','YR_CODE'],
    grid:['DB_CODE','SR_NO','AC_DESC','AC_CODE','MEM_NO'],
    fields:[{name:'DB_CODE',label:'Day Book Code',type:'select',options:dybkOpts,req:true},{name:'SR_NO',label:'Sr No',type:'num',req:true},
      {name:'AC_DESC',label:'Description'},{name:'AC_CODE',label:'A/c Code',type:'select',options:acctOpts},{name:'MEM_NO',label:'Client Code'}] },

  SETL_PARM: { table:'SETL_PARM', title:'Settlement Parameter Master', sub:'Ledger accounts used when settling an exchange', keys:['CO_CODE','YR_CODE','EXCN_CODE','SR_NO'], scoped:['CO_CODE','YR_CODE'],
    grid:['EXCN_CODE','SR_NO','AC_DESC','AC_CODE','MEM_NO','DB_CODE'],
    fields:[{name:'EXCN_CODE',label:'Excn Code',type:'select',options:excnOpts,req:true},{name:'SR_NO',label:'Sr No',type:'num',req:true},
      {name:'AC_DESC',label:'Description'},{name:'AC_CODE',label:'A/c Code',type:'select',options:acctOpts},{name:'MEM_NO',label:'Client Code'},
      {name:'DB_CODE',label:'Db Code'}] },

  CLTY_MAST: { table:'CLTY_MAST', title:'Client Type', sub:'01 to 10 exchanges · 11 onward client and others', keys:['CO_CODE','CT_CODE'], scoped:['CO_CODE'],
    grid:['CT_CODE','CT_NAME'],
    fields:[{name:'CT_CODE',label:'Code',req:true},{name:'CT_NAME',label:'Description',req:true}] },

  UTID_MAST: { table:'UTID_MAST', title:'Terminal UserID Master', sub:'Exchange trading terminal IDs (UTID)', keys:['CO_CODE','EXCN_CODE','USER_TID'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','USER_TID','UTID_NAME','PRO_CLIENT','MEMB_NO'],
    fields:[{name:'EXCN_CODE',label:'Exchange Code',type:'select',options:excnOpts,req:true},{name:'USER_TID',label:'Terminal User Id',req:true},
      {name:'UTID_NAME',label:'Terminal Name'},{name:'PRO_CLIENT',label:'Pro/Client',type:'select',options:async()=>[{value:'C',label:'Client'},{value:'P',label:'Proprietary'}]},
      {name:'MEMB_NO',label:'Client Code'},
      {name:'CON_PRSN',label:'Contact Person'},{name:'CON_DESG',label:'Designation'},
      {name:'ADD1',label:'Address 1'},{name:'ADD2',label:'Address 2'},{name:'ADD3',label:'Address 3'},
      {name:'CITY',label:'City'},{name:'PIN',label:'Pin'},{name:'STATE',label:'State'},{name:'CONTRY',label:'Country'},
      {name:'PHONE',label:'Phone'},{name:'FAX',label:'Fax'},{name:'EMAIL',label:'Email'},{name:'MOBILE',label:'Mobile'},{name:'URL',label:'URL'}] },

  INST_MAST: { table:'INST_MAST', title:'Instrument Master', sub:'Instrument (CmdTypeId) per exchange', keys:['CO_CODE','EXCN_CODE','INST_CODE'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','INST_CODE','INST_NAME'],
    fields:[{name:'EXCN_CODE',label:'Excn Code',type:'select',options:excnOpts,req:true},{name:'INST_CODE',label:'CmdTypeId',req:true},
      {name:'INST_NAME',label:'Name',req:true}] },

  USER_MAST: { table:'USER_MAST', title:'User Maintenance', sub:'Login users & rights', keys:['US_CODE'],
    grid:['US_CODE','US_NAME','US_LEVEL','STATUS'],
    fields:[{name:'US_CODE',label:'User Code',req:true},{name:'US_NAME',label:'User Name',req:true},{name:'PASS_WORD',label:'Password'},
      {name:'US_LEVEL',label:'User Level'},
      {name:'AED_COM',label:'Add/Edit Company',type:'select',options:async()=>[{value:'Y',label:'Y - Yes'},{value:'N',label:'N - No'}]},{name:'AED_YR',label:'Add/Edit Year',type:'select',options:async()=>[{value:'Y',label:'Y - Yes'},{value:'N',label:'N - No'}]},
      {name:'ADD_DEL',label:'Add/Delete Rights',type:'select',options:async()=>[{value:'Y',label:'Y - Yes'},{value:'N',label:'N - No'}]},{name:'CHNG_RGHT',label:'Change Rights',type:'select',options:async()=>[{value:'Y',label:'Y - Yes'},{value:'N',label:'N - No'}]},
      {name:'STATUS',label:'Status',type:'select',options:async()=>[{value:'A',label:'Active'},{value:'D',label:'Disabled'}]}] },

  COMP_PARM: { table:'COMP_PARM', title:'Company SetUp', sub:'Company details', keys:['CO_CODE'], scoped:['CO_CODE'],
    grid:['CO_CODE','CO_NAME','CO_CITY','PAN_NO'],
    fields:[{name:'CO_CODE',label:'Company Code',req:true,ro:true},{name:'CO_NAME',label:'Company Name',req:true},
      {name:'CO_ADD1',label:'Address 1'},{name:'CO_ADD2',label:'Address 2'},{name:'CO_ADD3',label:'Address 3'},
      {name:'CO_CITY',label:'City'},{name:'CO_PIN',label:'Pin'},{name:'CO_STATE',label:'State'},{name:'CO_COUNTRY',label:'Country'},
      {name:'CO_PHONE',label:'Phone'},{name:'CO_FAX',label:'Fax'},{name:'CO_EMAIL',label:'Email'},{name:'CO_URL',label:'URL'},
      {name:'PAN_NO',label:'PAN No'},{name:'IT_WARD_NO',label:'IT Ward No'},{name:'TDS_NO',label:'TDS No'},{name:'TDS_CIRCLE',label:'TDS Circle'},
      {name:'SERVICE_TAX_NO',label:'Service Tax No'},{name:'LST_TINO',label:'LST TIN No'},{name:'CST_TINNO',label:'CST TIN No'},
      {name:'JURISDICTION',label:'Jurisdiction'},{name:'CO_REMARK',label:'Remark'}] },

  COMP_REMK: { table:'COMP_REMK', title:'Software SetUp', sub:'Charge & option switches', keys:['CO_CODE'], scoped:['CO_CODE'],
    grid:['CO_CODE','BROKERAGE','SECU_TRAN_TAX','REGU_TRAN_CHGS','STAMP_DUTY','SERVICE_TAX'],
    fields:[{name:'CO_CODE',label:'Company Code',req:true,ro:true},
      {name:'BROKERAGE',label:'Brokerage'},
      {name:'MIN_BROKERAGE',label:'Minimum Brokerage'},
      {name:'CLEARING_CHARGE',label:'Clearing Charge'},
      {name:'CHARITY_FUND',label:'Charity Fund'},
      {name:'EXCN_TRAN_CHGS',label:'Exchange Transaction Charges'},
      {name:'SERVICE_TAX',label:'Service Tax'},
      {name:'SECU_TRAN_TAX',label:'Security Transaction Tax'},
      {name:'REGU_TRAN_CHGS',label:'Regulatory Transaction Charges'},
      {name:'STAMP_DUTY',label:'Stamp Duty'},
      {name:'OTHER_CHARGES',label:'Other Charges'},
      {name:'MARGIN',label:'Margin'},
      {name:'MARGIN_INTEREST',label:'Margin Interest'},
      {name:'MARGIN_INTEREST_POSTING',label:'Margin Interest Posting'},
      {name:'SUB_BROKER_BROKERAGE',label:'Sub Broker Brokerage'},
      {name:'SOFTWARE_STYLE',label:'Software Style'},
      {name:'CODE_NAME_WISE',label:'Code / Name Wise'},
      {name:'DEFAULT_BILL',label:'Default Bill'},
      {name:'PRE_PRINTED_BILL',label:'Pre Printed Bill'},
      {name:'BILL_REPORT_FILE_NAME',label:'Bill Report File Name'},
      {name:'PRE_PRINTED_CNOTE',label:'Pre Printed Contract Note'},
      {name:'CNOTE_REPORT_FILE_NAME',label:'Contract Note Report File Name'},
      {name:'DEFAULT_NOP_GROUP',label:'Default NOP Group'},
      {name:'DEFAULT_NOP_RATE',label:'Default NOP Rate'},
      {name:'DEFAULT_NOP_FORMAT',label:'Default NOP Format'},
      {name:'DEFAULT_CLGSUM_GROUP',label:'Default Clearing Summary Group'},
      {name:'BKRG_IN_CLG_SUM',label:'Brokerage In Clearing Summary'},
      {name:'DEFAULT_TRBL_REPT',label:'Default Trial Balance Report'},
      {name:'DEFAULT_TRBL_SIZE',label:'Default Trial Balance Size'},
      {name:'DEFAULT_TRBL_FORMAT',label:'Default Trial Balance Format'},
      {name:'BANK_CONTRA_ENTRY',label:'Bank Contra Entry'},
      {name:'DOLLAR_RUPEE_OPT',label:'Dollar / Rupee (D/R)'}] },
};
