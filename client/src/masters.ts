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
const dybkOpts = () => api.master('DYBK_PARM').then((r: any[]) =>
  r.map(x => ({ value: x.DB_CODE, label: `${x.DB_CODE} — ${x.DB_NAME}` })));

export const DEFS: Record<string, MasterDef> = {
  EXCN_MAST: { table: 'EXCN_MAST', title: 'Exchange Master', sub: 'Trading exchanges / segments', keys: ['CO_CODE','EXCN_CODE'], scoped: ['CO_CODE'],
    grid: ['EXCN_CODE','EXCN_NAME','CITY','STATE'],
    fields: [{name:'EXCN_CODE',label:'Exchange Code',req:true},{name:'EXCN_NAME',label:'Exchange Name',req:true},
      {name:'CITY',label:'City'},{name:'STATE',label:'State'},{name:'PHONE',label:'Phone'},{name:'EMAIL',label:'Email'}] },

  CMDT_MAST: { table: 'CMDT_MAST', title: 'Symbol Master', sub: 'Tradable commodities / symbols (scripts)', keys:['CO_CODE','EXCN_CODE','CMD_CODE'], scoped:['CO_CODE'],
    grid: ['EXCN_CODE','CMD_CODE','CMD_NAME','CMD_GROP','LOT_SIZE','RAT_UNIT','STT_OPT'],
    fields:[{name:'EXCN_CODE',label:'Exchange',type:'select',options:excnOpts,req:true},
      {name:'CMD_CODE',label:'Commodity Code',req:true},{name:'CMD_NAME',label:'Commodity Name',req:true},
      {name:'CMD_GROP',label:'Group'},{name:'LOT_SIZE',label:'Lot Size',type:'num'},{name:'RAT_UNIT',label:'Rate Unit',type:'num'},
      {name:'NOP_LIMIT',label:'NOP Limit',type:'num'},{name:'STT_OPT',label:'STT Applicable (Y/N)'}] },

  CONT_MAST: { table:'CONT_MAST', title:'Contract Master', sub:'Expiry-wise contracts', keys:['CO_CODE','EXCN_CODE','CMD_CODE','CONT_NO'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','CMD_CODE','CONT_NO','CONT_NAME','Expiry_Date','Base_Price','Tradable_Lot'],
    fields:[{name:'EXCN_CODE',label:'Exchange',type:'select',options:excnOpts,req:true},
      {name:'CMD_CODE',label:'Commodity Code',req:true},{name:'CONT_NO',label:'Contract No',req:true},
      {name:'CONT_NAME',label:'Contract Name'},{name:'Expiry_Date',label:'Expiry Date',type:'date'},
      {name:'Base_Price',label:'Base Price',type:'num'},{name:'Tradable_Lot',label:'Tradable Lot',type:'num'},
      {name:'Price_Tick',label:'Price Tick',type:'num'}] },

  BSGR_MAST: { table:'BSGR_MAST', title:'Balance Sheet Group Master', sub:'Account groups for final reports', keys:['CO_CODE','GR_CODE'], scoped:['CO_CODE'],
    grid:['GR_CODE','GR_NAME','GR_TYPE'],
    fields:[{name:'GR_CODE',label:'Group Code',req:true},{name:'GR_NAME',label:'Group Name',req:true},
      {name:'GR_TYPE',label:'Type',type:'select',options:async()=>[{value:'A',label:'A - Asset'},{value:'L',label:'L - Liability'},{value:'I',label:'I - Income'},{value:'E',label:'E - Expense'}]}] },

  ACCT_MAST: { table:'ACCT_MAST', title:'Account Master', sub:'Ledger accounts', keys:['CO_CODE','AC_CODE'], scoped:['CO_CODE'],
    grid:['AC_CODE','AC_NAME','GR_CODE','CITY','PAN_NO'],
    fields:[{name:'AC_CODE',label:'Account Code',req:true},{name:'AC_NAME',label:'Account Name',req:true},
      {name:'GR_CODE',label:'Group',type:'select',options:grpOpts,req:true},{name:'CON_PRSN',label:'Contact Person'},
      {name:'ADD1',label:'Address'},{name:'CITY',label:'City'},{name:'STATE',label:'State'},
      {name:'PHONE',label:'Phone'},{name:'MOBILE',label:'Mobile'},{name:'EMAIL',label:'Email'},{name:'PAN_NO',label:'PAN'}] },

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
    fields:[{name:'DB_CODE',label:'Day Book',type:'select',options:dybkOpts,req:true},{name:'SR_NO',label:'Sr No',type:'num',req:true},
      {name:'AC_DESC',label:'Description'},{name:'AC_CODE',label:'Account',type:'select',options:acctOpts},{name:'MEM_NO',label:'Client Code'}] },

  SETL_PARM: { table:'SETL_PARM', title:'Settlement Parameter Master', sub:'Ledger accounts used when settling an exchange', keys:['CO_CODE','YR_CODE','EXCN_CODE','SR_NO'], scoped:['CO_CODE','YR_CODE'],
    grid:['EXCN_CODE','SR_NO','AC_DESC','AC_CODE','DB_CODE'],
    fields:[{name:'EXCN_CODE',label:'Exchange',type:'select',options:excnOpts,req:true},{name:'SR_NO',label:'Sr No',type:'num',req:true},
      {name:'AC_DESC',label:'Description'},{name:'AC_CODE',label:'Account',type:'select',options:acctOpts},{name:'DB_CODE',label:'Day Book / Tag'}] },

  CLTY_MAST: { table:'CLTY_MAST', title:'Client Type Master', sub:'Client categories & default brokerage', keys:['CO_CODE','CT_CODE'], scoped:['CO_CODE'],
    grid:['CT_CODE','CT_NAME','BROK_RATE','REMARK'],
    fields:[{name:'CT_CODE',label:'Type Code',req:true},{name:'CT_NAME',label:'Type Name',req:true},
      {name:'BROK_RATE',label:'Default Brokerage %',type:'num'},{name:'REMARK',label:'Remark'}] },

  UTID_MAST: { table:'UTID_MAST', title:'Terminal User Master', sub:'Exchange trading terminal IDs (UTID)', keys:['CO_CODE','EXCN_CODE','USER_TID'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','USER_TID','UTID_NAME','PRO_CLIENT','MEMB_NO'],
    fields:[{name:'EXCN_CODE',label:'Exchange',type:'select',options:excnOpts,req:true},{name:'USER_TID',label:'Terminal ID',req:true},
      {name:'UTID_NAME',label:'Terminal Name'},{name:'PRO_CLIENT',label:'Pro/Client',type:'select',options:async()=>[{value:'C',label:'Client'},{value:'P',label:'Proprietary'}]},
      {name:'MEMB_NO',label:'Mapped Client'}] },

  INST_MAST: { table:'INST_MAST', title:'Instrument Type', sub:'Instrument / product types per exchange', keys:['CO_CODE','EXCN_CODE','INST_CODE'], scoped:['CO_CODE'],
    grid:['EXCN_CODE','INST_CODE','INST_NAME'],
    fields:[{name:'EXCN_CODE',label:'Exchange',type:'select',options:excnOpts,req:true},{name:'INST_CODE',label:'Instrument Code',req:true},
      {name:'INST_NAME',label:'Instrument Name',req:true}] },

  USER_MAST: { table:'USER_MAST', title:'User Maintenance', sub:'Login users & rights', keys:['US_CODE'],
    grid:['US_CODE','US_NAME','US_LEVEL','US_GROUP','STATUS'],
    fields:[{name:'US_CODE',label:'User Code',req:true},{name:'US_NAME',label:'User Name',req:true},{name:'PASS_WORD',label:'Password'},
      {name:'US_LEVEL',label:'Level (0-9)'},{name:'US_GROUP',label:'Group'},
      {name:'STATUS',label:'Status',type:'select',options:async()=>[{value:'A',label:'Active'},{value:'D',label:'Disabled'}]}] },

  COMP_PARM: { table:'COMP_PARM', title:'Company SetUp', sub:'Company details', keys:['CO_CODE'], scoped:['CO_CODE'],
    grid:['CO_CODE','CO_NAME','CO_CITY','PAN_NO'],
    fields:[{name:'CO_CODE',label:'Company Code',req:true,ro:true},{name:'CO_NAME',label:'Company Name',req:true},
      {name:'CO_ADD1',label:'Address'},{name:'CO_CITY',label:'City'},{name:'CO_STATE',label:'State'},
      {name:'CO_PHONE',label:'Phone'},{name:'CO_EMAIL',label:'Email'},{name:'PAN_NO',label:'PAN'},{name:'SERVICE_TAX_NO',label:'GST/Service Tax No'},
      {name:'CO_REMARK',label:'Remark'}] },

  COMP_REMK: { table:'COMP_REMK', title:'Software SetUp', sub:'Charge & tax switches', keys:['CO_CODE'], scoped:['CO_CODE'],
    grid:['CO_CODE','BROKERAGE','SECU_TRAN_TAX','REGU_TRAN_CHGS','STAMP_DUTY','SERVICE_TAX'],
    fields:[{name:'CO_CODE',label:'Company Code',req:true,ro:true},
      {name:'BROKERAGE',label:'Charge Brokerage (Y/N)'},{name:'SECU_TRAN_TAX',label:'Charge STT (Y/N)'},
      {name:'REGU_TRAN_CHGS',label:'Exchange/SEBI Charges (Y/N)'},{name:'STAMP_DUTY',label:'Stamp Duty (Y/N)'},
      {name:'SERVICE_TAX',label:'Service Tax/GST (Y/N)'},{name:'DOLLAR_RUPEE_OPT',label:'Currency (R/D)'}] },
};
