// Full menu tree mirroring the original FMT MENU_DSGN. Every leaf now points at a
// working screen (`view`). Report variants that share data with another report
// (e.g. the several bill / clearing layouts) route to that report.
export interface MenuNode { label: string; view?: string; sc?: string; children?: MenuNode[]; }

export const MENU: MenuNode[] = [
  { label: 'MASTER', children: [
    { label: 'Exchange Master', view: 'm:EXCN_MAST' },
    { label: 'Symbol Master', view: 'm:CMDT_MAST' },
    { label: 'Contract Master', view: 'm:CONT_MAST' },
    { label: 'Equity Scrip Master', view: 'm:EQSC_MAST' },
    { label: 'Account', children: [
      { label: 'Balance Sheet Group Master', view: 'm:BSGR_MAST' },
      { label: 'Account Master', view: 'm:ACCT_MAST' },
      { label: 'Account Opening Balance', view: 'm:ACCT_OPBL' },
      { label: 'Client Opening Balance', view: 'm:MEMB_OPBL' },
    ]},
    { label: 'Client Master', view: 'm:MEMB_MAST' },
    { label: 'Parameter and Other Master', children: [
      { label: 'Day Book Master', view: 'm:DYBK_PARM' },
      { label: 'Ledger Parameter Master', view: 'm:LEDR_PARM' },
      { label: 'Settlement Parameter Master', view: 'm:SETL_PARM' },
      { label: 'Tax Master', view: 'm:STAX_MAST' },
      { label: 'Client Type Master', view: 'm:CLTY_MAST' },
      { label: 'Terminal User Master', view: 'm:UTID_MAST' },
      { label: 'Instrument Type', view: 'm:INST_MAST' },
      { label: 'Software SetUp', view: 'm:COMP_REMK' },
      { label: 'Company SetUp', view: 'm:COMP_PARM' },
    ]},
  ]},
  { label: 'TRANSACTION', children: [
    { label: 'Rate Register', view: 'rates' },
    { label: 'Future Transaction', children: [
      { label: 'Client Transaction', view: 'future:1320' },
      { label: 'Exchange Transaction', view: 'future:1330' },
      { label: 'Cut Transaction', view: 'future:1340' },
      { label: 'Delivery Transaction', view: 'future:1380' },
      { label: 'Opening Transaction', view: 'future:1350' },
      { label: 'Limit Transaction', view: 'options:COPT' },
    ]},
    { label: 'Stock Option Transaction', children: [
      { label: 'Stock Option Client Transaction', view: 'options:SOPT' },
      { label: 'Stock Option Exchange Transaction', view: 'options:SOPT' },
    ]},
    { label: 'Commodity Option Entry', view: 'options:COPT' },
    { label: 'Equity Transaction', children: [
      { label: 'Equity Client Transaction', view: 'future:2020' },
      { label: 'Equity Exchange Transaction', view: 'future:2030' },
      { label: 'Equity Demat Transaction', view: 'demat' },
    ]},
    { label: 'Accounts Transaction', children: [
      { label: 'Cash Book', view: 'voucher:0100' },
      { label: 'Bank Book', view: 'voucher:0200' },
      { label: 'Rojmel', view: 'voucher:0325' },
      { label: 'Journal Voucher', view: 'voucher:0300' },
      { label: 'Clearing Entry', view: 'voucher:0350' },
    ]},
    { label: 'Margin and Other Transaction', children: [
      { label: 'Margin Data', view: 'margins' },
      { label: 'Bank Data', view: 'bankdata' },
    ]},
  ]},
  { label: 'REPORTS', children: [
    { label: 'Master Report', children: [
      { label: 'Commodity Master', view: 'm:CMDT_MAST' },
      { label: 'Contract Master', view: 'm:CONT_MAST' },
      { label: 'Client Master', view: 'm:MEMB_MAST' },
      { label: 'Brokerage Master', view: 'rpt:mastbrok' },
      { label: 'Balance Sheet Group Master', view: 'm:BSGR_MAST' },
      { label: 'Account Master', view: 'm:ACCT_MAST' },
    ]},
    { label: 'Rate Report', children: [
      { label: 'Datewise Rate Register', view: 'rates' },
      { label: 'Commoditywise Rate Register', view: 'rates' },
    ]},
    { label: 'Client Reports', children: [
      { label: 'Current Settlement Reports', children: [
        { label: 'Contract Book', view: 'rpt:dtrlst' },
        { label: 'Net Open Position (Oliya)', view: 'rpt:nop' },
        { label: 'Net Clearing Report (Net Valan)', view: 'rpt:netclg' },
        { label: 'Current Position and Margin', view: 'rpt:curpos' },
        { label: 'Contract Note', view: 'rpt:bill' },
        { label: 'Clearing Report (ANKADA)', view: 'rpt:clgrpt' },
        { label: 'Clearing Report Exchange Format', view: 'rpt:clgrpt' },
        { label: 'Bill Exchange Format', view: 'rpt:bill' },
        { label: 'Bill Stock Market Format', view: 'rpt:bill' },
        { label: 'Turn Over Report', view: 'rpt:turnover' },
        { label: 'Bill Summary', view: 'rpt:bill' },
        { label: 'Brokerage Report', view: 'rpt:bkrrpt' },
      ]},
      { label: 'Close Settlement Reports', children: [
        { label: 'Contract Book', view: 'rpt:dtrlst' },
        { label: 'Net Open Position (Oliya)', view: 'rpt:nop' },
        { label: 'Net Clearing Report (Net Valan)', view: 'rpt:netclg' },
        { label: 'Contract Note', view: 'rpt:bill' },
        { label: 'Clearing Report (ANKADA)', view: 'rpt:clgrpt' },
        { label: 'Bill Summary', view: 'rpt:bill' },
        { label: 'Brokerage Report', view: 'rpt:bkrrpt' },
        { label: 'Turn Over Report', view: 'rpt:turnover' },
      ]},
      { label: 'Option Reports', children: [
        { label: 'Option List', view: 'rpt:optlist' },
        { label: 'Option Diary', view: 'rpt:optdiary' },
      ]},
      { label: 'Equity Transaction Reports', children: [
        { label: 'Transaction List', view: 'rpt:eqlist' },
        { label: 'Current Possition', view: 'rpt:eqcur' },
        { label: 'Bill Printing', view: 'rpt:bill' },
        { label: 'Bill Summary', view: 'rpt:bill' },
        { label: 'Stock Summary', view: 'rpt:eqcur' },
      ]},
      { label: 'Demat Holdings', view: 'rpt:demat' },
      { label: 'Client Account Report', children: [
        { label: 'Client Ledger Report', view: 'rpt:ledger' },
        { label: 'Client Balance Report', view: 'rpt:trial' },
        { label: 'Client Margin Balance Report', view: 'rpt:margin' },
      ]},
    ]},
    { label: 'Accounts', children: [
      { label: 'Cash And Bank', children: [
        { label: 'Cash Book', view: 'rptdb:0100' },
        { label: 'Bank Book', view: 'rptdb:0200' },
        { label: 'Receipt Voucher', view: 'voucher:0100' },
        { label: 'Payment Voucher', view: 'voucher:0200' },
        { label: 'Bank Reconciliation Report', view: 'bankdata' },
      ]},
      { label: 'Journal Voucher', children: [
        { label: 'Journal Book', view: 'rptdb:0300' },
        { label: 'Journal Voucher', view: 'voucher:0300' },
        { label: 'Rojmel', view: 'rptdb:0325' },
      ]},
      { label: 'General Ledger Report', view: 'rpt:ledger' },
      { label: 'Final Report', children: [
        { label: 'Trial Balance', view: 'rpt:trial' },
        { label: 'Balance Sheet', view: 'rpt:bs' },
        { label: 'Profit and Loss Account', view: 'rpt:pl' },
        { label: 'Trial Balance Difference', view: 'rpt:trialdiff' },
        { label: 'Trial Zooming', view: 'rpt:trial' },
        { label: 'Balance Zooming', view: 'rpt:bs' },
        { label: 'Ledger Zooming', view: 'rpt:ledger' },
        { label: 'Interest on Margin', view: 'rpt:margint' },
      ]},
    ]},
  ]},
  { label: 'UTILITY', children: [
    { label: 'Future Settlements', children: [
      { label: 'Close Settlement', view: 'settle' },
      { label: 'Roll Back Settlement', view: 'settle' },
      { label: 'Back Dated Settlement', view: 'settle' },
      { label: 'Brokerage Settlement', view: 'settle' },
      { label: 'Bulk Contract No', view: 'settle' },
      { label: 'Contract Note No. Generation', view: 'settle' },
      { label: 'Bill No. Generation', view: 'settle' },
      { label: 'Posting Cut off Transaction', view: 'posaction:C' },
      { label: 'Option (Limit) Posting', view: 'optsettle' },
    ]},
    { label: 'Equity Settlements', children: [
      { label: 'Equity Close Settlement', view: 'settle' },
      { label: 'Equity Roll Back Settlement', view: 'settle' },
      { label: 'Equity Back Dated Settlement', view: 'settle' },
    ]},
    { label: 'Data Maintenance', children: [
      { label: 'Ledger Reposting', view: 'util:reposting' },
      { label: 'Renumbering Voucher No.', view: 'util:renumber' },
      { label: 'B/F Balances', view: 'util:bf' },
      { label: 'Find Master Missing', view: 'rpt:missing' },
      { label: 'Trial Balance Difference', view: 'rpt:trialdiff' },
    ]},
    { label: 'Remove Data', children: [
      { label: 'Transaction (Contract) Data', view: 'util:remove:transaction' },
      { label: 'Account Data', view: 'util:remove:account' },
      { label: 'All', view: 'util:remove:all' },
    ]},
    { label: 'Data Base Management', children: [
      { label: 'Backup Data Base', view: 'backup' },
      { label: 'Restore Data Base', view: 'backup' },
      { label: 'Compress Data Base', view: 'util:compress' },
      { label: 'Recover Data Base', view: 'util:recover' },
    ]},
    { label: 'Security Maintenance', children: [
      { label: 'Users & Devices', view: 'users' },
      { label: 'User Maintenance', view: 'm:USER_MAST' },
      { label: 'Change Password', view: 'changepw' },
      { label: 'User Right Maintenance', view: 'm:USER_MAST' },
    ]},
    { label: 'Calculator', view: 'calc', sc: 'F12' },
    { label: 'Market Watch List', view: 'watch' },
  ]},
  { label: 'IMPORT DATA', children: [
    { label: 'Import Data From MCX Files', view: 'import:MCX' },
    { label: 'Import Data From NCDEX Files', view: 'import:NCDEX' },
    { label: 'Import Data From NMCEX Files', view: 'import:NMCEX' },
    { label: 'Import Data From NSE Derivatives Files', view: 'import:NSEFO' },
    { label: 'Import Data From NSE Equities Files', view: 'import:NSEEQ' },
    { label: 'Import Data From BSE Files', view: 'import:BSEEQ' },
  ]},
];

// FMT Pro's two toolbars (row 1 = data entry, row 2 = report shortcuts).
export interface ToolBtn { label: string; view?: string; items?: MenuNode[]; exit?: boolean }
export const TOOLBAR1: ToolBtn[] = [
  { label: 'ClientMaster', view: 'm:MEMB_MAST' },
  { label: 'FutureTran', items: [
    { label: 'Client Transaction', view: 'future:1320' },
    { label: 'Exchange Transaction', view: 'future:1330' },
    { label: 'Cut Transaction', view: 'future:1340' },
    { label: 'Delivery Transaction', view: 'future:1380' },
    { label: 'Opening Transaction', view: 'future:1350' },
  ]},
  { label: 'OptionTran', items: [
    { label: 'Stock Option Transaction', view: 'options:SOPT' },
    { label: 'Commodity Option Entry', view: 'options:COPT' },
  ]},
  { label: 'EquityTran', items: [
    { label: 'Equity Client Transaction', view: 'future:2020' },
    { label: 'Equity Demat Transaction', view: 'demat' },
  ]},
  { label: 'Account', view: 'voucher:0325' },
  { label: 'Settlement', items: [
    { label: 'Close Settlement', view: 'settle' },
    { label: 'Roll Back Settlement', view: 'settle' },
    { label: 'Option (Limit) Posting', view: 'optsettle' },
  ]},
  { label: 'Backup', view: 'backup' },
  { label: 'Exit', exit: true },
];
export const TOOLBAR2: ToolBtn[] = [
  { label: 'WatchList', view: 'watch' },
  { label: 'SodaBook', view: 'rpt:dtrlst' },
  { label: 'NOP', view: 'rpt:nop' },
  { label: 'ClgSum', view: 'rpt:clgrpt' },
  { label: 'CurPos', view: 'rpt:curpos' },
  { label: 'Bill', view: 'rpt:bill' },
  { label: 'BillSum', view: 'rpt:bill' },
  { label: 'RojMel', view: 'rptdb:0325' },
  { label: 'Tr.Bal', view: 'rpt:trial' },
  { label: 'Ledger', view: 'rpt:ledger' },
  { label: 'EqtReport', items: [
    { label: 'Transaction List', view: 'rpt:eqlist' },
    { label: 'Current Position', view: 'rpt:eqcur' },
    { label: 'Demat Holdings', view: 'rpt:demat' },
  ]},
];