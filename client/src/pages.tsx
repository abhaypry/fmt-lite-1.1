import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, Ctx } from './api';
import { Icon } from './components/Icons';
import { money, cls, fyDate, Win, Panel, BtnBar, CmdBar, Lookup, HelpList, Dialog, MsgBox, MsgBoxBtn, HelpCol, focusNext, ReportScreen, OptGroup, CheckGroup, Viewer, DataGrid, Cell, useWin } from './components/fmt';

function useExcn() {
  const [ex, setEx] = useState<any[]>([]);
  useEffect(() => { api.master('EXCN_MAST').then(setEx).catch(() => {}); }, []);
  return ex;
}
const excnCols = [{ k: 'EXCN_CODE', t: 'Code', w: 100 }, { k: 'EXCN_NAME', t: 'Exchange Name' }];
const ddmmyyyy = (d: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : d || '');
const dayName = (d: string) => { const t = new Date(d); return isNaN(+t) ? '' : t.toLocaleDateString('en-IN', { weekday: 'long' }); };

/* ---------------- Home (FMT main window background) ---------------- */
// Home is an empty workspace (FMT's plain MDI background): everything is in the ribbon.
export function Dashboard(_: { ctx: Ctx; company: any; onOpen?: (v: string, l: string) => void }) {
  return <div className="home" />;
}

/* ---------------- Rate Register (FMT "1002 : MCX RATE REGISTER") ---------------- */
const RATE_COLS: [string, string][] = [['OP_RATE', 'Open'], ['HG_RATE', 'High'], ['LW_RATE', 'Low'], ['CL_RATE', 'Close'], ['CG_RATE', 'Clearing'], ['CUT_RATE', 'CutRate'], ['DEL_RATE', 'DelRate']];
export function RateRegister({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(fyDate(ctx));
  const [all, setAll] = useState<any[]>([]);
  const [conts, setConts] = useState<any[]>([]);
  const [line, setLine] = useState<any>({});
  const [sel, setSel] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (!ex) return; setAll(await api.rates({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); if (ex) api.master('CONT_MAST', { co_code: ctx.co, excn_code: ex }).then(setConts); }, [ex, ctx.co, ctx.yr]);
  const rows = all.filter(r => String(r.RATE_DATE).slice(0, 10) === date);
  // contracts still running on the date (FMT Pro lists only unexpired ones)
  const live = conts.filter(c => !c.Expiry_Date || String(c.Expiry_Date).slice(0, 10) >= date);
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME || ex;

  async function save() {
    setMsg(null);
    if (!line.CONT_NO) { setMsg({ t: 'Enter a contract (F2 for list)', bad: true }); return; }
    const cont = conts.find(c => c.CONT_NO === line.CONT_NO && (!line.CMD_CODE || c.CMD_CODE === line.CMD_CODE));
    try {
      const body: any = { CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, RATE_DATE: date, CMD_CODE: line.CMD_CODE || cont?.CMD_CODE, CONT_NO: line.CONT_NO };
      RATE_COLS.forEach(([k]) => { body[k] = +line[k] || 0; });
      await api.saveRate(body); setLine({}); await load(); setMsg({ t: 'Rate saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function delItem() {
    if (sel == null) return;
    try { await api.delRate(rows[sel].ID); setSel(null); load(); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  return (
    <Win title={`Rate Register : ${exName}`} db size="wide">
      <Panel>
        <div className="fr" style={{ ['--lw' as any]: '110px' }}>
          <label>Exchange Code</label><Lookup value={ex} rows={excn} codeKey="EXCN_CODE" nameKey="EXCN_NAME" cols={excnCols} title="Exchange" onChange={v => setEx(v)} />
          <label>Date</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly tabIndex={-1} value={dayName(date)} style={{ maxWidth: 160 }} /></div>
        </div>
      </Panel>
      <div className="gwrap" style={{ maxHeight: '55vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Symbol</th><th>Contract</th>{RATE_COLS.map(([, t]) => <th key={t} className="num">{t}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.ID} className={sel === i ? 'sel' : ''} onClick={() => { setSel(i); setLine({ ...r }); }}>
              <td className="sr">{i + 1}</td><td>{r.CMD_CODE}</td><td>{r.CONT_NO}</td>
              {RATE_COLS.map(([k]) => <td key={k} className="num">{money(r[k])}</td>)}
            </tr>)}
            <tr className="newrow">
              <td className="sr">{rows.length + 1}</td>
              <td>{line.CMD_CODE || ''}</td>
              <td className="inp" style={{ minWidth: 220 }}><Lookup value={line.CONT_NO || ''} rows={live} codeKey="CONT_NO" nameKey={undefined} width={150} title="Contract"
                cols={[{ k: 'CMD_CODE', t: 'Symbol', w: 120 }, { k: 'CONT_NO', t: 'Contract', w: 120 }, { k: 'CONT_NAME', t: 'Name' }, { k: 'CMD_TYPE', t: 'Type', w: 80 }]}
                onChange={(v, r) => setLine({ ...line, CONT_NO: v, CMD_CODE: r ? r.CMD_CODE : line.CMD_CODE })} /></td>
              {RATE_COLS.map(([k]) => <td key={k} className="inp"><input className="num" inputMode="decimal" value={line[k] ?? ''} onChange={e => setLine({ ...line, [k]: e.target.value })} /></td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length ? `${(sel ?? 0) + 1}/${rows.length}` : '0/0'}</span><span className="sp" />
        <button className="sm" disabled={sel == null} onClick={delItem}>Del. Item</button></div>
      <CmdBar note={msg && <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span>} onSave={save} onCancel={() => { setLine({}); setSel(null); setMsg(null); }} />
    </Win>
  );
}

/* ---------------- Daily Transaction (FMT Pro) ----------------
   Works as FMT Pro's Daily Transaction screen (seen by entering trades in FMT Pro itself):
   * opens with the Help List of day books of this kind — one per exchange (1321 NCDEX CLIENT
     TRANSACTION, 1322 MCX ...); the cursor starts on the Transaction Date;
   * Enter on the date loads that day of the day book into the grid; a day with nothing
     saved asks "Add New Record ?";
   * Symbol, Cont.No and client cells: Enter on a code not in the list opens its Help List
     (Cont.No lists only unexpired contracts of the symbol); a client with no brokerage
     detail gets FMT Pro's "Brokerage and Margine not define for this Client";
   * after the last cell a new line starts with Symbol and Cont.No copied from the line above;
   * Save saves the whole day's grid; Del. Item marks one line (ZZZZZZZZ) and it goes on Save;
     Delete deletes the whole day of the day book; Cancel drops the changes.
   Kept in SLIP_DATA as FMT Pro does: a Seller / Buyer line is two slips (SR_NO n and 5000 + n).
   Client / Exchange (1320/1330): Symbol · Cont.No · Qty · Rate · Seller · Buyer (+ TradeNo · Time · OrderNo)
   Cut / Opening / Delivery (1340/1350/1380): Symbol · Cont.No · Sel/Buy · Qty · Rate · ClientCode · T (C/K/D)
   Equity Client / Exchange (2020/2030): Script · Type (T/D) · Qty · Rate · Seller · Buyer (+ TradeNo ...)  */
export type TrnBase = '1320' | '1330' | '1340' | '1350' | '1380' | '2020' | '2030';
const SINGLE: Record<string, string> = { 1340: 'C', 1350: 'K', 1380: 'D' };
type GLine = { key: number; sr?: number; CMD_CODE?: string; CONT_NO?: string; QTY?: any; RATE?: any; SELLER?: string; BUYER?: string;
  SIGN?: string; PT?: string; TYPE?: string; TRADE_NO?: string; TRADE_TIME?: string; ODR_NO?: string; del?: boolean; moved?: boolean };
let lineKey = 0;
const ZZ = 'ZZZZZZZZ';
// a line counts once something past Symbol / Cont.No is entered (the copied-down line alone is blank)
const filled = (l?: GLine) => !!l && !!(l.QTY || l.RATE || l.SELLER || l.BUYER || l.PT);
type Ask = { title: string; text: string; icon?: 'q' | 'i' | '!'; btns: MsgBoxBtn[] } | null;
const hMemCols = [{ k: 'MEM_NAME', t: 'MEM_NAME' }, { k: 'MEM_CODE', t: 'MEM_CODE', w: 110 }];
const symCols = [{ k: 'CMD_CODE', t: 'CMD_CODE', w: 130 }, { k: 'CMD_NAME', t: 'CMD_NAME' }, { k: 'CMD_TYPE', t: 'CMD_TYPE', w: 90 }];
const contHelpCols = [{ k: 'CONT_NO', t: 'CONT_NO', w: 130 }, { k: 'CONT_NAME', t: 'CONT_NAME' }, { k: 'CMD_CODE', t: 'CMD_CODE', w: 110 }];
const scrCols = [{ k: 'SC_CODE', t: 'Script', w: 120 }, { k: 'SC_NAME', t: 'Script Name' }];
const fields = (el: Element | null | undefined) => Array.from(el?.querySelectorAll<HTMLElement>('input:not([readonly]), select') || []);

/* A code cell of the grid, as in FMT Pro: what is typed goes into the cell; Enter on a
   blank code, or one not in the list, opens the Help List seeking what was typed; Enter
   on a known code moves on. After a pick the cursor stays on the cell (Enter again moves
   on). F2 and double-click open the list too (tap on a phone). */
function CodeCell({ value, rows, codeKey, cols, title, onChange, width = 100, onDone, readOnly, empty, addNew }:
  { value?: string; rows: any[]; codeKey: string; cols: HelpCol[]; title: string; onChange: (v: string, row?: any) => void; width?: number;
    onDone?: (el: HTMLInputElement, row: any) => boolean | void; readOnly?: boolean; empty?: string;
    /** FMT Pro's "Press F3 To Add New": the add form; done(row) picks the new row, done() cancels */
    addNew?: (done: (row?: any) => void) => React.ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [help, setHelp] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const find = (v: string) => rows.find(r => String(r[codeKey]).toUpperCase() === v.toUpperCase());
  const done = (row: any) => { const el = ref.current; if (!el) return; if (!(onDone && onDone(el, row))) focusNext(el); };
  const refocus = () => { const go = () => { ref.current?.focus(); ref.current?.select(); }; go(); setTimeout(go, 0); };
  return <span className="codecell">
    <input ref={ref} className="code" style={{ width }} value={value ?? ''} readOnly={readOnly}
      onChange={e => { const v = e.target.value.toUpperCase(); onChange(v, find(v)); }}
      onDoubleClick={() => { if (!readOnly) setHelp(''); }}
      // phone layout: a tap on the cell opens its help list (no F2 / Enter key there)
      onClick={() => { if (!readOnly && document.documentElement.classList.contains('m')) setHelp(''); }}
      onKeyDown={e => {
        if (readOnly) return;
        if (e.key === 'F2') { e.preventDefault(); setHelp(value || ''); return; }
        if (e.key !== 'Enter' || e.shiftKey) return;
        e.preventDefault();
        const v = (value || '').trim();
        const row = v ? find(v) : null;
        if (!row) { setHelp(v); return; }
        done(row);
      }} />
    {help != null && <HelpList title={title} cols={cols} rows={rows} initial={help} empty={empty}
      onAdd={addNew && (() => { setHelp(null); setAdding(true); })}
      onClose={() => { setHelp(null); refocus(); }}
      onPick={r => { setHelp(null); onChange(String(r[codeKey]), r); refocus(); }} />}
    {adding && addNew && createPortal(addNew(row => { setAdding(false); if (row) onChange(String(row[codeKey]), row); refocus(); }), document.body)}
  </span>;
}

/* FMT Pro's F3 in the Cont.No Help List: a new contract of the symbol. The contract number
   is the expiry date (YYYY-MM-DD) and its name DDMMMYYYY (20JAN2027), as in Contract Master. */
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const contName = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8, 10) + MON[+d.slice(5, 7) - 1] + d.slice(0, 4) : '');
function NewContract({ ctx, ex, syms, sym, minDate, conts, onDone }:
  { ctx: Ctx; ex: string; syms: any[]; sym?: string; minDate: string; conts: any[]; onDone: (row?: any) => void }) {
  const [cmd, setCmd] = useState(sym || '');
  const [exp, setExp] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const s = syms.find(x => x.CMD_CODE === cmd);
  const [lot, setLot] = useState<string>(() => String(syms.find(x => x.CMD_CODE === sym)?.LOT_UNIT || ''));
  async function save(e?: any) {
    e?.preventDefault(); setErr('');
    if (!s) { setErr('Pick a symbol'); return; }
    if (!exp) { setErr('Pick the expiry date'); return; }
    if (exp < minDate) { setErr('Expiry date is before the transaction date'); return; }
    const old = conts.find(c => c.CMD_CODE === cmd && c.CONT_NO === exp);
    if (old) { onDone(old); return; }
    const row: any = { CO_CODE: ctx.co, EXCN_CODE: ex, CMD_TYPE: s.CMD_TYPE || '', CMD_CODE: cmd, CONT_NO: exp, CONT_NAME: contName(exp),
      Expiry_Date: exp, Contract_End_Date: exp, Base_Price: +price || 0, Tradable_Lot: +lot || 0 };
    setBusy(true);
    try { await api.saveMaster('CONT_MAST', row); onDone(row); }
    catch (ex: any) { setErr(ex.message); setBusy(false); }
  }
  return (
    <div className="overlay" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onDone(); } }}>
      <form className="dialog" style={{ width: 440 }} onSubmit={save} onMouseDown={e => e.stopPropagation()}>
        <div className="dialog-head">Contract Master — New Contract<button type="button" className="x" onClick={() => onDone()}>×</button></div>
        <div className="dialog-body">
          <div className="kv nc-kv">
            <label>Exchange Code</label><input className="ro" readOnly tabIndex={-1} value={ex} />
            <label>Symbol (Script) Code</label>
            {sym ? <input className="ro" readOnly tabIndex={-1} value={`${cmd}${s?.CMD_TYPE ? '  ·  ' + s.CMD_TYPE : ''}`} />
              : <select value={cmd} onChange={e => { setCmd(e.target.value); setLot(String(syms.find(x => x.CMD_CODE === e.target.value)?.LOT_UNIT || '')); }}>
                  <option value="" />{syms.map(x => <option key={x.CMD_CODE} value={x.CMD_CODE}>{x.CMD_CODE} — {x.CMD_TYPE}</option>)}</select>}
            <label>Expiry Date</label><input type="date" autoFocus={!!sym} min={minDate} value={exp} onChange={e => setExp(e.target.value)} />
            <label>Contract No</label><input className="ro" readOnly tabIndex={-1} value={exp} placeholder="YYYY-MM-DD (the expiry date)" />
            <label>Contract Name</label><input className="ro" readOnly tabIndex={-1} value={contName(exp)} placeholder="DDMMMYYYY" />
            <label>Base Price</label><input className="num" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} />
            <label>Tradable Lot</label><input className="num" inputMode="numeric" value={lot} onChange={e => setLot(e.target.value)} />
          </div>
          {err && <div className="err">{err}</div>}
        </div>
        <div className="dialog-foot">
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => onDone()}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

export function FutureTrans({ ctx, base }: { ctx: Ctx; base: TrnBase }) {
  const { close } = useWin();
  const slip = SINGLE[base];                         // one-sided day book: C cut / K opening / D delivery
  const single = !!slip;
  const equity = base >= '2000', exchange = base === '1330' || base === '2030';
  const opening = base === '1350';
  const warnBrok = !single;                          // FMT Pro warns on client and exchange day books
  const excn = useExcn();
  const [books, setBooks] = useState<any[] | null>(null);
  const [book, setBook] = useState<any>(null);
  const [date, setDate] = useState(fyDate(ctx));
  const [mode, setMode] = useState<'date' | 'grid'>('date');
  const [lines, setLines] = useState<GLine[]>([]);
  const [had, setHad] = useState(false);             // the day has saved slips → Delete
  const [settled, setSettled] = useState(false);
  const [cur, setCur] = useState(0);
  const [side, setSide] = useState<'S' | 'B' | ''>('');   // client cell with the cursor (Own Total)
  const [ask, setAsk] = useState<Ask>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [syms, setSyms] = useState<any[]>([]);
  const [conts, setConts] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [brok, setBrok] = useState<Set<string> | null>(null);
  const [prior, setPrior] = useState<any[]>([]);     // unsettled trades before this day's grid (Own Total)
  const dateRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const ex = book?.EXCN_CODE || '';
  const db = book?.DB_CODE || '';

  useEffect(() => {
    api.daybooks(ctx.co, ctx.yr, base).then((b: any[]) => { setBooks(b); if (b.length === 1) setBook(b[0]); })
      .catch((e: any) => { setBooks([]); setMsg({ t: e.message, bad: true }); });
    api.master('MEMB_MAST', { co_code: ctx.co }).then(setMems);
  }, [ctx.co, ctx.yr, base]);
  useEffect(() => {
    if (!db) return;
    setTimeout(() => dateRef.current?.focus(), 0);    // FMT Pro: the cursor starts at the date
    if (equity) api.master('EQSC_MAST', { co_code: ctx.co }).then((r: any[]) =>
      setConts(r.filter(s => !s.EXCN_CODE || s.EXCN_CODE === ex).map(s => ({ ...s, CONT_NO: s.SC_CODE, CMD_CODE: s.SC_CODE, CONT_NAME: s.SC_NAME }))));
    else {
      // futures day books list futures symbols and contracts (FUTCOM, FUTIDX, FUTSTK ...), not the option ones
      const fut = (r: any) => !/^OPT/i.test(r.CMD_TYPE || '');
      api.master('CONT_MAST', { co_code: ctx.co, excn_code: ex }).then((r: any[]) => setConts(r.filter(fut)));
      api.master('CMDT_MAST', { co_code: ctx.co, excn_code: ex }).then((r: any[]) => setSyms(r.filter(fut)));
    }
    if (warnBrok) api.brokClients(ctx.co, ex).then((r: string[]) => setBrok(new Set(r))).catch(() => setBrok(null));
  }, [db]);

  // FMT Pro's contract number is the expiry date, shared by many symbols: a contract is symbol + number
  const contOf = (no?: string, cmd?: string) => conts.find(c => c.CONT_NO === no && (equity || !cmd || c.CMD_CODE === cmd));
  const nameOf = (c?: string) => mems.find(m => m.MEM_CODE === c)?.MEM_NAME || '';
  const contsFor = (l: GLine) => conts.filter(c => (equity || !l.CMD_CODE || c.CMD_CODE === l.CMD_CODE)
    && (equity || !c.Expiry_Date || String(c.Expiry_Date).slice(0, 10) >= date));
  const newLine = (from?: GLine): GLine => ({ key: ++lineKey, CMD_CODE: from?.CMD_CODE, CONT_NO: from?.CONT_NO,
    SIGN: single ? from?.SIGN || 'S' : undefined, TYPE: from?.TYPE || 'T' });
  const setL = (i: number, p: Partial<GLine>) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const focusRow = (i: number, col = 0) => setTimeout(() => {
    const f = fields(bodyRef.current?.rows[i]); (f[col] || f[0])?.focus(); (f[col] as HTMLInputElement)?.select?.();
  }, 0);
  const saveBtn = () => setTimeout(() => (document.activeElement?.closest('.mdi-window')?.querySelector('.btnbar button.primary') as HTMLElement)?.focus(), 0);
  const focusDate = (delay = 0) => setTimeout(() => { dateRef.current?.focus(); }, delay);

  function pickBook(b: any) { setBook(b); setMode('date'); setLines([]); setMsg(null); }
  function changeEx(v: string) {
    const b = (books || []).find(x => x.EXCN_CODE === v);
    if (b) pickBook(b);
    else if (v && excn.some(x => x.EXCN_CODE === v)) setMsg({ t: `No ${v} day book of this kind`, bad: true });
  }
  function toDate(delay = 0) { setMode('date'); setLines([]); setHad(false); setSettled(false); setCur(0); setSide(''); focusDate(delay); }

  // Enter on the Transaction Date: load the day, or ask to add a new one
  async function openDay() {
    if (!db || !date) return;
    setMsg(null);
    try {
      const [d, tr] = await Promise.all([
        api.slipDay({ co: ctx.co, yr: ctx.yr, db, excn: ex, date }),
        api.trades({ co: ctx.co, yr: ctx.yr, excn: ex }),
      ]);
      const baseCode = String(Math.floor(+db / 10) * 10);
      setPrior(tr.filter((t: any) => t.MOVED !== 'Y' && String(t.TRN_DATE).slice(0, 10) <= date
        && !(String(t.TRN_DATE).slice(0, 10) === date && (t.DB_CODE === db || t.DB_CODE === baseCode))));
      const ls: GLine[] = d.lines.map((l: any) => ({ ...l, key: ++lineKey }));
      if (ls.length) start(ls, true, d.settled);
      else setAsk({ title: 'New Transaction', text: 'Add New Record ?', btns: [
        { t: '&Yes', def: true, on: () => { setAsk(null); start([], false, false); } },
        { t: '&No', on: () => { setAsk(null); focusDate(); } }] });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  function start(ls: GLine[], saved: boolean, isSettled: boolean) {
    setLines(isSettled ? ls : [...ls, newLine(ls[ls.length - 1])]);
    setHad(saved); setSettled(isSettled); setMode('grid'); setCur(0);
    if (isSettled) {
      setMsg({ t: 'This day is settled — roll back the settlement to change it', bad: true });
      setTimeout(() => (dateRef.current?.closest('.mdi-window')?.querySelectorAll('.btnbar button')[1] as HTMLElement)?.focus(), 0);   // Cancel
    }
    else focusRow(0);
  }
  // after the last cell of a line: next line (a new one, Symbol + Cont.No copied, after the last)
  function nextLine(i: number) {
    if (i < lines.length - 1) { focusRow(i + 1); return; }
    if (!filled(lines[i])) { saveBtn(); return; }
    setLines(ls => [...ls, newLine(ls[i])]);
    focusRow(i + 1);
  }
  // a client code was entered: FMT Pro's brokerage alert, then go on
  function clientDone(el: HTMLInputElement, code: string, then: () => void) {
    if (warnBrok && brok && !brok.has(code)) {
      setAsk({ title: 'Brokerage Alert', icon: '!', text: 'Brokerage and Margine not define for this Client',
        btns: [{ t: '&OK', def: true, on: () => { setAsk(null); setTimeout(then, 0); } }] });
      return true;
    }
    then(); void el; return true;
  }

  async function save() {
    setMsg(null);
    if (mode !== 'grid' || settled) return;
    const payload = lines.filter(l => !l.del && filled(l)).map(({ key, del, moved, sr, ...l }) => l);
    try {
      const r = await api.saveSlipDay({ co: ctx.co, yr: ctx.yr, db, excn: ex, date, lines: payload });
      setMsg({ t: `Saved ${r.lines} line${r.lines === 1 ? '' : 's'}.` });
      toDate(30);                                   // FMT Pro: the grid clears, the cursor goes back to the date
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  function cancel() { setMsg(null); toDate(); }
  function delDay() {
    setAsk({ title: 'Delete Record', text: 'Are you Sure to Delete Record ?', btns: [
      { t: '&Yes', on: async () => {
        setAsk(null);
        try { const r = await api.delSlipDay({ co: ctx.co, yr: ctx.yr, db, excn: ex, date }); setMsg({ t: `Deleted ${r.deleted} slip${r.deleted === 1 ? '' : 's'}.` }); toDate(); }
        catch (e: any) { setMsg({ t: e.message, bad: true }); }
      } },
      { t: '&No', def: true, on: () => { setAsk(null); focusRow(cur); } }] });
  }
  function delItem() {
    const l = lines[cur];
    if (!l || settled) return;
    if (l.del) { setL(cur, { del: false }); focusRow(cur); return; }
    if (!filled(l)) { if (!l.sr && lines.length > 1 && cur < lines.length - 1) setLines(ls => ls.filter((_, j) => j !== cur)); return; }
    setAsk({ title: 'Delete Record', text: 'Are you Sure to Delete ?', btns: [
      { t: '&Yes', on: () => { setAsk(null); setL(cur, { del: true }); focusRow(Math.min(cur + 1, lines.length - 1)); } },
      { t: '&No', def: true, on: () => { setAsk(null); focusRow(cur); } }] });
  }

  // Own Total: the client of the cell with the cursor, in this line's contract
  const cl = lines[cur];
  const ownPt = cl ? (single ? cl.PT : side === 'B' ? cl.BUYER : cl.SELLER || cl.BUYER) || '' : '';
  const own = (() => {
    const o = { open: 0, openV: 0, sq: 0, sv: 0, bq: 0, bv: 0 };
    if (!ownPt || !cl?.CONT_NO) return o;
    for (const t of prior) if (t.PT_CODE === ownPt && t.CONT_NO === cl.CONT_NO && (equity || t.CMD_CODE === cl.CMD_CODE)) {
      const q = (t.TRN_SIGN === 'B' ? 1 : -1) * (+t.TRN_QTY || 0); o.open += q; o.openV += q * (+t.TRN_RATE || 0);
    }
    for (const l of lines) if (!l.del && l.CONT_NO === cl.CONT_NO && l.CMD_CODE === cl.CMD_CODE) {
      const q = +l.QTY || 0, v = q * (+l.RATE || 0);
      const sells = single ? l.PT === ownPt && l.SIGN === 'S' : l.SELLER === ownPt;
      const buys = single ? l.PT === ownPt && l.SIGN === 'B' : l.BUYER === ownPt;
      if (sells) { o.sq += q; o.sv += v; }
      if (buys) { o.bq += q; o.bv += v; }
    }
    return o;
  })();
  const ownNet = own.open + own.bq - own.sq;
  const avg = (v: number, q: number) => (q ? v / q : 0);
  // Totals of the day's grid: Sell / Buy / Net (a Seller / Buyer line counts on both sides)
  const tot = (f: (l: GLine) => boolean) => {
    const ls = lines.filter(l => !l.del && f(l)); const q = ls.reduce((a, l) => a + (+l.QTY || 0), 0);
    return { q, v: ls.reduce((a, l) => a + (+l.QTY || 0) * (+l.RATE || 0), 0) };
  };
  const sell = tot(l => (single ? l.SIGN === 'S' && !!l.CONT_NO : !!l.SELLER)), buy = tot(l => (single ? l.SIGN === 'B' && !!l.CONT_NO : !!l.BUYER));
  const netQ = buy.q - sell.q;

  if (!book) return (
    <Win title={books && !books.length ? 'No day book' : 'Help List'} db size="wide">
      {books && !books.length && <Panel><div className="muted">No {equity ? 'equity' : 'futures'} exchange in the Exchange Master.</div></Panel>}
      {books && books.length > 1 && <HelpList cols={[{ k: 'DB_CODE', t: 'DB CODE', w: 110 }, { k: 'DB_NAME', t: 'DB NAME' }]} rows={books}
        onPick={pickBook} onClose={close} />}
      <MsgNote m={msg} />
    </Win>
  );

  const grid = mode === 'grid';
  const ro = !grid || settled;
  const nCols = 2 + (single ? 1 : 0) + 2 + 2 + (exchange ? 3 : 0) + 1;
  const memRows = mems;
  return (
    <Win title={`${db} : ${book.DB_NAME}`} db size="wide">
      <Panel>
        <div className="fr cols2" style={{ ['--lw' as any]: '120px' }}>
          <label>Exchange Code</label><Lookup value={ex} readOnly={grid} rows={excn.filter(x => (books || []).some(b => b.EXCN_CODE === x.EXCN_CODE))}
            codeKey="EXCN_CODE" nameKey="EXCN_NAME" cols={excnCols} title="Exchange" onChange={changeEx} />
          <label>Transaction Date</label><div className="fx">
            <input ref={dateRef} type="date" style={{ width: 160 }} value={date} readOnly={grid}
              onChange={e => setDate(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !grid) { e.preventDefault(); openDay(); } }} />
            <input className="name ro" readOnly tabIndex={-1} value={dayName(date)} /></div>
        </div>
      </Panel>
      <div className="gwrap" style={{ maxHeight: '46vh', marginBottom: 0 }}>
        <table className="grid ft-grid">
          <thead><tr><th className="sr">Sr</th>
            {equity ? <><th>Script</th><th>Type</th></> : <><th>Symbol</th><th>Cont.No</th></>}
            {single && <th>Sel/Buy</th>}<th className="num">Qty</th><th className="num">Rate</th>
            {single ? <><th>ClientCode</th><th>T</th></> : <><th>Seller</th><th>Buyer</th></>}
            {exchange && <><th>TradeNo</th><th>Time</th><th>OrderNo</th></>}</tr></thead>
          <tbody ref={bodyRef}>
            {!grid && <tr className="idle"><td className="sr">1</td><td colSpan={nCols - 1} className="muted"><span className="d-only">Press Enter on the Transaction Date</span>
              <button type="button" className="primary m-only" onClick={openDay}>Open entries of this date</button></td></tr>}
            {grid && lines.map((l, i) => {
              const last = i === lines.length - 1;
              const rowFocus = (s: 'S' | 'B' | '') => () => setSide(s);
              if (l.del) return <tr key={l.key} className={'del' + (cur === i ? ' sel' : '')} tabIndex={-1} onFocus={() => setCur(i)} onClick={() => setCur(i)}>
                <td className="sr">{i + 1}</td><td>{ZZ}</td><td />{single && <td />}<td className="num">0</td><td className="num">0.00</td>
                {single ? <><td>{ZZ}</td><td>{slip}</td></> : <><td>{ZZ}</td><td>{ZZ}</td></>}{exchange && <><td /><td /><td /></>}</tr>;
              const contRows = contsFor(l);
              // FMT Pro: Enter on a zero Qty says so; Enter on a zero Rate stays on it
              const qtyKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key !== 'Enter' || e.shiftKey || +(l.QTY || 0)) return;
                e.preventDefault(); const el = e.currentTarget;
                setAsk({ title: 'Quantity Validation', text: 'Quantity Should not be Zero',
                  btns: [{ t: '&OK', def: true, on: () => { setAsk(null); setTimeout(() => { el.focus(); el.select(); }, 0); } }] });
              };
              const rateKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter' && !e.shiftKey && !+(l.RATE || 0)) { e.preventDefault(); e.currentTarget.select(); }
              };
              const lastKey = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); nextLine(i); } };
              return <tr key={l.key} className={(cur === i ? 'sel' : '') + (l.moved ? ' moved' : '')} onFocus={() => setCur(i)}>
                <td className="sr">{i + 1}</td>
                {equity ? <>
                  <td className="inp" onFocus={rowFocus('')}><CodeCell value={l.CONT_NO} rows={contRows} codeKey="CONT_NO" cols={scrCols} title="Script" width={130} readOnly={ro}
                    onChange={v => setL(i, { CONT_NO: v, CMD_CODE: v })} /></td>
                  <td className="inp"><select value={l.TYPE === 'D' ? 'D' : 'T'} disabled={ro} onChange={e => setL(i, { TYPE: e.target.value })}>
                    <option value="T">T</option><option value="D">D</option></select></td>
                </> : <>
                  <td className="inp" onFocus={rowFocus('')}><CodeCell value={l.CMD_CODE} rows={syms} codeKey="CMD_CODE" cols={symCols} title="Help..." width={110} readOnly={ro}
                    empty={`No ${ex} symbols yet. Add them in Master › Symbol Master (exchange ${ex}).`}
                    onChange={(v, r) => setL(i, { CMD_CODE: v, ...(r && !contOf(l.CONT_NO, v) ? { CONT_NO: '' } : {}) })} /></td>
                  <td className="inp"><CodeCell value={l.CONT_NO} rows={contRows} codeKey="CONT_NO" cols={contHelpCols} title="Help..." width={120} readOnly={ro}
                    empty={`No ${ex} contracts${l.CMD_CODE ? ' for ' + l.CMD_CODE : ''} open on this date. Add one with “Add New” below.`}
                    addNew={done => <NewContract ctx={ctx} ex={ex} syms={syms} sym={l.CMD_CODE} minDate={date} conts={conts}
                      onDone={r => { if (r && !contOf(r.CONT_NO, r.CMD_CODE)) setConts(cs => [...cs, r]); done(r); }} />}
                    onChange={(v, r) => setL(i, { CONT_NO: v, ...(r ? { CMD_CODE: r.CMD_CODE } : {}), ...(opening && r && !l.RATE ? { RATE: r.Base_Price } : {}) })} /></td>
                </>}
                {single && <td className="inp"><select value={l.SIGN || 'S'} disabled={ro} onChange={e => setL(i, { SIGN: e.target.value })}>
                  <option value="S">S</option><option value="B">B</option></select></td>}
                <td className="inp"><input className="num" inputMode="numeric" readOnly={ro} value={l.QTY ?? ''} onKeyDown={qtyKey} onChange={e => setL(i, { QTY: e.target.value })} /></td>
                <td className="inp"><input className="num" inputMode="decimal" readOnly={ro} value={l.RATE ?? ''} onKeyDown={rateKey} onChange={e => setL(i, { RATE: e.target.value })} /></td>
                {single ? <>
                  <td className="inp" onFocus={rowFocus('S')}><CodeCell value={l.PT} rows={memRows} codeKey="MEM_CODE" cols={hMemCols} title="Help..." width={90} readOnly={ro}
                    onChange={v => setL(i, { PT: v })} onDone={el => clientDone(el, l.PT || '', () => nextLine(i))} /></td>
                  <td className="tcol">{slip}</td>
                </> : <>
                  <td className="inp" onFocus={rowFocus('S')}><CodeCell value={l.SELLER} rows={memRows} codeKey="MEM_CODE" cols={hMemCols} title="Help..." width={90} readOnly={ro}
                    onChange={v => setL(i, { SELLER: v })} onDone={el => clientDone(el, l.SELLER || '', () => focusNext(el))} /></td>
                  <td className="inp" onFocus={rowFocus('B')}><CodeCell value={l.BUYER} rows={memRows} codeKey="MEM_CODE" cols={hMemCols} title="Help..." width={90} readOnly={ro}
                    onChange={v => setL(i, { BUYER: v })} onDone={el => clientDone(el, l.BUYER || '', () => (exchange ? focusNext(el) : nextLine(i)))} /></td>
                </>}
                {exchange && <>
                  <td className="inp"><input readOnly={ro} value={l.TRADE_NO ?? ''} onChange={e => setL(i, { TRADE_NO: e.target.value })} /></td>
                  <td className="inp"><input readOnly={ro} value={l.TRADE_TIME ?? ''} placeholder="hh:mm:ss" onChange={e => setL(i, { TRADE_TIME: e.target.value })} /></td>
                  <td className="inp"><input readOnly={ro} value={l.ODR_NO ?? ''} onKeyDown={lastKey} onChange={e => setL(i, { ODR_NO: e.target.value })} /></td>
                </>}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="ft-names">
        <span className="pos">{grid && lines.length ? `${cur + 1}/${lines.length}` : ''}</span>
        <span>{cl && !cl.del ? nameOf(single ? cl.PT : cl.SELLER) : ''}</span>
        <span>{cl && !cl.del && !single ? nameOf(cl.BUYER) : ''}</span>
        <span>{cl && !cl.del ? contOf(cl.CONT_NO, cl.CMD_CODE)?.CONT_NAME || '' : ''}</span>
        <button type="button" className="sm" disabled={ro} onClick={() => nextLine(cur)}><span>Sa<u className="ak">v</u>e Item</span></button>
        <button type="button" className="sm" disabled={ro || !cl} onClick={delItem}><span>Del. <u className="ak">I</u>tem</span></button>
      </div>
      <div className="ft-foot">
        <table className="grid ft-tot ft-own">
          <thead><tr><th>{ownPt ? `${ownPt}-` : 'Own Total'}</th><th className="num">Qty</th><th className="num">Avg. Rate</th></tr></thead>
          <tbody>
            <tr><td>Open</td><td className={'num ' + cls(own.open)}>{own.open}</td><td className="num">{money(avg(own.openV, own.open))}</td></tr>
            <tr><td>Sell</td><td className="num">{own.sq}</td><td className="num">{money(avg(own.sv, own.sq))}</td></tr>
            <tr><td>Buy</td><td className="num">{own.bq}</td><td className="num">{money(avg(own.bv, own.bq))}</td></tr>
            <tr className="net"><td>Net {ownNet > 0 ? 'B' : ownNet < 0 ? 'S' : ''}</td><td className={'num ' + cls(ownNet)}>{ownNet}</td>
              <td className="num">{money(avg(own.openV + own.bv - own.sv, ownNet))}</td></tr>
          </tbody>
        </table>
        <span className="sp" />
        <table className="grid ft-tot">
          <thead><tr><th>Totals</th><th className="num">Qty</th><th className="num">Avg. Rate</th></tr></thead>
          <tbody>
            <tr><td>Sell</td><td className="num">{sell.q}</td><td className="num">{money(avg(sell.v, sell.q))}</td></tr>
            <tr><td>Buy</td><td className="num">{buy.q}</td><td className="num">{money(avg(buy.v, buy.q))}</td></tr>
            <tr className="net"><td>Net {netQ > 0 ? 'B' : netQ < 0 ? 'S' : ''}</td><td className={'num ' + cls(netQ)}>{netQ}</td>
              <td className="num">{money(netQ ? (buy.v - sell.v) / netQ : 0)}</td></tr>
          </tbody>
        </table>
      </div>
      <CmdBar note={<MsgNote m={msg} />} onSave={grid && !settled ? save : undefined} onCancel={cancel} onDelete={delDay} canDelete={grid && had && !settled} />
      {ask && <MsgBox title={ask.title} text={ask.text} icon={ask.icon} btns={ask.btns} />}
    </Win>
  );
}

/* ---------------- Delivery / Cut (act on open positions) ---------------- */
const memCols = [{ k: 'MEM_CODE', t: 'Client Code', w: 100 }, { k: 'MEM_NAME', t: 'Client Name' }];
const contCols = [{ k: 'CMD_CODE', t: 'Symbol', w: 120 }, { k: 'CONT_NO', t: 'Contract', w: 120 }, { k: 'CONT_NAME', t: 'Name' }, { k: 'CMD_TYPE', t: 'Type', w: 80 }];
type Msg = { t: string; bad?: boolean } | null;
const MsgNote = ({ m }: { m: Msg }) => (m ? <span className={m.bad ? 'err' : 'ok'}>{m.t}</span> : null);
const ExHead = ({ ex, setEx, excn, children }: { ex: string; setEx: (v: string) => void; excn: any[]; children?: any }) => (
  <Panel>
    <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
      <label>Exchange Code</label><Lookup value={ex} rows={excn} codeKey="EXCN_CODE" nameKey="EXCN_NAME" cols={excnCols} title="Exchange" onChange={v => setEx(v)} />
      {children}
    </div>
  </Panel>
);

export function PositionAction({ ctx, mode }: { ctx: Ctx; mode: 'C' | 'D' }) {
  const { close } = useWin();
  const isCut = mode === 'C';
  const word = isCut ? 'Cut' : 'Delivery';
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(fyDate(ctx));
  const [rows, setRows] = useState<any[]>([]);
  const [act, setAct] = useState<any>(null);
  const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) { setRows(await api.positions({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date })); } }
  useEffect(() => { load(); setAct(null); }, [ex, ctx.co, ctx.yr, date]);
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME || ex;

  function pick(r: any) {
    const defRate = isCut ? (r.cutRate || r.clRate) : (r.delRate || r.clRate);
    setMsg(null);
    setAct({ ...r, qty: Math.abs(r.netLots), rate: defRate || '' });
  }
  async function exec() {
    if (!act) { setMsg({ t: 'Select an open position from the list', bad: true }); return; }
    if (!act.rate) { setMsg({ t: `Enter ${word.toLowerCase()} rate`, bad: true }); return; }
    try {
      const r = await api.closePosition({ co: ctx.co, yr: ctx.yr, excn: ex, date, cont: act.CONT_NO, cmd: act.CMD_CODE,
        pt: act.PT_CODE, qty: +act.qty, rate: +act.rate, type: mode });
      setAct(null);
      setMsg({ t: `${word} done — ${r.closed} lot(s) ${r.side === 'S' ? 'sold' : 'bought'} to close; ${Math.abs(r.remaining)} lot(s) remaining.` });
      load();
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  return (
    <Win title={`${word} Transaction : ${exName}`} db size="wide"
      sub={isCut ? 'Square off open positions at the cut rate — posts an offsetting entry (type C)' : 'Mark open positions for physical delivery — posts an offsetting entry (type D)'}>
      <ExHead ex={ex} setEx={setEx} excn={excn}>
        <label>As on Date</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly tabIndex={-1} value={dayName(date)} /></div>
      </ExHead>
      <div className="gwrap" style={{ maxHeight: '42vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Client Code</th><th>Client Name</th><th>Contract</th><th className="num">Net Lots</th><th>Side</th>
            <th className="num">{word} Rate</th><th className="num">Close Rate</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={i} className={act && act.PT_CODE === r.PT_CODE && act.CONT_NO === r.CONT_NO ? 'sel' : ''} onClick={() => pick(r)}>
              <td className="sr">{i + 1}</td><td>{r.PT_CODE}</td><td>{r.MEM_NAME}</td><td>{r.CONT_NO}</td>
              <td className={'num ' + cls(r.netLots)}>{r.netLots}</td>
              <td><span className={'badge ' + (r.netLots > 0 ? 'b' : 's')}>{r.netLots > 0 ? 'LONG' : 'SHORT'}</span></td>
              <td className="num">{money(isCut ? r.cutRate : r.delRate)}</td><td className="num">{money(r.clRate)}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={8} className="muted" style={{ textAlign: 'center' }}>No open positions for this exchange / date.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length} open position(s)</span></div>
      <Panel cap={act ? `${word} — ${act.PT_CODE} ${act.CONT_NO}` : `${word} Entry`}>
        <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
          <label>Open Position</label><input className="ro" readOnly tabIndex={-1}
            value={act ? `${Math.abs(act.netLots)} lot(s) ${act.netLots > 0 ? 'LONG → posts SELL' : 'SHORT → posts BUY'}` : 'Click a position above'} />
          <label>Qty (lots)</label><input className="num" style={{ maxWidth: 140 }} disabled={!act} value={act?.qty ?? ''} onChange={e => setAct({ ...act, qty: e.target.value })} />
          <label>{word} Rate</label><input className="num" style={{ maxWidth: 160 }} disabled={!act} value={act?.rate ?? ''} onChange={e => setAct({ ...act, rate: e.target.value })} />
        </div>
      </Panel>
      <BtnBar note={<MsgNote m={msg} />} btns={[
        { t: '&OK', on: exec, primary: true, disabled: !act },
        { t: '&Cancel', on: () => { setAct(null); setMsg(null); } },
        { t: 'e&Xit', on: close },
      ]} />
    </Win>
  );
}

/* ---------------- Option / Limit transaction ---------------- */
export function Options({ ctx, segment }: { ctx: Ctx; segment?: string }) {
  const seg = segment || 'COPT';
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [conts, setConts] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const blank = () => ({ TRN_DATE: fyDate(ctx), OP_SIGN: 'B', OPT_TYPE: 'CE' });
  const [form, setForm] = useState<any>(blank());
  const [msg, setMsg] = useState<Msg>(null);
  const set = (p: any) => setForm((f: any) => ({ ...f, ...p }));
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.options({ co: ctx.co, yr: ctx.yr, excn: ex, segment: seg })); }
  useEffect(() => { if (ex) { load(); api.master('CONT_MAST', { co_code: ctx.co, excn_code: ex }).then(setConts); } api.master('MEMB_MAST', { co_code: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr, seg]);
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME || ex;

  async function save() {
    setMsg(null);
    if (!form.PT_CODE || !form.CONT_NO || !form.STRIKE || !form.OP_QTY || form.OP_PREM === '' || form.OP_PREM == null) { setMsg({ t: 'Client, contract, strike, qty and premium required', bad: true }); return; }
    const cont = conts.find(c => c.CONT_NO === form.CONT_NO && (!form.CMD_CODE || c.CMD_CODE === form.CMD_CODE));
    try {
      await api.saveOption({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, TRN_DATE: form.TRN_DATE,
        CMD_CODE: form.CMD_CODE || cont?.CMD_CODE, CONT_NO: form.CONT_NO, STRIKE: +form.STRIKE, OPT_TYPE: form.OPT_TYPE,
        PT_CODE: form.PT_CODE, OP_SIGN: form.OP_SIGN, OP_QTY: +form.OP_QTY, OP_PREM: +form.OP_PREM,
        OP_RATE: +form.OP_RATE || 0, OP_CUTDT: form.OP_CUTDT, STL_DATE: form.STL_DATE || form.TRN_DATE, TRN_NO: form.TRN_NO, SEGMENT: seg });
      setForm(blank()); load(); setMsg({ t: 'Saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!form.ID || !confirm('Delete this option trade?')) return;
    try { await api.delOption(form.ID); setForm(blank()); load(); setMsg({ t: 'Deleted.' }); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const premVal = (r: any) => r.OP_QTY * r.OP_PREM;
  const totPrem = rows.reduce((a, r) => a + (r.OP_SIGN === 'B' ? -1 : 1) * premVal(r), 0);
  return (
    <Win title={`${seg === 'SOPT' ? 'Stock' : 'Commodity'} Option Transaction : ${exName}`} db size="wide">
      <ExHead ex={ex} setEx={setEx} excn={excn} />
      <div className="gwrap" style={{ maxHeight: '34vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Date</th><th>Client</th><th>Contract</th><th className="num">Strike</th><th>C/P</th><th>B/S</th><th className="num">Lots</th><th className="num">Premium</th><th className="num">Prem Value</th><th>Settled</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.ID} className={form.ID === r.ID ? 'sel' : ''} onClick={() => r.MOVED !== 'Y' ? (setForm({ ...r }), setMsg(null)) : setMsg({ t: 'Settled options cannot be edited', bad: true })}>
              <td className="sr">{i + 1}</td><td>{ddmmyyyy(r.TRN_DATE)}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.CONT_NO}</td>
              <td className="num">{money(r.STRIKE)}</td><td>{r.OPT_TYPE}</td>
              <td><span className={'badge ' + (r.OP_SIGN === 'B' ? 'b' : 's')}>{r.OP_SIGN === 'B' ? 'BUY' : 'SELL'}</span></td>
              <td className="num">{r.OP_QTY}</td><td className="num">{money(r.OP_PREM)}</td><td className="num">{money(premVal(r))}</td>
              <td>{r.MOVED === 'Y' ? <Icon name="tick" size={14} /> : ''}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={11} className="muted" style={{ textAlign: 'center' }}>No option trades yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length} option trade(s)</span><span className="sp" /><span className="muted">Net premium <b className={cls(totPrem)}>{money(totPrem)}</b></span></div>
      <Panel cap={form.ID ? 'Edit Option' : 'New Option'}>
        <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
          <label>Date</label><input type="date" style={{ maxWidth: 160 }} value={form.TRN_DATE || ''} onChange={e => set({ TRN_DATE: e.target.value })} />
          <label>Client Code</label><Lookup value={form.PT_CODE || ''} rows={mems} codeKey="MEM_CODE" nameKey="MEM_NAME" cols={memCols} title="Client" onChange={v => set({ PT_CODE: v })} />
          <label>Contract</label><Lookup value={form.CONT_NO || ''} rows={conts.filter(c => !c.Expiry_Date || String(c.Expiry_Date).slice(0, 10) >= String(form.TRN_DATE || ''))} codeKey="CONT_NO" nameKey="CONT_NAME" width={140} cols={contCols} title="Contract"
            onChange={(v, r) => set({ CONT_NO: v, CMD_CODE: r ? r.CMD_CODE : form.CMD_CODE })} />
          <label>Strike Price</label><input className="num" style={{ maxWidth: 160 }} value={form.STRIKE ?? ''} onChange={e => set({ STRIKE: e.target.value })} />
          <label>Call / Put</label><select style={{ maxWidth: 160 }} value={form.OPT_TYPE} onChange={e => set({ OPT_TYPE: e.target.value })}><option value="CE">CE (Call)</option><option value="PE">PE (Put)</option></select>
          <label>Buy / Sell</label><select style={{ maxWidth: 160 }} value={form.OP_SIGN} onChange={e => set({ OP_SIGN: e.target.value })}><option value="B">Buy</option><option value="S">Sell</option></select>
          <label>Qty (lots)</label><input className="num" style={{ maxWidth: 160 }} value={form.OP_QTY ?? ''} onChange={e => set({ OP_QTY: e.target.value })} />
          <label>Premium / unit</label><input className="num" style={{ maxWidth: 160 }} value={form.OP_PREM ?? ''} onChange={e => set({ OP_PREM: e.target.value })} />
          <label>Underlying Rate</label><input className="num" style={{ maxWidth: 160 }} value={form.OP_RATE ?? ''} onChange={e => set({ OP_RATE: e.target.value })} />
          <label>Cut-off Date</label><input type="date" style={{ maxWidth: 160 }} value={form.OP_CUTDT || ''} onChange={e => set({ OP_CUTDT: e.target.value })} />
          <label>Trade No</label><input style={{ maxWidth: 160 }} value={form.TRN_NO || ''} onChange={e => set({ TRN_NO: e.target.value })} />
        </div>
      </Panel>
      <CmdBar note={<MsgNote m={msg} />} onSave={save} onCancel={() => { setForm(blank()); setMsg(null); }} onDelete={del} canDelete={!!form.ID} />
    </Win>
  );
}

/* ---------------- Equity Demat transaction ---------------- */
export function Demat({ ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [scrips, setScrips] = useState<any[]>([]);
  const blank = () => ({ DMAT_DATE: fyDate(ctx), DRCR: 'R' });
  const [form, setForm] = useState<any>(blank());
  const [msg, setMsg] = useState<Msg>(null);
  const set = (p: any) => setForm((f: any) => ({ ...f, ...p }));
  async function load() { setRows(await api.demat({ co: ctx.co, yr: ctx.yr })); }
  useEffect(() => { load(); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); api.master('EQSC_MAST', { co: ctx.co }).then(setScrips); }, [ctx.co, ctx.yr]);
  async function save() {
    setMsg(null);
    if (!form.PT_CODE || !form.SC_CODE || !form.QTY) { setMsg({ t: 'Client, scrip and qty required', bad: true }); return; }
    try {
      await api.saveDemat({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: 'NSEEQ', DMAT_DATE: form.DMAT_DATE, PT_CODE: form.PT_CODE,
        SC_CODE: form.SC_CODE, DRCR: form.DRCR, QTY: form.QTY, RATE: form.RATE, DP_ID: form.DP_ID, SETTLE_NO: form.SETTLE_NO, REMARK: form.REMARK });
      setForm(blank()); load(); setMsg({ t: 'Saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!form.ID || !confirm('Delete this demat entry?')) return;
    try { await api.delDemat(form.ID); setForm(blank()); load(); setMsg({ t: 'Deleted.' }); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  return (
    <Win title="Equity Demat Transaction" db size="wide" sub="Share receipt (credit) / delivery (debit) into client demat accounts">
      <div className="gwrap" style={{ maxHeight: '38vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Date</th><th>Client</th><th>Scrip</th><th>ISIN</th><th>Type</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Value</th><th>DP ID</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.ID} className={form.ID === r.ID ? 'sel' : ''} onClick={() => { setForm({ ...r }); setMsg(null); }}>
              <td className="sr">{i + 1}</td><td>{ddmmyyyy(r.DMAT_DATE)}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.SC_CODE}</td><td>{r.ISIN}</td>
              <td><span className={'badge ' + (r.DRCR === 'R' ? 'b' : 's')}>{r.DRCR === 'R' ? 'RECEIVE' : 'DELIVER'}</span></td>
              <td className="num">{r.QTY}</td><td className="num">{money(r.RATE)}</td><td className="num">{money(r.QTY * r.RATE)}</td><td>{r.DP_ID}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={10} className="muted" style={{ textAlign: 'center' }}>No demat transactions.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length} entr{rows.length === 1 ? 'y' : 'ies'}</span></div>
      <Panel cap={form.ID ? 'Edit Demat Entry' : 'New Demat Entry'}>
        <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
          <label>Date</label><input type="date" style={{ maxWidth: 160 }} value={form.DMAT_DATE || ''} onChange={e => set({ DMAT_DATE: e.target.value })} />
          <label>Type</label><select style={{ maxWidth: 180 }} value={form.DRCR} onChange={e => set({ DRCR: e.target.value })}><option value="R">Receive (Credit)</option><option value="D">Deliver (Debit)</option></select>
          <label>Client Code</label><Lookup value={form.PT_CODE || ''} rows={mems} codeKey="MEM_CODE" nameKey="MEM_NAME" cols={memCols} title="Client" onChange={v => set({ PT_CODE: v })} />
          <label>Scrip Code</label><Lookup value={form.SC_CODE || ''} rows={scrips} codeKey="SC_CODE" nameKey="SC_NAME" cols={[{ k: 'SC_CODE', t: 'Scrip', w: 110 }, { k: 'SC_NAME', t: 'Scrip Name' }]} title="Scrip" onChange={v => set({ SC_CODE: v })} />
          <label>Quantity</label><input className="num" style={{ maxWidth: 160 }} value={form.QTY ?? ''} onChange={e => set({ QTY: e.target.value })} />
          <label>Rate</label><input className="num" style={{ maxWidth: 160 }} value={form.RATE ?? ''} onChange={e => set({ RATE: e.target.value })} />
          <label>DP ID</label><input style={{ maxWidth: 200 }} value={form.DP_ID || ''} onChange={e => set({ DP_ID: e.target.value })} />
          <label>Settlement No</label><input style={{ maxWidth: 200 }} value={form.SETTLE_NO || ''} onChange={e => set({ SETTLE_NO: e.target.value })} />
          <label>Remark</label><input value={form.REMARK || ''} onChange={e => set({ REMARK: e.target.value })} />
        </div>
      </Panel>
      <CmdBar note={<MsgNote m={msg} />} onSave={save} onCancel={() => { setForm(blank()); setMsg(null); }} onDelete={del} canDelete={!!form.ID} />
    </Win>
  );
}

/* ---------------- Margin data entry ---------------- */
export function Margins({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const blank = () => ({ MRGN_DATE: fyDate(ctx) });
  const [form, setForm] = useState<any>(blank());
  const [msg, setMsg] = useState<Msg>(null);
  const set = (p: any) => setForm((f: any) => ({ ...f, ...p }));
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.margins({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr]);
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME || ex;
  async function save() {
    setMsg(null);
    if (!form.PT_CODE || !form.MRGN_DATE) { setMsg({ t: 'Client and date required', bad: true }); return; }
    try {
      await api.saveMargin({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, MRGN_DATE: form.MRGN_DATE, PT_CODE: form.PT_CODE,
        REG_MRGN: form.REG_MRGN, SPL_MRGN: form.SPL_MRGN, TEN_MRGN: form.TEN_MRGN, DEL_MRGN: form.DEL_MRGN, MRGN_AMT: form.MRGN_AMT, NOP_VALUE: form.NOP_VALUE, REMARK: form.REMARK });
      setForm(blank()); load(); setMsg({ t: 'Saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!form.ID || !confirm('Delete this margin entry?')) return;
    try { await api.delMargin(form.ID); setForm(blank()); load(); setMsg({ t: 'Deleted.' }); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const bal = (r: any) => (r.MRGN_AMT || 0) - (r.REQUIRED || 0);
  const totBal = rows.reduce((a, r) => a + bal(r), 0);
  const req = (+form.REG_MRGN || 0) + (+form.SPL_MRGN || 0) + (+form.TEN_MRGN || 0) + (+form.DEL_MRGN || 0);
  const num = (k: string, l: string) => <><label>{l}</label><input className="num" style={{ maxWidth: 160 }} value={form[k] ?? ''} onChange={e => set({ [k]: e.target.value })} /></>;
  return (
    <Win title={`Margin Data : ${exName}`} db size="wide">
      <ExHead ex={ex} setEx={setEx} excn={excn} />
      <div className="gwrap" style={{ maxHeight: '34vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Date</th><th>Client</th><th className="num">Regular</th><th className="num">Special</th><th className="num">Tender</th><th className="num">Delivery</th><th className="num">Required</th><th className="num">Collected</th><th className="num">Short/Excess</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.ID} className={form.ID === r.ID ? 'sel' : ''} onClick={() => { setForm({ ...r }); setMsg(null); }}>
              <td className="sr">{i + 1}</td><td>{ddmmyyyy(r.MRGN_DATE)}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td>
              <td className="num">{money(r.REG_MRGN)}</td><td className="num">{money(r.SPL_MRGN)}</td><td className="num">{money(r.TEN_MRGN)}</td><td className="num">{money(r.DEL_MRGN)}</td>
              <td className="num">{money(r.REQUIRED)}</td><td className="num">{money(r.MRGN_AMT)}</td>
              <td className={'num ' + cls(bal(r))}>{money(bal(r))}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={10} className="muted" style={{ textAlign: 'center' }}>No margin entries.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length} entr{rows.length === 1 ? 'y' : 'ies'}</span><span className="sp" /><span className="muted">Net short/excess <b className={cls(totBal)}>{money(totBal)}</b></span></div>
      <Panel cap={form.ID ? 'Edit Margin Entry' : 'New Margin Entry'}>
        <div className="fr cols2" style={{ ['--lw' as any]: '120px' }}>
          <label>Date</label><input type="date" style={{ maxWidth: 160 }} value={form.MRGN_DATE || ''} onChange={e => set({ MRGN_DATE: e.target.value })} />
          <label>Client Code</label><Lookup value={form.PT_CODE || ''} rows={mems} codeKey="MEM_CODE" nameKey="MEM_NAME" cols={memCols} title="Client" onChange={v => set({ PT_CODE: v })} />
          {num('NOP_VALUE', 'NOP Value')}
          {num('REG_MRGN', 'Regular Margin')}
          {num('SPL_MRGN', 'Special Margin')}
          {num('TEN_MRGN', 'Tender Margin')}
          {num('DEL_MRGN', 'Delivery Margin')}
          <label>Required</label><input className="num ro" readOnly tabIndex={-1} style={{ maxWidth: 160 }} value={money(req)} />
          {num('MRGN_AMT', 'Margin Collected')}
          <label>Short / Excess</label><input className={'num ro ' + cls((+form.MRGN_AMT || 0) - req)} readOnly tabIndex={-1} style={{ maxWidth: 160 }} value={money((+form.MRGN_AMT || 0) - req)} />
          <label>Remark</label><input value={form.REMARK || ''} onChange={e => set({ REMARK: e.target.value })} />
        </div>
      </Panel>
      <CmdBar note={<MsgNote m={msg} />} onSave={save} onCancel={() => { setForm(blank()); setMsg(null); }} onDelete={del} canDelete={!!form.ID} />
    </Win>
  );
}

/* ---------------- Voucher entry ---------------- */
export function Voucher({ ctx, dbCode }: { ctx: Ctx; dbCode: string }) {
  const NAMES: Record<string, string> = { '0100': 'CASH BOOK', '0200': 'BANK BOOK', '0300': 'JOURNAL VOUCHER BOOK', '0325': 'ROJMEL', '0350': 'CLEARING ENTRY' };
  const [accs, setAccs] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [date, setDate] = useState(fyDate(ctx));
  const [refNo, setRefNo] = useState('');
  const [descr, setDescr] = useState('');
  const [remark, setRemark] = useState('');
  const newLine = () => ({ ac: '', mem: '', dr: '', cr: '' });
  const [lines, setLines] = useState<any[]>([newLine(), newLine()]);
  const [cur, setCur] = useState(0);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => { api.master('ACCT_MAST', { co: ctx.co }).then(setAccs); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); load(); }, [dbCode, ctx.co, ctx.yr]);
  async function load() { setRows(await api.vouchers({ co: ctx.co, yr: ctx.yr, db_code: dbCode })); }
  const drTot = lines.reduce((a, l) => a + (+l.dr || 0), 0), crTot = lines.reduce((a, l) => a + (+l.cr || 0), 0);
  const nextNo = String(rows.reduce((m, r) => Math.max(m, parseInt(r.VCH_NO) || 0), 0) + 1).padStart(5, '0');
  function upd(i: number, patch: any) {
    setLines(ls => { const n = ls.map((l, x) => (x === i ? { ...l, ...patch } : l)); if (i === n.length - 1 && (patch.ac || patch.mem)) n.push(newLine()); return n; });
  }
  function reset() { setLines([newLine(), newLine()]); setDescr(''); setRemark(''); setRefNo(''); setCur(0); }
  async function post() {
    setMsg(null);
    const L = lines.filter(l => (l.ac || l.mem) && (+l.dr || +l.cr));
    if (L.length < 2) { setMsg({ t: 'Enter at least two lines', bad: true }); return; }
    if (Math.abs(drTot - crTot) > 0.005) { setMsg({ t: `Debit and credit differ by ${money(drTot - crTot)}`, bad: true }); return; }
    try {
      await api.voucher({ co: ctx.co, yr: ctx.yr, db_code: dbCode, vch_type: (NAMES[dbCode] || 'JV').slice(0, 3), vch_date: date,
        descr: [descr, remark, refNo && 'Ref ' + refNo].filter(Boolean).join(' · '),
        lines: L.map(l => ({ ac_code: l.ac || null, memb_no: l.mem || null, dr: +l.dr || 0, cr: +l.cr || 0 })) });
      reset(); await load(); setMsg({ t: 'Voucher saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const acName = (c: string) => accs.find(a => a.AC_CODE === c)?.AC_NAME || '';
  const memName = (c: string) => mems.find(m => m.MEM_CODE === c)?.MEM_NAME || '';
  return (
    <Win title={`${dbCode} : ${NAMES[dbCode] || 'VOUCHER'}`} db size="wide">
      <Panel>
        <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
          <label>Day Book Code</label><div className="fx"><input className="code ro" readOnly value={dbCode} style={{ width: 70 }} /><input className="name ro" readOnly value={NAMES[dbCode] || ''} /></div>
          <label>Ref. No.</label><input value={refNo} onChange={e => setRefNo(e.target.value)} style={{ maxWidth: 200 }} />
          <label>Voucher No</label><input className="ro" readOnly value={nextNo} style={{ maxWidth: 120, background: 'var(--focus)', fontWeight: 700 }} />
          <label>Voucher Date</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly tabIndex={-1} value={dayName(date)} style={{ maxWidth: 140 }} /></div>
        </div>
      </Panel>
      <div className="gwrap" style={{ maxHeight: '38vh' }}>
        <table className="grid">
          <thead><tr><th className="sr">SrNo</th><th>A/c Code</th><th>A/c Name</th><th>Client Code</th><th>Client Name</th><th className="num">Debit Amount</th><th className="num">Credit Amount</th></tr></thead>
          <tbody>
            {lines.map((l, i) => <tr key={i} onFocus={() => setCur(i)}>
              <td className="sr">{i + 1}</td>
              <td className="inp" style={{ minWidth: 150 }}><Lookup value={l.ac} rows={accs} codeKey="AC_CODE" blank width={100} title="Account"
                cols={[{ k: 'AC_CODE', t: 'A/c Code', w: 100 }, { k: 'AC_NAME', t: 'A/c Name' }]} onChange={v => upd(i, { ac: v })} /></td>
              <td>{acName(l.ac)}</td>
              <td className="inp" style={{ minWidth: 150 }}><Lookup value={l.mem} rows={mems} codeKey="MEM_CODE" blank width={100} title="Client"
                cols={[{ k: 'MEM_CODE', t: 'Client Code', w: 100 }, { k: 'MEM_NAME', t: 'Client Name' }]} onChange={v => upd(i, { mem: v })} /></td>
              <td>{memName(l.mem)}</td>
              <td className="inp"><input className="num" inputMode="decimal" value={l.dr} onChange={e => upd(i, { dr: e.target.value, cr: '' })} /></td>
              <td className="inp"><input className="num" inputMode="decimal" value={l.cr} onChange={e => upd(i, { cr: e.target.value, dr: '' })} /></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{cur + 1}/{lines.length}</span><span className="sp" />
        <button className="sm" disabled={lines.length <= 1} onClick={() => { setLines(lines.filter((_, x) => x !== cur)); setCur(0); }}>Dele Row</button></div>
      <div className="split">
        <Panel>
          <div className="fr" style={{ ['--lw' as any]: '90px' }}>
            <label>Description</label><textarea value={descr} onChange={e => setDescr(e.target.value)} rows={2} />
            <label>Remark</label><textarea value={remark} onChange={e => setRemark(e.target.value)} rows={2} />
          </div>
        </Panel>
        <Panel>
          <div className="fr" style={{ ['--lw' as any]: '90px' }}>
            <label>Voucher Total</label><div className="fx"><input className="num ro" readOnly value={money(drTot)} /><input className="num ro" readOnly value={money(crTot)} /></div>
            <label>Difference</label><input className={'num ro ' + cls(drTot - crTot)} readOnly value={money(drTot - crTot)} />
          </div>
        </Panel>
      </div>
      <CmdBar note={msg && <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span>} onSave={post} canSave={!!drTot && Math.abs(drTot - crTot) < 0.005}
        onCancel={() => { reset(); setMsg(null); }} />
      <div className="panel-cap" style={{ marginTop: 14 }}>Entries in this day book</div>
      <DataGrid height="30vh" cols={['Date', 'Vch No', 'Account / Client', 'Narration', 'Debit', 'Credit']}
        rows={rows.map(r => [ddmmyyyy(r.VCH_DT), r.VCH_NO, r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO, r.DESCR,
          r.DR_AMT ? { n: r.DR_AMT, m: 1 } : '', r.CR_AMT ? { n: r.CR_AMT, m: 1 } : ''] as Cell[])} />
    </Win>
  );
}

/* ---------------- Settlement ---------------- */
export function Settlement({ ctx, title }: { ctx: Ctx; title?: string }) {
  const { close } = useWin();
  const isRollback = /roll\s*back/i.test(title || '');
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(fyDate(ctx));
  const [brokPerLot, setBrokPerLot] = useState('0');
  const [brokPct, setBrokPct] = useState('0.02');
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [nopPos, setNopPos] = useState<any>(null);
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function run() {
    setMsg(null); setBusy(true);
    try { const r = await api.settle({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date, brokPerLot: +brokPerLot || 0, brokPct: +brokPct || 0 }); setResult(r); setMsg({ t: `Settlement complete · ${r.count} bill(s) generated.` }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  async function rb() {
    if (!confirm(`Roll back the ${ex} settlement of ${ddmmyyyy(date)}? Bills will be removed and trades reopened.`)) return;
    setBusy(true);
    try { const r = await api.rollback({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date }); setResult(null); setMsg({ t: `Rolled back · ${r.reopened} bill(s) reversed.` }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  return (
    <Win title={isRollback ? 'Roll Back Settlement' : (title || 'Close Settlement')} size={result?.bills?.length ? 'wide' : 'narrow'}>
      <Panel cap="Parameters">
        <div className="fr" style={{ ['--lw' as any]: '190px' }}>
          <label>Settlement for the Date of</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly tabIndex={-1} value={dayName(date)} style={{ maxWidth: 130 }} /></div>
          <label>Exchange Code</label><Lookup value={ex} rows={excn} codeKey="EXCN_CODE" nameKey="EXCN_NAME" cols={excnCols} title="Exchange" onChange={v => setEx(v)} />
          {!isRollback && <><label title="Used only for clients with no Brokerage Detail in Client Master">Default Brkg / Lot (₹)</label><input className="num" style={{ maxWidth: 160 }} value={brokPerLot} onChange={e => setBrokPerLot(e.target.value)} />
            <label title="Used only for clients with no Brokerage Detail in Client Master">Default Brkg % Turnover</label><input className="num" style={{ maxWidth: 160 }} value={brokPct} onChange={e => setBrokPct(e.target.value)} /></>}
        </div>
      </Panel>
      <BtnBar center note={msg && <span className={msg.bad ? 'err' : 'ok'}>{busy ? 'Working…' : msg.t}</span>} btns={[
        { t: '&OK', on: isRollback ? rb : run, primary: !isRollback, danger: isRollback, disabled: busy || !ex },
        ...(!isRollback ? [{ t: '&Roll Back', on: rb, disabled: busy || !ex, danger: true }] : []),
        { t: 'E&xit', on: close },
      ]} />
      {result?.bills?.length > 0 && <div style={{ marginTop: 12 }}>
        <DataGrid cols={['Bill', 'Client', 'Contract', 'Buy Qty', 'Sell Qty', 'Net Qty', 'Profit', 'Brokerage', 'STT', 'Exch', 'Stamp', 'GST', 'Net Amt']}
          rows={result.bills.map((b: any) => [b.BILL_NO, b.PT_CODE, b.CONT_NO, b.BUY_QTY, b.SEL_QTY, { n: b.NET_QTY }, { n: b.PROFIT, m: 1 },
            { n: b.BROKERAGE, m: 1 }, { n: b.STT, m: 1 }, { n: b.EXCH_CHG, m: 1 }, { n: b.STAMP, m: 1 }, { n: b.SER_TAX, m: 1 }, { n: b.NET_AMT, m: 1 }])} />
      </div>}
    </Win>
  );
}

/* ---------------- Reports ---------------- */
// FMT report flow: parameter grid + option groups, then SCREEN opens a paper preview.
export function Reports({ ctx, kind, arg, label }: { ctx: Ctx; kind: string; arg?: string; label?: string }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(fyDate(ctx));
  const [data, setData] = useState<any>(null);
  const [show, setShow] = useState(false);
  const [mems, setMems] = useState<any[]>([]);
  const [accs, setAccs] = useState<any[]>([]);
  const [coName, setCoName] = useState('');
  const [key, setKey] = useState('');
  const [kkind, setKkind] = useState<'member' | 'account'>('member');
  const [rate, setRate] = useState('18');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [nopPos, setNopPos] = useState<any>(null);
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  useEffect(() => {
    api.master('MEMB_MAST', { co: ctx.co }).then(setMems).catch(() => {});
    api.master('ACCT_MAST', { co: ctx.co }).then(setAccs).catch(() => {});
    api.companies().then((c: any[]) => setCoName(c.find(x => x.CO_CODE === ctx.co)?.CO_NAME || '')).catch(() => {});
  }, [ctx.co]);
  useEffect(() => { setData(null); setShow(false); }, [kind, arg]);

  async function fetchData() {
    const b = { co: ctx.co, yr: ctx.yr };
    switch (kind) {
      case 'nop': return api.nop({ ...b, excn: ex, upto: date });
      case 'bill': return api.bill({ ...b, excn: ex, date });
      case 'ledger': return api.ledger({ ...b, key, kind: kkind });
      case 'trial': return api.trial(b);
      case 'pl': return api.pl(b);
      case 'bs': return api.bs(b);
      case 'optlist': return api.optList({ ...b, excn: ex, upto: date });
      case 'optdiary': return api.optDiary({ ...b, excn: ex, pt: key });
      case 'margin': return api.marginBal({ ...b, excn: ex, upto: date });
      case 'margint': return api.marginInt({ ...b, excn: ex, rate, upto: date });
      case 'demat': return api.dematHold({ ...b, pt: key });
      case 'dtrlst': return api.dtrlst({ ...b, excn: ex, upto: date });
      case 'netclg': return api.netclg({ ...b, excn: ex, upto: date });
      case 'curpos': return api.curpos({ ...b, excn: ex, upto: date });
      case 'clgrpt': return api.clgrpt({ ...b, excn: ex, date });
      case 'turnover': return api.turnover({ ...b, excn: ex, upto: date });
      case 'bkrrpt': return api.bkrrpt({ ...b, excn: ex, upto: date });
      case 'eqlist': return api.eqlist({ ...b, excn: ex, upto: date });
      case 'eqcur': return api.eqcur({ ...b, excn: ex, upto: date });
      case 'mastbrok': return api.mastbrok({ co: ctx.co });
      case 'trialdiff': return api.trialdiff(b);
      case 'missing': return api.missing(b);
      case 'dbook': return api.dbook({ ...b, db_code: arg || '' });
    }
  }
  async function run() {
    setNote(null);
    if (kind === 'ledger' && !key) { setNote({ t: `Enter ${kkind === 'member' ? 'a client' : 'an account'} code (F2 for list)`, bad: true }); return; }
    setBusy(true);
    try { setData(await fetchData()); setShow(true); } catch (e: any) { setNote({ t: e.message, bad: true }); }
    setBusy(false);
  }

  const dbookNames: Record<string, string> = { '0100': 'Cash Book', '0200': 'Bank Book', '0300': 'Journal Book', '0325': 'Rojmel' };
  const titles: Record<string, string> = { nop: 'Net Open Position (Oliya)', bill: 'Bill / Contract Note Summary', ledger: kkind === 'member' ? 'Client Ledger Report' : 'General Ledger Report', trial: 'Trial Balance', pl: 'Profit & Loss Account', bs: 'Balance Sheet', optlist: 'Option List (Open Positions)', optdiary: 'Option Diary', margin: 'Client Margin Balance Report', margint: 'Interest on Margin', demat: 'Demat Holdings',
    dtrlst: 'Contract Book (Soda Book)', netclg: 'Net Clearing Report (Net Valan)', curpos: 'Current Position & Margin', clgrpt: 'Clearing Report (Ankada)', turnover: 'Turn Over Report', bkrrpt: 'Brokerage Report', eqlist: 'Equity Transaction List', eqcur: 'Equity Current Position', mastbrok: 'Brokerage Master', trialdiff: 'Trial Balance Difference', missing: 'Find Master Missing', dbook: (dbookNames[arg || ''] || 'Day Book') + ' Report' };
  const title = titles[kind] || label || 'Report';
  const needEx = ['nop', 'bill', 'optlist', 'optdiary', 'margin', 'margint', 'dtrlst', 'netclg', 'curpos', 'clgrpt', 'turnover', 'bkrrpt', 'eqlist', 'eqcur'].includes(kind);
  const needDate = ['nop', 'bill', 'optlist', 'margin', 'margint', 'dtrlst', 'netclg', 'curpos', 'clgrpt', 'turnover', 'bkrrpt', 'eqlist', 'eqcur'].includes(kind);
  const needClient = kind === 'optdiary' || kind === 'demat' || (kind === 'ledger' && kkind === 'member');
  const needAcct = kind === 'ledger' && kkind === 'account';
  const dateLabel = kind === 'bill' || kind === 'clgrpt' ? 'Settlement Date' : 'To Date';
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME;

  const params = [
    needEx ? { k: 'ex', t: 'Exchange Code', input: <Lookup value={ex} rows={excn} codeKey="EXCN_CODE" cols={excnCols} title="Exchange" width={120} onChange={v => setEx(v)} />, name: exName } : null,
    needDate ? { k: 'dt', t: dateLabel, input: <input type="date" value={date} onChange={e => setDate(e.target.value)} />, name: dayName(date) } : null,
    needClient ? { k: 'cl', t: kind === 'ledger' ? 'Client Code' : 'Client (blank = all)', input: <Lookup value={key} rows={mems} codeKey="MEM_CODE" width={120} title="Client" blank={kind !== 'ledger'}
      cols={[{ k: 'MEM_CODE', t: 'Client Code', w: 100 }, { k: 'MEM_NAME', t: 'Client Name' }]} onChange={v => setKey(v)} />, name: mems.find(m => m.MEM_CODE === key)?.MEM_NAME } : null,
    needAcct ? { k: 'ac', t: 'Account Code', input: <Lookup value={key} rows={accs} codeKey="AC_CODE" width={120} title="Account"
      cols={[{ k: 'AC_CODE', t: 'A/c Code', w: 100 }, { k: 'AC_NAME', t: 'A/c Name' }]} onChange={v => setKey(v)} />, name: accs.find(a => a.AC_CODE === key)?.AC_NAME } : null,
    kind === 'margint' ? { k: 'rt', t: 'Interest Rate % p.a.', input: <input className="num" value={rate} onChange={e => setRate(e.target.value)} />, name: '' } : null,
    { k: 'co', t: 'Company / Year', input: <input className="ro" readOnly value={`${ctx.co} / ${ctx.yr}`} />, name: coName },
  ].filter(Boolean) as any[];

  const groups = <>
    {kind === 'ledger' && <OptGroup value={kkind} onChange={v => { setKkind(v); setKey(''); }} options={[['account', '&General Ledger'], ['member', '&Client Ledger']]} />}
    <div className="optgrp"><label style={{ cursor: 'default' }}>Output opens as a print preview</label><div className="muted" style={{ fontSize: 11.5 }}>Use Print in the preview to print or save as PDF.</div></div>
  </>;

  const extra = <>
    {note && <div className={note.bad ? 'err' : 'ok'} style={{ textAlign: 'center' }}>{note.t}</div>}
    {kind === 'margint' && <div className="right"><button onClick={async () => {
      if (!confirm(`Post margin interest @${rate}% upto ${ddmmyyyy(date)} to the ledger?`)) return;
      try { const r = await api.postMarginInt({ co: ctx.co, yr: ctx.yr, excn: ex, rate, upto: date }); setNote({ t: `Posted interest for ${r.clients} client(s) · total ₹${r.total.toLocaleString('en-IN')}` }); }
      catch (e: any) { setNote({ t: e.message, bad: true }); }
    }}>Post Interest to Ledger</button></div>}
  </>;

  const subLine = [coName, needEx && ex, needDate && `${dateLabel === 'To Date' ? 'As on' : dateLabel} ${ddmmyyyy(date)}`, `FY ${ctx.yr}`].filter(Boolean).join('   ·   ');
  return (
    <>
      <ReportScreen title={title} params={params} groups={groups} onScreen={run} busy={busy} extra={extra} />
      {show && <Viewer title={title} head={title} sub={subLine} onClose={() => setShow(false)}>
        <ReportBody kind={kind} data={data} onNop={kind === 'nop' ? setNopPos : undefined} />
        {kind === 'nop' && <p className="no-print muted" style={{ fontSize: 11.5 }}>Click a line to see its trades — Edit Item / Del. Item.</p>}
      </Viewer>}
      {nopPos && <NopTrades ctx={ctx} excn={ex} upto={date} pos={nopPos} onClose={() => setNopPos(null)}
        onChanged={async () => { try { setData(await fetchData()); } catch { /* keep the old view */ } }} />}
    </>
  );
}

function ReportBody({ kind, data, onNop }: { kind: string; data: any; onNop?: (r: any) => void }) {
  if (!data) return <p>No data.</p>;
  const P = (cols: string[], rows: Cell[][], tot?: Cell[]) => <DataGrid paper cols={cols} rows={rows} tot={tot} />;
  const trn = (t: string) => ({ R: 'Regular', D: 'Delivery', C: 'Cut', O: 'Opening' } as any)[t] || t;
  switch (kind) {
    case 'nop': return <DataGrid paper cols={['Client', 'Name', 'Symbol', 'Contract', 'Buy Lots', 'Sell Lots', 'Net Lots', 'Net Value']}
      rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CMD_CODE, r.CONT_NO, r.buyLots, r.selLots, { n: r.netLots }, { n: r.netVal, m: 1 }])}
      onRow={onNop && (i => onNop(data[i]))} rowTitle="Show trades — Edit / Delete" />;
    case 'bill': return <>{P(['Bill', 'Client', 'Contract', 'Profit', 'Brokerage', 'STT', 'Exch', 'Stamp', 'GST', 'Net Amt'],
      data.rows.map((r: any) => [r.BILL_NO, r.PT_CODE + ' ' + (r.MEM_NAME || ''), r.CONT_NO, { n: r.PROFIT, m: 1 }, { n: r.BROKERAGE, m: 1 }, { n: r.STT, m: 1 }, { n: r.EXCH_CHG, m: 1 }, { n: r.STAMP, m: 1 }, { n: r.SER_TAX, m: 1 }, { n: r.NET_AMT, m: 1 }]),
      ['', '', 'TOTAL', { n: data.tot.profit, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.stt, m: 1 }, { n: data.tot.exch, m: 1 }, { n: data.tot.stamp, m: 1 }, { n: data.tot.serv, m: 1 }, { n: data.tot.net, m: 1 }])}
      {!data.rows.length && <p>No bills for this date — run a settlement first.</p>}</>;
    case 'ledger': return <>
      <p>Opening balance: <b>{money(data.openingBal)}</b></p>
      {P(['Date', 'Vch No', 'Day Book', 'Narration', 'Debit', 'Credit', 'Balance'],
        data.lines.map((r: any) => [ddmmyyyy(r.VCH_DT), r.VCH_NO, r.DB_CODE, r.DESCR, { n: r.DR_AMT, m: 1 }, { n: r.CR_AMT, m: 1 }, { n: r.BAL, m: 1 }]))}
      <p>Closing balance: <b>{money(Math.abs(data.closingBal))} {data.closingBal >= 0 ? 'Dr' : 'Cr'}</b></p></>;
    case 'trial': return P(['Code', 'Account', 'Group', 'Debit', 'Credit'],
      data.rows.map((r: any) => [r.AC_CODE, r.AC_NAME, r.GR_NAME, { n: r.DEBIT, m: 1 }, { n: r.CREDIT, m: 1 }]),
      ['', 'TOTAL', '', { n: data.tot.dr, m: 1 }, { n: data.tot.cr, m: 1 }]);
    case 'pl': return <TwoSided leftTitle="Expenses (Dr)" leftGroups={data.expenses} leftTotalRaw={data.totExp}
      rightTitle="Income (Cr)" rightGroups={data.incomes} rightTotalRaw={data.totInc}
      balance={{ label: data.net >= 0 ? 'Net Profit c/d' : 'Net Loss c/d', amount: Math.abs(data.net), onLeft: data.net >= 0 }} />;
    case 'bs': return <TwoSided leftTitle="Liabilities" leftGroups={data.liabilities} leftTotalRaw={data.totLiab}
      rightTitle="Assets" rightGroups={data.assets} rightTotalRaw={data.totAssets} />;
    case 'optlist': return P(['Client', 'Name', 'Contract', 'Strike', 'C/P', 'Buy Lots', 'Sell Lots', 'Net Lots', 'Net Premium'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CONT_NO, { n: r.STRIKE, m: 1 }, r.OPT_TYPE, r.buyLots, r.selLots, { n: r.netLots }, { n: r.netPrem, m: 1 }]));
    case 'optdiary': return P(['Date', 'Client', 'Contract', 'Strike', 'C/P', 'B/S', 'Lots', 'Premium', 'Prem Value', 'Trade No'],
      data.map((r: any) => [ddmmyyyy(r.TRN_DATE), r.PT_CODE + ' ' + (r.MEM_NAME || ''), r.CONT_NO, { n: r.STRIKE, m: 1 }, r.OPT_TYPE, r.OP_SIGN === 'B' ? 'BUY' : 'SELL', r.OP_QTY, { n: r.OP_PREM, m: 1 }, { n: r.premVal, m: 1 }, r.TRN_NO || '']));
    case 'margin': return P(['Client', 'Name', 'As On', 'Required', 'Collected', 'Shortfall', 'Excess', 'NOP Value'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, ddmmyyyy(r.MRGN_DATE), { n: r.required, m: 1 }, { n: r.collected, m: 1 }, { n: r.shortfall, m: 1 }, { n: r.excess, m: 1 }, { n: r.NOP_VALUE, m: 1 }]));
    case 'margint': return P(['Client', 'Name', 'Product (Short×Days)', 'Peak Shortfall', 'Rate %', 'Interest'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.product, m: 1 }, { n: r.peakShortfall, m: 1 }, r.rate, { n: r.interest, m: 1 }]),
      ['', 'TOTAL', '', '', '', { n: data.reduce((a: number, r: any) => a + r.interest, 0), m: 1 }]);
    case 'demat': return P(['Client', 'Name', 'Scrip', 'ISIN', 'Received', 'Delivered', 'Net Holding', 'Avg Rate', 'Value'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.SC_CODE, r.ISIN, r.recQty, r.delQty, { n: r.netQty }, { n: r.avgRate, m: 1 }, { n: r.netQty * r.avgRate, m: 1 }]));
    case 'dtrlst': case 'eqlist': return P(['Date', 'Client', 'Contract', 'B/S', 'Type', 'Qty', 'Rate', 'Value', 'Settled'],
      data.map((r: any) => [ddmmyyyy(r.TRN_DATE), r.PT_CODE + ' ' + (r.MEM_NAME || ''), r.CONT_NO, r.TRN_SIGN === 'B' ? 'BUY' : 'SELL', trn(r.TRN_TYPE), r.TRN_QTY, { n: r.TRN_RATE, m: 1 }, { n: r.value, m: 1 }, r.MOVED === 'Y' ? 'Y' : '']));
    case 'netclg': case 'eqcur': return P(['Client', 'Name', 'Contract', 'Net Lots', 'Avg Rate', 'Close Rate', 'MTM P/L'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CONT_NO, { n: r.netLots }, { n: r.avgRate, m: 1 }, { n: r.clRate, m: 1 }, { n: r.mtm, m: 1 }]));
    case 'curpos': return P(['Client', 'Name', 'Net Lots', 'Position Value', 'Margin Required', 'Collected', 'Shortfall', 'Excess'],
      data.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.lots }, { n: r.posValue, m: 1 }, { n: r.required, m: 1 }, { n: r.collected, m: 1 }, { n: r.shortfall, m: 1 }, { n: r.excess, m: 1 }]));
    case 'clgrpt': return P(['Client', 'Name', 'Profit', 'Net MTM', 'Brokerage', 'Charges', 'Net Amount'],
      data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.profit, m: 1 }, { n: r.netVal, m: 1 }, { n: r.brokerage, m: 1 }, { n: r.charges, m: 1 }, { n: r.netAmt, m: 1 }]),
      ['', 'TOTAL', { n: data.tot.profit, m: 1 }, { n: data.tot.netVal, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.charges, m: 1 }, { n: data.tot.netAmt, m: 1 }]);
    case 'turnover': return P(['Client', 'Name', 'Buy Turnover', 'Sell Turnover', 'Total Turnover'],
      data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.buyTO, m: 1 }, { n: r.selTO, m: 1 }, { n: r.totalTO, m: 1 }]),
      ['', 'TOTAL', { n: data.tot.buyTO, m: 1 }, { n: data.tot.selTO, m: 1 }, { n: data.tot.totalTO, m: 1 }]);
    case 'bkrrpt': return P(['Client', 'Name', 'Bills', 'Turnover', 'Brokerage', 'GST'],
      data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.bills, { n: r.turnover, m: 1 }, { n: r.brokerage, m: 1 }, { n: r.gst, m: 1 }]),
      ['', 'TOTAL', '', { n: data.tot.turnover, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.gst, m: 1 }]);
    case 'mastbrok': return P(['Client', 'Name', 'Date', 'Exchange', 'Instrument', 'Symbol', 'Cal.Opt', 'Method', 'Brokerage Rate', 'Rate/Per', 'Min. Brokerage'],
      data.map((r: any) => [r.MEM_CODE, r.MEM_NAME, ddmmyyyy(String(r.MEM_DATE || '')), r.EXCN_CODE, r.CMD_TYPE || 'All', r.CMD_CODE || 'All',
        r.COM_OPT, r.CAL_MTHD, { n: r.COM_RATE, m: 1 }, { n: r.COM_PER }, { n: r.MIN_COM, m: 1 }]));
    case 'trialdiff': return <>
      {P(['Particulars', 'Amount'], [['Total Debit', { n: data.dr, m: 1 }], ['Total Credit', { n: data.cr, m: 1 }]], ['Difference (Dr − Cr)', { n: data.difference, m: 1 }])}
      <p>{Math.abs(data.difference) < 0.005 ? 'Trial balance tallies — books are balanced.' : 'Books are out of balance by the amount above.'}</p></>;
    case 'missing': return <>
      <p><b>Accounts without a valid group</b></p>
      <ul>{data.acctNoGroup.length ? data.acctNoGroup.map((a: any) => <li key={a.AC_CODE}>{a.AC_CODE} — {a.AC_NAME}</li>) : <li>None</li>}</ul>
      <p><b>Trades referencing a missing client</b></p>
      <ul>{data.tradeNoClient.length ? data.tradeNoClient.map((c: string) => <li key={c}>{c}</li>) : <li>None</li>}</ul>
      <p><b>Ledger lines referencing a missing account</b></p>
      <ul>{data.ledgerNoAcct.length ? data.ledgerNoAcct.map((c: string) => <li key={c}>{c}</li>) : <li>None</li>}</ul></>;
    case 'dbook': return <>{P(['Date', 'Vch No', 'Type', 'Account / Client', 'Narration', 'Debit', 'Credit'],
      data.rows.map((r: any) => [ddmmyyyy(r.VCH_DT), r.VCH_NO, r.VCH_TYPE, r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO || '', r.DESCR, { n: r.DR_AMT, m: 1 }, { n: r.CR_AMT, m: 1 }]),
      ['', '', '', '', 'TOTAL', { n: data.tot.dr, m: 1 }, { n: data.tot.cr, m: 1 }])}</>;
  }
  return <p>No data.</p>;
}

/* ---------------- Bank Data ---------------- */
export function BankData({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [accs, setAccs] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const blank = () => ({ TRAN_DATE: fyDate(ctx), RECONCILED: 'N' });
  const [form, setForm] = useState<any>(blank());
  const [msg, setMsg] = useState<Msg>(null);
  const set = (p: any) => setForm((f: any) => ({ ...f, ...p }));
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.bankData({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); api.master('ACCT_MAST', { co: ctx.co }).then(setAccs); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr]);
  const exName = excn.find(x => x.EXCN_CODE === ex)?.EXCN_NAME || ex;
  async function save() {
    setMsg(null);
    if (!form.TRAN_DATE || (!(+form.DR_AMT) && !(+form.CR_AMT))) { setMsg({ t: 'Date and a debit or credit amount required', bad: true }); return; }
    try {
      await api.saveBank({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, TRAN_DATE: form.TRAN_DATE, VCH_NO: form.VCH_NO,
        AC_CODE: form.AC_CODE, MEMB_NO: form.MEMB_NO, DR_AMT: +form.DR_AMT || 0, CR_AMT: +form.CR_AMT || 0, TRAN_DESC: form.TRAN_DESC, CLG_DATE: form.CLG_DATE, RECONCILED: form.RECONCILED || 'N' });
      setForm(blank()); load(); setMsg({ t: 'Saved.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!form.ID || !confirm('Delete this bank line?')) return;
    try { await api.delBank(form.ID); setForm(blank()); load(); setMsg({ t: 'Deleted.' }); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const dr = rows.reduce((a, r) => a + (+r.DR_AMT || 0), 0), cr = rows.reduce((a, r) => a + (+r.CR_AMT || 0), 0);
  return (
    <Win title={`Bank Data : ${exName}`} db size="wide" sub="Settlement-bank statement lines (pay-in / pay-out) for reconciliation">
      <ExHead ex={ex} setEx={setEx} excn={excn} />
      <div className="gwrap" style={{ maxHeight: '34vh', marginBottom: 6 }}>
        <table className="grid">
          <thead><tr><th className="sr">Sr</th><th>Date</th><th>Vch No</th><th>Account / Client</th><th>Narration</th><th className="num">Debit</th><th className="num">Credit</th><th>Clg Date</th><th>Recon</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.ID} className={form.ID === r.ID ? 'sel' : ''} onClick={() => { setForm({ ...r }); setMsg(null); }}>
              <td className="sr">{i + 1}</td><td>{ddmmyyyy(r.TRAN_DATE)}</td><td>{r.VCH_NO}</td><td>{r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO}</td><td>{r.TRAN_DESC}</td>
              <td className="num">{r.DR_AMT ? money(r.DR_AMT) : ''}</td><td className="num">{r.CR_AMT ? money(r.CR_AMT) : ''}</td>
              <td>{ddmmyyyy(r.CLG_DATE)}</td><td>{r.RECONCILED === 'Y' ? <Icon name="tick" size={14} /> : ''}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={9} className="muted" style={{ textAlign: 'center' }}>No bank statement lines.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid-foot"><span>{rows.length} line(s)</span><span className="sp" /><span className="muted">Debit <b>{money(dr)}</b> · Credit <b>{money(cr)}</b></span></div>
      <Panel cap={form.ID ? 'Edit Bank Line' : 'New Bank Line'}>
        <div className="fr cols2" style={{ ['--lw' as any]: '110px' }}>
          <label>Date</label><input type="date" style={{ maxWidth: 160 }} value={form.TRAN_DATE || ''} onChange={e => set({ TRAN_DATE: e.target.value })} />
          <label>Voucher No</label><input style={{ maxWidth: 160 }} value={form.VCH_NO || ''} onChange={e => set({ VCH_NO: e.target.value })} />
          <label>A/c Code</label><Lookup value={form.AC_CODE || ''} rows={accs} codeKey="AC_CODE" blank nameKey="AC_NAME" cols={[{ k: 'AC_CODE', t: 'A/c Code', w: 100 }, { k: 'AC_NAME', t: 'Account Name' }]} title="Account"
            onChange={v => set({ AC_CODE: v, ...(v ? { MEMB_NO: '' } : {}) })} />
          <label>…or Client</label><Lookup value={form.MEMB_NO || ''} rows={mems} codeKey="MEM_CODE" blank nameKey="MEM_NAME" cols={memCols} title="Client"
            onChange={v => set({ MEMB_NO: v, ...(v ? { AC_CODE: '' } : {}) })} />
          <label>Debit (pay-out)</label><input className="num" style={{ maxWidth: 160 }} value={form.DR_AMT ?? ''} onChange={e => set({ DR_AMT: e.target.value })} />
          <label>Credit (pay-in)</label><input className="num" style={{ maxWidth: 160 }} value={form.CR_AMT ?? ''} onChange={e => set({ CR_AMT: e.target.value })} />
          <label>Clearing Date</label><input type="date" style={{ maxWidth: 160 }} value={form.CLG_DATE || ''} onChange={e => set({ CLG_DATE: e.target.value })} />
          <label>Reconciled</label><select style={{ maxWidth: 160 }} value={form.RECONCILED || 'N'} onChange={e => set({ RECONCILED: e.target.value })}><option value="N">No</option><option value="Y">Yes</option></select>
          <label>Narration</label><input value={form.TRAN_DESC || ''} onChange={e => set({ TRAN_DESC: e.target.value })} />
        </div>
      </Panel>
      <CmdBar note={<MsgNote m={msg} />} onSave={save} onCancel={() => { setForm(blank()); setMsg(null); }} onDelete={del} canDelete={!!form.ID} />
    </Win>
  );
}

/* ---------------- Option (Limit) Posting ---------------- */
export function OptionPosting({ ctx }: { ctx: Ctx }) {
  const { close } = useWin();
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(fyDate(ctx));
  const [res, setRes] = useState<any>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [nopPos, setNopPos] = useState<any>(null);
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function run() {
    setMsg(null); setBusy(true);
    try { const r = await api.settleOptions({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date }); setRes(r); setMsg({ t: `Posted ${r.count} option group(s) across ${r.clients} client(s).` }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  async function rb() {
    if (!confirm(`Roll back ${ex} option posting of ${ddmmyyyy(date)}? Options will reopen and premium postings removed.`)) return;
    setBusy(true);
    try { await api.rollbackOptions({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date }); setRes(null); setMsg({ t: 'Option posting rolled back.' }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  return (
    <Win title="Option (Limit) Posting" size={res?.perClient?.length ? 'wide' : 'narrow'}>
      <Panel cap="Parameters">
        <div className="fr" style={{ ['--lw' as any]: '170px' }}>
          <label>Posting up to the Date of</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly tabIndex={-1} value={dayName(date)} style={{ maxWidth: 130 }} /></div>
          <label>Exchange Code</label><Lookup value={ex} rows={excn} codeKey="EXCN_CODE" nameKey="EXCN_NAME" cols={excnCols} title="Exchange" onChange={v => setEx(v)} />
        </div>
        <p className="muted" style={{ fontSize: 12, margin: '8px 4px 0' }}>Settles open option trades up to the date, nets premium per client and posts premium P/L to the ledger.</p>
      </Panel>
      <BtnBar center note={busy ? <span className="muted">Working…</span> : <MsgNote m={msg} />} btns={[
        { t: '&OK', on: run, primary: true, disabled: busy || !ex },
        { t: '&Roll Back', on: rb, danger: true, disabled: busy || !ex },
        { t: 'E&xit', on: close },
      ]} />
      {res?.perClient?.length > 0 && <div style={{ marginTop: 12 }}>
        <DataGrid cols={['Client', 'Net Premium P/L']} rows={res.perClient.map((r: any) => [r.PT_CODE, { n: r.premium, m: 1 }])}
          tot={['TOTAL', { n: res.perClient.reduce((a: number, r: any) => a + (+r.premium || 0), 0), m: 1 }]} />
      </div>}
    </Win>
  );
}

/* ---------------- Change Password ---------------- */
export function ChangePassword({ ctx }: { ctx: Ctx }) {
  const { close } = useWin();
  const [oldpw, setOld] = useState('');
  const [newpw, setNew] = useState('');
  const [conf, setConf] = useState('');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  async function go() {
    setMsg(null);
    if (newpw !== conf) { setMsg({ t: 'New password and confirmation do not match', bad: true }); return; }
    try { await api.changePw({ user: ctx.user, oldpw, newpw }); setMsg({ t: 'Password changed.' }); setOld(''); setNew(''); setConf(''); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  return (
    <Win title="Change Password" size="narrow">
      <Panel>
        <div className="fr" style={{ ['--lw' as any]: '170px' }}>
          <label>User</label><input className="ro" readOnly value={ctx.user} />
          <label>Current Password</label><input type="password" value={oldpw} onChange={e => setOld(e.target.value)} autoFocus />
          <label>New Password</label><input type="password" value={newpw} onChange={e => setNew(e.target.value)} />
          <label>Confirm New Password</label><input type="password" value={conf} onChange={e => setConf(e.target.value)} />
        </div>
      </Panel>
      <BtnBar note={msg && <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span>} btns={[{ t: '&OK', on: go, primary: true }, { t: 'E&xit', on: close }]} />
    </Win>
  );
}

/* ---------------- Utility / Data Maintenance ---------------- */
export function Utility({ ctx, action }: { ctx: Ctx; action: string }) {
  const { close } = useWin();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [dbCode, setDbCode] = useState('0300');
  const [scope, setScope] = useState(action.startsWith('remove') ? action.split(':')[1] : 'transaction');
  const [toYr, setToYr] = useState('2526');
  const base = action.split(':')[0];
  const META: Record<string, { title: string; sub: string; btn: string; danger?: boolean }> = {
    compress: { title: 'Compress Data Base', sub: 'Reclaim free space in the data file (VACUUM).', btn: '&OK' },
    recover: { title: 'Recover Data Base', sub: 'Run an integrity check on the data file and report problems.', btn: '&OK' },
    reposting: { title: 'Ledger Reposting', sub: 'Re-verify that ledger postings are intact and consistent.', btn: '&OK' },
    renumber: { title: 'Renumbering Voucher No.', sub: 'Resequence voucher numbers in a day book in date order.', btn: '&OK' },
    remove: { title: 'Remove Data', sub: 'Permanently delete transaction and/or account data for this year.', btn: '&Remove', danger: true },
    bf: { title: 'B/F Balances', sub: "Carry this year's closing balances into next year's opening balances.", btn: '&OK' },
  };
  const m = META[base] || { title: 'Utility', sub: '', btn: '&OK' };
  async function go() {
    setMsg(null); setBusy(true);
    try {
      const body: any = { co: ctx.co, yr: ctx.yr };
      if (base === 'renumber') body.db_code = dbCode;
      if (base === 'remove') { body.scope = scope; if (!confirm(`Permanently remove ${scope} data for ${ctx.co}/${ctx.yr}? This cannot be undone.`)) { setBusy(false); return; } }
      if (base === 'bf') body.toYr = toYr;
      const r = await api.util(base, body);
      setMsg(r.message ? { t: r.message } : r.ok != null ? { t: r.ok ? 'Integrity OK' : 'Problems: ' + (r.checks || []).join('; '), bad: !r.ok } : { t: 'Done.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  return (
    <Win title={m.title} size="narrow" sub={m.sub}>
      <Panel cap="Parameters">
        <div className="fr" style={{ ['--lw' as any]: '170px' }}>
          <label>Company / Year</label><input className="ro" readOnly value={`${ctx.co} / ${ctx.yr}`} />
          {base === 'renumber' && <><label>Day Book Code</label><input value={dbCode} onChange={e => setDbCode(e.target.value)} placeholder="e.g. 0300" /></>}
          {base === 'remove' && <><label>Remove</label><select value={scope} onChange={e => setScope(e.target.value)}>
            <option value="transaction">Transaction (Contract) Data</option><option value="account">Account Data</option><option value="all">All</option></select></>}
          {base === 'bf' && <><label>Target (next) Year Code</label><input value={toYr} onChange={e => setToYr(e.target.value)} placeholder="e.g. 2526" /></>}
        </div>
      </Panel>
      <BtnBar center note={(busy || msg) && <span className={msg?.bad ? 'err' : 'ok'}>{busy ? 'Working…' : msg?.t}</span>}
        btns={[{ t: m.btn, on: go, primary: !m.danger, danger: m.danger, disabled: busy }, { t: 'E&xit', on: close }]} />
    </Win>
  );
}

/* ---------------- Import Data ---------------- */
export function Import({ ctx, excnCode }: { ctx: Ctx; excnCode: string }) {
  const { close } = useWin();
  const [date, setDate] = useState(fyDate(ctx));
  const [csv, setCsv] = useState('');
  const [fname, setFname] = useState('');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  async function run() {
    setMsg(null);
    try { const r = await api.importBhav({ co: ctx.co, yr: ctx.yr, excn: excnCode, date, format: excnCode, csv }); setMsg({ t: `Parsed ${r.rows} rows · matched ${r.matched} contracts · imported ${r.imported} rates.` }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  function onFile(e: any) { const f = e.target.files[0]; if (!f) return; setFname(f.name); const r = new FileReader(); r.onload = () => setCsv(String(r.result)); r.readAsText(f); }
  return (
    <Win title={`Import Data From ${excnCode} Files`} sub="Load a daily bhavcopy CSV; close prices update the Rate Register for matching contracts.">
      <Panel cap="Parameters">
        <div className="fr" style={{ ['--lw' as any]: '120px' }}>
          <label>Rate Date</label><div className="fx"><input type="date" style={{ width: 160 }} value={date} onChange={e => setDate(e.target.value)} /><input className="name ro" readOnly value={dayName(date)} style={{ maxWidth: 140 }} /></div>
          <label>File Name</label><div className="fx"><input className="name ro" readOnly value={fname} placeholder="No file chosen" /><label className="sm" style={{ cursor: 'pointer' }}><input type="file" accept=".csv,text/csv,.txt" onChange={onFile} style={{ display: 'none' }} /><span className="key" style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 4, background: 'var(--f2)', color: '#fff' }}>Browse…</span></label></div>
        </div>
      </Panel>
      <Panel cap="…or paste CSV (header row: SYMBOL/CONTRACT, OPEN, HIGH, LOW, CLOSE/SETTLE_PR)">
        <textarea rows={8} value={csv} onChange={e => setCsv(e.target.value)} placeholder={'SYMBOL,OPEN,HIGH,LOW,CLOSE\nGOLD25FEB,71800,72200,71700,72050'} style={{ fontFamily: 'Consolas, monospace' }} />
      </Panel>
      <BtnBar note={msg && <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span>} btns={[{ t: '&Import', on: run, primary: true, disabled: !csv.trim() }, { t: 'E&xit', on: close }]} />
    </Win>
  );
}

/* ---------------- Data Base Management ---------------- */
export function Backup() {
  const { close } = useWin();
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  async function download() {
    setMsg(null); setBusy(true);
    try {
      const data = await api.backup();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `fmt-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.json`;
      a.click(); URL.revokeObjectURL(a.href);
      const rows = Object.values(data.tables as Record<string, any[]>).reduce((n, t) => n + t.length, 0);
      setMsg({ t: `Backup downloaded — ${rows} row(s).` });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  async function restore(f?: File) {
    if (!f) return;
    setMsg(null);
    try {
      const data = JSON.parse(await f.text());
      if (!data?.tables) throw new Error('Not a Sodabook backup file');
      if (!confirm(`Restore "${f.name}"?\n\nThis REPLACES all data on the server (every company and year) with the backup.`)) return;
      setBusy(true);
      await api.restore(data);
      setMsg({ t: 'Restore complete. Log in again to reload.' });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  }
  return (
    <Win title="Data Base Management" size="narrow" sub="All companies live in the Supabase Postgres database — backup / restore = one JSON file.">
      <Panel cap="Backup Data Base">
        <p className="muted" style={{ marginTop: 0 }}>Download a point-in-time copy of every table as a JSON file.</p>
        <button className="primary" disabled={busy} onClick={download}><Icon name="download" size={14} /> Download Backup (.json)</button>
      </Panel>
      <Panel cap="Restore Data Base">
        <p className="muted" style={{ marginTop: 0 }}>Replace all server data with a backup file made above.</p>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={e => { restore(e.target.files?.[0]); e.target.value = ''; }} />
      </Panel>
      <BtnBar note={msg && <span className={msg.bad ? 'err' : 'ok'}>{busy ? 'Working…' : msg.t}</span>} btns={[{ t: 'E&xit', on: close }]} />
    </Win>
  );
}

/* ---------------- Calculator (F12) ---------------- */
export function Calc() {
  const [v, setV] = useState('0');
  const press = (k: string) => {
    if (k === '=') { try { /* eslint-disable-next-line no-eval */ setV(String(eval(v.replace(/[^-+*/.0-9]/g, '')))); } catch { setV('Error'); } }
    else if (k === 'C') setV('0');
    else setV(v === '0' || v === 'Error' ? k : v + k);
  };
  return (
    <Win title="Calculator" size="narrow">
      <Panel style={{ width: 290, margin: '0 auto' }}>
        <div className="calc" style={{ width: '100%' }}>
          <input className="disp" value={v} readOnly />
          <div className="keys">
            {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '=', '+', 'C'].map(k =>
              <button key={k} className={k === '=' ? 'primary' : ''} onClick={() => press(k)}>{k}</button>)}
          </div>
        </div>
      </Panel>
    </Win>
  );
}

export function Planned({ label }: { label: string }) {
  return (
    <Win title={label} size="narrow">
      <Panel><p className="muted" style={{ textAlign: 'center', margin: 10 }}>This screen exists in the menu to mirror the original FMT structure.<br />Its data model is in place; the interactive form is planned for a later build.</p></Panel>
    </Win>
  );
}

/* ---------------- shared bits ---------------- */
function TwoSided({ leftTitle, leftGroups, leftTotalRaw, rightTitle, rightGroups, rightTotalRaw, balance }:
  { leftTitle: string; leftGroups: any[]; leftTotalRaw: number; rightTitle: string; rightGroups: any[]; rightTotalRaw: number;
    balance?: { label: string; amount: number; onLeft: boolean } }) {
  const leftGrand = leftTotalRaw + (balance?.onLeft ? balance.amount : 0);
  const rightGrand = rightTotalRaw + (balance && !balance.onLeft ? balance.amount : 0);
  const grand = Math.max(leftGrand, rightGrand);
  const Side = ({ title, groups, bal }: { title: string; groups: any[]; bal?: { label: string; amount: number } }) => (
    <table>
      <thead><tr><th>{title}</th><th className="num">Amount</th></tr></thead>
      <tbody>
        {groups.map((g, i) => <GroupBlock key={i} g={g} />)}
        {bal && <tr><td style={{ paddingLeft: 18 }}><b>{bal.label}</b></td><td className="num"><b>{money(bal.amount)}</b></td></tr>}
        <tr className="totrow"><td>TOTAL</td><td className="num">{money(grand)}</td></tr>
      </tbody>
    </table>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
      <Side title={leftTitle} groups={leftGroups} bal={balance?.onLeft ? balance : undefined} />
      <Side title={rightTitle} groups={rightGroups} bal={balance && !balance.onLeft ? balance : undefined} />
    </div>
  );
  function GroupBlock({ g }: { g: any }) {
    return (<>
      <tr><td colSpan={2} style={{ fontWeight: 700, paddingTop: 6 }}>{g.grName}</td></tr>
      {g.rows.map((r: any, i: number) => <tr key={i}><td style={{ paddingLeft: 18 }}>{r.name}</td><td className="num">{money(r.amount)}</td></tr>)}
      <tr><td style={{ paddingLeft: 10, fontStyle: 'italic' }}>{g.grName} total</td><td className="num" style={{ borderTop: '1px dashed #333' }}>{money(g.total)}</td></tr>
    </>);
  }
}

/* ---------------- NOP: trades of one position, Edit Item / Del. Item (as in FMT Pro) ---------------- */
function NopTrades({ ctx, excn, upto, pos, onClose, onChanged }: { ctx: Ctx; excn: string; upto: string; pos: any; onClose: () => void; onChanged: () => void }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<{ id: number; qty: string; rate: string } | null>(null);
  const [ask, setAsk] = useState<any>(null);
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.nopTrades({ co: ctx.co, yr: ctx.yr, excn, pt: pos.PT_CODE, cmd: pos.CMD_CODE || '', cont: pos.CONT_NO, upto })
    .then(setRows).catch((e: any) => setNote({ t: e.message, bad: true }));
  useEffect(() => { load(); }, []);
  // Esc closes the delete question / edit / this box first, not the report behind it
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); ask ? setAsk(null) : edit ? setEdit(null) : onClose(); } };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  }, [ask, edit, onClose]);
  const done = async (t: string) => { setNote({ t }); setEdit(null); await load(); onChanged(); };
  async function save() {
    if (!edit) return;
    setBusy(true);
    try { await api.nopEdit(edit.id, +edit.qty, +edit.rate); await done('Trade updated'); } catch (e: any) { setNote({ t: e.message, bad: true }); }
    setBusy(false);
  }
  async function del(r: any) {
    setAsk(null); setBusy(true);
    try { await api.nopDel(r.ID); await done('Trade deleted'); } catch (e: any) { setNote({ t: e.message, bad: true }); }
    setBusy(false);
  }
  const net = (rows || []).reduce((a, r) => a + (r.BUY_SELL === 'B' ? r.SL_QTY : -r.SL_QTY), 0);
  const side = (r: any) => r.SLIP_TYPE === 'C' ? 'Cut' : r.SLIP_TYPE === 'K' ? 'Opening' : r.SLIP_TYPE === 'D' ? 'Delivery' : r.BUY_SELL === 'B' ? 'Buy' : 'Sell';
  return (
    <Dialog title={`Position — ${pos.PT_CODE} ${pos.MEM_NAME || ''} · ${pos.CMD_CODE || ''} ${pos.CONT_NO}`} onClose={onClose} width={760}
      foot={<><span className="muted" style={{ marginRight: 'auto' }}>Net: <b className={cls(net)}>{net}</b> lots · {rows?.length ?? 0} trade(s)</span><button onClick={onClose}>Close</button></>}>
      {note && <div className={note.bad ? 'err' : 'ok'} style={{ marginBottom: 6 }}>{note.t}</div>}
      <div className="gwrap" style={{ maxHeight: '55vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Book</th><th>Sr</th><th>B/S</th><th className="num">Qty</th><th className="num">Rate</th><th>Against</th><th>Trade No</th><th></th></tr></thead>
          <tbody>
            {rows === null && <tr className="empty"><td colSpan={9}>Loading…</td></tr>}
            {rows?.length === 0 && <tr className="empty"><td colSpan={9}>No open trades left in this position</td></tr>}
            {rows?.map(r => {
              const ed = edit?.id === r.ID;
              return <tr key={r.ID}>
                <td>{ddmmyyyy(String(r.SLIP_DT).slice(0, 10))}</td><td>{r.DB_CODE}</td><td>{r.SR_NO > 5000 ? r.SR_NO - 5000 : r.SR_NO}</td>
                <td className={r.BUY_SELL === 'B' ? 'pos' : 'neg'}>{side(r)}</td>
                <td className="num">{ed ? <input className="num" style={{ width: 70 }} autoFocus value={edit!.qty} onChange={e => setEdit({ ...edit!, qty: e.target.value })} onKeyDown={e => e.key === 'Enter' && save()} /> : r.SL_QTY}</td>
                <td className="num">{ed ? <input className="num" style={{ width: 90 }} value={edit!.rate} onChange={e => setEdit({ ...edit!, rate: e.target.value })} onKeyDown={e => e.key === 'Enter' && save()} /> : money(r.SL_RATE)}</td>
                <td>{r.MEM_NO ? `${r.MEM_NO} ${r.otherName || ''}` : ''}</td><td>{r.TRADE_NO || ''}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{ed
                  ? <><button className="primary" disabled={busy} onClick={save}>Save</button> <button onClick={() => setEdit(null)}>Cancel</button></>
                  : <><button disabled={busy} onClick={() => setEdit({ id: r.ID, qty: String(r.SL_QTY), rate: String(r.SL_RATE) })}>Edit</button> <button className="danger" disabled={busy} onClick={() => setAsk(r)}>Delete</button></>}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>Edit or delete changes the whole trade line in its day book — both the seller and the buyer side — and brokerage is worked out again.</p>
      {ask && <MsgBox title="Delete Item" text={`Are you Sure to Delete ? ${side(ask)} ${ask.SL_QTY} @ ${money(ask.SL_RATE)} on ${ddmmyyyy(String(ask.SLIP_DT).slice(0, 10))}${ask.MEM_NO ? ' (against ' + ask.MEM_NO + ')' : ''}`}
        btns={[{ t: '&Yes', on: () => del(ask) }, { t: '&No', on: () => setAsk(null), def: true }]} />}
    </Dialog>
  );
}

/* ---------------- Users & Devices: who uses Sodabook, on how many devices; approve new accounts ---------------- */
export function UsersDevices({ ctx }: { ctx: Ctx }) {
  const { close } = useWin();
  const [users, setUsers] = useState<any[] | null>(null);
  const [devs, setDevs] = useState<any[]>([]);
  const [admin, setAdmin] = useState(true);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [ask, setAsk] = useState<{ text: string; on: () => void } | null>(null);
  async function load() {
    try { setDevs(await api.devices()); } catch (e: any) { setMsg({ t: e.message, bad: true }); }
    try { setUsers(await api.users()); setAdmin(true); } catch { setUsers([]); setAdmin(false); }
  }
  useEffect(() => { load(); }, []);
  const act = async (f: () => Promise<any>, t: string) => { try { await f(); setMsg({ t }); await load(); } catch (e: any) { setMsg({ t: e.message, bad: true }); } };
  const when = (s: string) => { if (!s) return '—'; const d = new Date(s.replace(' ', 'T') + 'Z'); return isNaN(+d) ? s : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const ago = (s: string) => { if (!s) return Infinity; return (Date.now() - +new Date(s.replace(' ', 'T') + 'Z')) / 60000; };
  const live = devs.filter(d => d.REVOKED !== 'Y');
  const online = live.filter(d => ago(d.LAST_SEEN) < 15).length;
  const today = live.filter(d => ago(d.LAST_SEEN) < 24 * 60).length;
  const pending = (users || []).filter(u => u.STATUS === 'P');
  const st = (s: string) => (s === 'A' ? 'Active' : s === 'P' ? 'Waiting approval' : 'Disabled');
  const kindIcon = (p: string) => (p === 'desktop' ? 'monitor' : 'phone');
  return (
    <Win title="Users & Devices" size="wide">
      <div className="ud-tiles">
        <div className="ud-tile"><b>{live.length}</b><span>Devices signed in</span></div>
        <div className="ud-tile"><b className="pos">{online}</b><span>Active now (15 min)</span></div>
        <div className="ud-tile"><b>{today}</b><span>Used in last 24 h</span></div>
        {admin && <div className="ud-tile"><b>{(users || []).filter(u => u.STATUS === 'A').length}</b><span>Active users</span></div>}
        {admin && <div className={'ud-tile' + (pending.length ? ' warn' : '')}><b>{pending.length}</b><span>New accounts waiting</span></div>}
      </div>
      {msg && <div className={msg.bad ? 'err' : 'ok'} style={{ margin: '0 0 8px' }}>{msg.t}</div>}

      {admin && <Panel cap="Users">
        <div className="gwrap" style={{ maxHeight: '34vh' }}>
          <table className="grid">
            <thead><tr><th>User Id</th><th>Name</th><th>Firm</th><th>Mobile / E-mail</th><th>Level</th><th>Status</th><th className="num">Devices</th><th>Last seen</th><th>Created</th><th></th></tr></thead>
            <tbody>
              {users === null && <tr className="empty"><td colSpan={10}>Loading…</td></tr>}
              {users?.map(u => <tr key={u.US_CODE}>
                <td><b>{u.US_CODE}</b></td><td>{u.US_NAME}</td><td>{u.FIRM_NAME || ''}</td><td>{[u.MOBILE, u.EMAIL].filter(Boolean).join(' · ')}</td>
                <td>{String(u.US_LEVEL) === '9' ? 'Admin (9)' : u.US_LEVEL}</td>
                <td className={u.STATUS === 'A' ? 'pos' : u.STATUS === 'P' ? 'warn' : 'neg'}>{st(u.STATUS)}</td>
                <td className="num">{u.devices}</td><td>{when(u.lastSeen)}</td><td>{u.CREATED_AT ? when(u.CREATED_AT) : ''}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{u.US_CODE !== ctx.user && <>
                  {u.STATUS !== 'A' && <button className="primary" onClick={() => act(() => api.setUser({ US_CODE: u.US_CODE, STATUS: 'A' }), `${u.US_CODE} can log in now`)}>{u.STATUS === 'P' ? 'Approve' : 'Enable'}</button>}
                  {u.STATUS === 'A' && <button className="danger" onClick={() => setAsk({ text: `Disable user ${u.US_CODE}? They cannot log in until enabled again.`, on: () => act(() => api.setUser({ US_CODE: u.US_CODE, STATUS: 'D' }), `${u.US_CODE} disabled`) })}>Disable</button>}
                  {u.STATUS === 'P' && <> <button className="danger" onClick={() => act(() => api.setUser({ US_CODE: u.US_CODE, STATUS: 'D' }), `${u.US_CODE} rejected`)}>Reject</button></>}
                  {u.STATUS === 'A' && <> <button title="Administrator level 9 can manage users and companies" onClick={() => act(() => api.setUser({ US_CODE: u.US_CODE, US_LEVEL: String(u.US_LEVEL) === '9' ? '1' : '9' }), 'Level changed')}>{String(u.US_LEVEL) === '9' ? 'Make user' : 'Make admin'}</button></>}
                </>}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </Panel>}

      <Panel cap={admin ? 'Devices (all users)' : 'Your devices'}>
        <div className="gwrap" style={{ maxHeight: '38vh' }}>
          <table className="grid">
            <thead><tr><th>Device</th>{admin && <th>User</th>}<th>Type</th><th>IP</th><th>First login</th><th>Last seen</th><th className="num">Logins</th><th>State</th><th></th></tr></thead>
            <tbody>
              {!devs.length && <tr className="empty"><td colSpan={9}>No devices yet — each login from now on is listed here.</td></tr>}
              {devs.map(d => {
                const on = d.REVOKED !== 'Y' && ago(d.LAST_SEEN) < 15;
                return <tr key={d.DEVICE_ID + d.US_CODE}>
                  <td><Icon name={kindIcon(d.PLATFORM)} size={14} /> {d.DEVICE_NAME || 'Unknown'}{d.current && <b className="pos"> (this device)</b>}</td>
                  {admin && <td>{d.US_CODE}{d.US_NAME && d.US_NAME !== d.US_CODE ? ' · ' + d.US_NAME : ''}</td>}
                  <td>{d.PLATFORM === 'app' ? 'Android app' : d.PLATFORM === 'mobile' ? 'Phone browser' : 'Computer'}</td>
                  <td>{d.IP_ADDR || ''}</td><td>{when(d.FIRST_SEEN)}</td><td>{when(d.LAST_SEEN)}</td><td className="num">{d.LOGINS}</td>
                  <td className={d.REVOKED === 'Y' ? 'neg' : on ? 'pos' : ''}>{d.REVOKED === 'Y' ? 'Signed out' : on ? 'Online' : 'Signed in'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {d.REVOKED !== 'Y' && !d.current && <button className="danger" onClick={() => setAsk({ text: `Sign out ${d.DEVICE_NAME || 'this device'} (${d.US_CODE})? It must log in again to use Sodabook.`, on: () => act(() => api.delDevice(d.DEVICE_ID + '|' + d.US_CODE), 'Device signed out') })}>Sign out</button>}
                    {d.REVOKED === 'Y' && <button onClick={() => act(() => api.delDevice(d.DEVICE_ID + '|' + d.US_CODE, true), 'Removed from list')}>Remove</button>}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <BtnBar note={<span className="muted">New users sign up from the login screen (“Create new account”) and wait here for approval.</span>}
        btns={[{ t: '&Refresh', on: load }, { t: 'E&xit', on: close }]} />
      {ask && <MsgBox title="Confirm" text={ask.text} btns={[{ t: '&Yes', on: () => { const f = ask.on; setAsk(null); f(); } }, { t: '&No', on: () => setAsk(null), def: true }]} />}
    </Win>
  );
}
