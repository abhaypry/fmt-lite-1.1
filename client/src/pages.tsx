import { useEffect, useState } from 'react';
import { api, Ctx } from './api';

const money = (n: any) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const cls = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

function useExcn() {
  const [ex, setEx] = useState<any[]>([]);
  useEffect(() => { api.master('EXCN_MAST').then(setEx).catch(() => {}); }, []);
  return ex;
}

/* ---------------- Dashboard ---------------- */
export function Dashboard({ ctx, company }: { ctx: Ctx; company: any }) {
  const [s, setS] = useState<any>(null);
  useEffect(() => { api.stats({ co: ctx.co, yr: ctx.yr }).then(setS).catch(() => {}); }, [ctx.co, ctx.yr]);
  const tiles = s ? [
    ['Clients', s.clients], ['Accounts', s.accounts], ['Contracts', s.contracts],
    ['Trades', s.trades], ['Open Trades', s.openTrades], ['Bills', s.bills],
  ] : [];
  return (
    <div>
      <h2 className="page">{company?.CO_NAME || 'Dashboard'}</h2>
      <p className="page-sub">Financial Year {ctx.yr} · FMT Lite 1.1 web edition</p>
      <div className="cards">
        {tiles.map(([l, n]) => <div className="stat" key={l as string}><div className="n">{n}</div><div className="l">{l}</div></div>)}
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <b>Getting started</b>
        <ol className="muted" style={{ lineHeight: 1.8 }}>
          <li>Set up <b>Masters</b> → Exchange, Commodity, Contract, Client, Account.</li>
          <li>Enter daily <b>Rate Register</b> or import a <b>Bhavcopy</b> under Import Data.</li>
          <li>Punch trades under <b>Transaction → Futur / Equity</b>.</li>
          <li>Run <b>Utility → Settlements → Close Settlement</b> to generate bills & ledger postings.</li>
          <li>View <b>Reports</b> → Net Open Position, Bill Summary, Ledger, Trial Balance.</li>
        </ol>
        {s && <div className="muted" style={{ fontSize: 11 }}>Data file: {s.dbFile}</div>}
      </div>
    </div>
  );
}

/* ---------------- Rate Register ---------------- */
export function RateRegister({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<any[]>([]);
  const [conts, setConts] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (!ex) return; setRows(await api.rates({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); if (ex) api.master('CONT_MAST', { co: ctx.co, excn: ex }).then(setConts); }, [ex, ctx.co, ctx.yr]);

  async function save() {
    setMsg('');
    if (!form.CONT_NO) { setMsg('Select a contract'); return; }
    const cont = conts.find(c => c.CONT_NO === form.CONT_NO);
    try {
      await api.saveRate({ CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, RATE_DATE: form.RATE_DATE,
        CMD_CODE: cont?.CMD_CODE, CONT_NO: form.CONT_NO,
        OP_RATE: +form.OP_RATE || 0, HG_RATE: +form.HG_RATE || 0, LW_RATE: +form.LW_RATE || 0,
        CL_RATE: +form.CL_RATE || 0, CG_RATE: +form.CG_RATE || 0, CUT_RATE: +form.CUT_RATE || 0, DEL_RATE: +form.DEL_RATE || 0 });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Rate Register</h2>
      <p className="page-sub">Daily open / high / low / close (settlement) rates per contract</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <button className="primary" onClick={() => setForm({ RATE_DATE: date })}>+ Add Rate</button>
        <button onClick={load}>Refresh</button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Contract</th><th>Name</th><th className="num">Open</th><th className="num">High</th><th className="num">Low</th><th className="num">Close</th><th className="num">Cut</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.RATE_DATE}</td><td>{r.CONT_NO}</td><td>{r.CONT_NAME}</td>
              <td className="num">{money(r.OP_RATE)}</td><td className="num">{money(r.HG_RATE)}</td>
              <td className="num">{money(r.LW_RATE)}</td><td className="num">{money(r.CL_RATE)}</td><td className="num">{money(r.CUT_RATE)}</td>
              <td><button className="sm danger" onClick={async () => { await api.delRate(r.ID); load(); }}>Del</button></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={9} className="muted">No rates. Add manually or import a bhavcopy.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title="Rate Entry" onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.RATE_DATE} onChange={e => setForm({ ...form, RATE_DATE: e.target.value })} /></F>
          <F label="Contract"><select value={form.CONT_NO || ''} onChange={e => setForm({ ...form, CONT_NO: e.target.value })}>
            <option value="">— select —</option>{conts.map(c => <option key={c.CONT_NO} value={c.CONT_NO}>{c.CONT_NO} — {c.CONT_NAME}</option>)}</select></F>
          {['OP_RATE', 'HG_RATE', 'LW_RATE', 'CL_RATE', 'CUT_RATE', 'DEL_RATE'].map(k =>
            <F key={k} label={k.replace('_RATE', '')}><input type="number" value={form[k] || ''} onChange={e => setForm({ ...form, [k]: e.target.value })} /></F>)}
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Trades / Opening ---------------- */
export function Trades({ ctx, segment, opening }: { ctx: Ctx; segment?: string; opening?: boolean }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [conts, setConts] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { setRows(await api.trades({ co: ctx.co, yr: ctx.yr, excn: ex, type: opening ? 'O' : 'T' })); }
  useEffect(() => { if (ex) { load(); api.master('CONT_MAST', { co: ctx.co, excn: ex }).then(setConts); } api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr]);

  function pickContract(cno: string) {
    const c = conts.find(x => x.CONT_NO === cno);
    setForm((f: any) => ({ ...f, CONT_NO: cno, TRN_RATE: opening && !f.TRN_RATE && c ? c.Base_Price : f.TRN_RATE }));
  }
  async function save() {
    setMsg('');
    if (!form.PT_CODE || !form.CONT_NO || !form.TRN_QTY || !form.TRN_RATE) { setMsg('Client, contract, qty and rate required'); return; }
    const cont = conts.find(c => c.CONT_NO === form.CONT_NO);
    try {
      await api.saveTrade({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, TRN_DATE: form.TRN_DATE,
        CMD_CODE: cont?.CMD_CODE, CONT_NO: form.CONT_NO, PT_CODE: form.PT_CODE, TRN_SIGN: form.TRN_SIGN,
        TRN_QTY: +form.TRN_QTY, TRN_RATE: +form.TRN_RATE, TRN_TYPE: opening ? 'O' : (form.TRN_TYPE || 'R'), STL_DATE: form.STL_DATE || form.TRN_DATE,
        TRN_NO: form.TRN_NO, SEGMENT: segment || 'FUT', DB_CODE: opening ? '1350' : undefined });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">{opening ? 'Opening Transaction' : (segment === 'EQ' ? 'Equity' : 'Futures') + ' Transaction'}</h2>
      <p className="page-sub">{opening
        ? 'Brought-forward (B/F) open positions carried in at the opening / carry rate — feed settlement like live positions.'
        : 'Client buy / sell trade entry (feeds settlement & net open position)'}</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <button className="primary" onClick={() => setForm({ TRN_DATE: today(), TRN_SIGN: 'B', TRN_TYPE: 'R' })}>+ {opening ? 'Opening Position' : 'New Trade'}</button>
        <button onClick={load}>Refresh</button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Client</th><th>Contract</th><th>B/S</th><th>Type</th><th className="num">Qty</th><th className="num">Rate</th><th>Settled</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.TRN_DATE}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.CONT_NO}</td>
              <td><span className={'badge ' + (r.TRN_SIGN === 'B' ? 'b' : 's')}>{r.TRN_SIGN === 'B' ? 'BUY' : 'SELL'}</span></td>
              <td>{{ R: 'Regular', D: 'Delivery', C: 'Cut', O: 'Opening' }[r.TRN_TYPE] || r.TRN_TYPE}</td>
              <td className="num">{r.TRN_QTY}</td><td className="num">{money(r.TRN_RATE)}</td>
              <td>{r.MOVED === 'Y' ? '✔' : ''}</td>
              <td>{r.MOVED !== 'Y' && <><button className="sm" onClick={() => setForm({ ...r })}>Edit</button>{' '}
                <button className="sm danger" onClick={async () => { try { await api.delTrade(r.ID); load(); } catch (e: any) { alert(e.message); } }}>Del</button></>}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={9} className="muted">No trades yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title={opening ? 'Opening Position (B/F)' : 'Trade Entry'} onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.TRN_DATE} onChange={e => setForm({ ...form, TRN_DATE: e.target.value })} /></F>
          <F label="Client"><select value={form.PT_CODE || ''} onChange={e => setForm({ ...form, PT_CODE: e.target.value })}>
            <option value="">— select —</option>{mems.map(m => <option key={m.MEM_CODE} value={m.MEM_CODE}>{m.MEM_CODE} — {m.MEM_NAME}</option>)}</select></F>
          <F label="Contract"><select value={form.CONT_NO || ''} onChange={e => pickContract(e.target.value)}>
            <option value="">— select —</option>{conts.map(c => <option key={c.CONT_NO} value={c.CONT_NO}>{c.CONT_NO}</option>)}</select></F>
          <F label={opening ? 'Long / Short' : 'Buy / Sell'}><select value={form.TRN_SIGN} onChange={e => setForm({ ...form, TRN_SIGN: e.target.value })}><option value="B">{opening ? 'Long (Buy B/F)' : 'Buy'}</option><option value="S">{opening ? 'Short (Sell B/F)' : 'Sell'}</option></select></F>
          <F label="Qty (lots)"><input type="number" value={form.TRN_QTY || ''} onChange={e => setForm({ ...form, TRN_QTY: e.target.value })} /></F>
          <F label={opening ? 'Opening / Carry Rate' : 'Rate'}><input type="number" value={form.TRN_RATE || ''} onChange={e => setForm({ ...form, TRN_RATE: e.target.value })} /></F>
          {!opening && <F label="Type"><select value={form.TRN_TYPE} onChange={e => setForm({ ...form, TRN_TYPE: e.target.value })}><option value="R">Regular</option><option value="D">Delivery</option><option value="C">Cut</option></select></F>}
          <F label={opening ? 'Ref No' : 'Trade No'}><input value={form.TRN_NO || ''} onChange={e => setForm({ ...form, TRN_NO: e.target.value })} /></F>
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Delivery / Cut (act on open positions) ---------------- */
export function PositionAction({ ctx, mode }: { ctx: Ctx; mode: 'C' | 'D' }) {
  const isCut = mode === 'C';
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<any[]>([]);
  const [act, setAct] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) { setRows(await api.positions({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date })); } }
  useEffect(() => { load(); }, [ex, ctx.co, ctx.yr, date]);

  function openAct(r: any) {
    const defRate = isCut ? (r.cutRate || r.clRate) : (r.delRate || r.clRate);
    setMsg('');
    setAct({ ...r, qty: Math.abs(r.netLots), rate: defRate || '' });
  }
  async function exec() {
    setMsg('');
    if (!act.rate) { setMsg(`Enter ${isCut ? 'cut' : 'delivery'} rate`); return; }
    try {
      const r = await api.closePosition({ co: ctx.co, yr: ctx.yr, excn: ex, date, cont: act.CONT_NO, cmd: act.CMD_CODE,
        pt: act.PT_CODE, qty: +act.qty, rate: +act.rate, type: mode });
      setAct(null);
      setNote(`${isCut ? 'Cut' : 'Delivery'} done — ${r.closed} lot(s) ${r.side === 'S' ? 'sold' : 'bought'} to close; ${Math.abs(r.remaining)} lot(s) remaining.`);
      load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">{isCut ? 'Cut Transaction' : 'Delivery Transaction'}</h2>
      <p className="page-sub">{isCut
        ? 'Square off open positions at the cut rate before expiry — posts an offsetting entry (type C).'
        : 'Mark open positions for physical delivery at the delivery rate — posts an offsetting entry (type D).'}</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <div className="f"><label>As on</label><input type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
        <button onClick={load}>Refresh</button>
      </div>
      {note && <div className="ok">{note}</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Client</th><th>Contract</th><th className="num">Net Lots</th><th>Side</th>
            <th className="num">{isCut ? 'Cut Rate' : 'Delivery Rate'}</th><th className="num">Close Rate</th><th></th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={i}>
              <td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.CONT_NO}</td>
              <td className={'num ' + cls(r.netLots)}>{r.netLots}</td>
              <td><span className={'badge ' + (r.netLots > 0 ? 'b' : 's')}>{r.netLots > 0 ? 'LONG' : 'SHORT'}</span></td>
              <td className="num">{money(isCut ? r.cutRate : r.delRate)}</td><td className="num">{money(r.clRate)}</td>
              <td><button className="sm primary" onClick={() => openAct(r)}>{isCut ? 'Cut' : 'Deliver'}</button></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={7} className="muted">No open positions for this exchange/date.</td></tr>}
          </tbody>
        </table>
      </div>
      {act && <Modal title={`${isCut ? 'Cut' : 'Delivery'} — ${act.PT_CODE} ${act.CONT_NO}`} onClose={() => setAct(null)} onSave={exec} msg={msg}>
        <p className="muted">Open position: <b className={cls(act.netLots)}>{act.netLots} lot(s) {act.netLots > 0 ? 'LONG' : 'SHORT'}</b>.
          Closing posts a {act.netLots > 0 ? 'SELL' : 'BUY'} entry (type {mode}).</p>
        <div className="form-grid">
          <F label="Qty (lots) to close"><input type="number" value={act.qty} onChange={e => setAct({ ...act, qty: e.target.value })} /></F>
          <F label={isCut ? 'Cut Rate' : 'Delivery Rate'}><input type="number" value={act.rate} onChange={e => setAct({ ...act, rate: e.target.value })} /></F>
        </div>
      </Modal>}
    </div>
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
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.options({ co: ctx.co, yr: ctx.yr, excn: ex, segment: seg })); }
  useEffect(() => { if (ex) { load(); api.master('CONT_MAST', { co: ctx.co, excn: ex }).then(setConts); } api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr, seg]);

  async function save() {
    setMsg('');
    if (!form.PT_CODE || !form.CONT_NO || !form.STRIKE || !form.OP_QTY || form.OP_PREM === '') { setMsg('Client, contract, strike, qty and premium required'); return; }
    const cont = conts.find(c => c.CONT_NO === form.CONT_NO);
    try {
      await api.saveOption({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, TRN_DATE: form.TRN_DATE,
        CMD_CODE: cont?.CMD_CODE, CONT_NO: form.CONT_NO, STRIKE: +form.STRIKE, OPT_TYPE: form.OPT_TYPE,
        PT_CODE: form.PT_CODE, OP_SIGN: form.OP_SIGN, OP_QTY: +form.OP_QTY, OP_PREM: +form.OP_PREM,
        OP_RATE: +form.OP_RATE || 0, OP_CUTDT: form.OP_CUTDT, STL_DATE: form.STL_DATE || form.TRN_DATE, TRN_NO: form.TRN_NO, SEGMENT: seg });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  const premVal = (r: any) => r.OP_QTY * r.OP_PREM;
  return (
    <div>
      <h2 className="page">{seg === 'SOPT' ? 'Stock' : 'Commodity'} Option Transaction</h2>
      <p className="page-sub">CALL / PUT option entry — strike &amp; premium (feeds Option List / Diary)</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <button className="primary" onClick={() => setForm({ TRN_DATE: today(), OP_SIGN: 'B', OPT_TYPE: 'CE' })}>+ New Option</button>
        <button onClick={load}>Refresh</button>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Client</th><th>Contract</th><th className="num">Strike</th><th>C/P</th><th>B/S</th><th className="num">Lots</th><th className="num">Premium</th><th className="num">Prem Value</th><th>Settled</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.TRN_DATE}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.CONT_NO}</td>
              <td className="num">{money(r.STRIKE)}</td><td>{r.OPT_TYPE}</td>
              <td><span className={'badge ' + (r.OP_SIGN === 'B' ? 'b' : 's')}>{r.OP_SIGN === 'B' ? 'BUY' : 'SELL'}</span></td>
              <td className="num">{r.OP_QTY}</td><td className="num">{money(r.OP_PREM)}</td><td className="num">{money(premVal(r))}</td>
              <td>{r.MOVED === 'Y' ? '✔' : ''}</td>
              <td>{r.MOVED !== 'Y' && <><button className="sm" onClick={() => setForm({ ...r })}>Edit</button>{' '}
                <button className="sm danger" onClick={async () => { try { await api.delOption(r.ID); load(); } catch (e: any) { alert(e.message); } }}>Del</button></>}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={11} className="muted">No option trades yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title="Option Entry" onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.TRN_DATE} onChange={e => setForm({ ...form, TRN_DATE: e.target.value })} /></F>
          <F label="Client"><select value={form.PT_CODE || ''} onChange={e => setForm({ ...form, PT_CODE: e.target.value })}>
            <option value="">— select —</option>{mems.map(m => <option key={m.MEM_CODE} value={m.MEM_CODE}>{m.MEM_CODE} — {m.MEM_NAME}</option>)}</select></F>
          <F label="Contract (underlying)"><select value={form.CONT_NO || ''} onChange={e => setForm({ ...form, CONT_NO: e.target.value })}>
            <option value="">— select —</option>{conts.map(c => <option key={c.CONT_NO} value={c.CONT_NO}>{c.CONT_NO}</option>)}</select></F>
          <F label="Strike Price"><input type="number" value={form.STRIKE || ''} onChange={e => setForm({ ...form, STRIKE: e.target.value })} /></F>
          <F label="Option Type"><select value={form.OPT_TYPE} onChange={e => setForm({ ...form, OPT_TYPE: e.target.value })}><option value="CE">CE (Call)</option><option value="PE">PE (Put)</option></select></F>
          <F label="Buy / Sell"><select value={form.OP_SIGN} onChange={e => setForm({ ...form, OP_SIGN: e.target.value })}><option value="B">Buy</option><option value="S">Sell</option></select></F>
          <F label="Qty (lots)"><input type="number" value={form.OP_QTY || ''} onChange={e => setForm({ ...form, OP_QTY: e.target.value })} /></F>
          <F label="Premium / unit"><input type="number" value={form.OP_PREM ?? ''} onChange={e => setForm({ ...form, OP_PREM: e.target.value })} /></F>
          <F label="Underlying Rate"><input type="number" value={form.OP_RATE || ''} onChange={e => setForm({ ...form, OP_RATE: e.target.value })} /></F>
          <F label="Cut-off Date"><input type="date" value={form.OP_CUTDT || ''} onChange={e => setForm({ ...form, OP_CUTDT: e.target.value })} /></F>
          <F label="Trade No"><input value={form.TRN_NO || ''} onChange={e => setForm({ ...form, TRN_NO: e.target.value })} /></F>
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Equity Demat transaction ---------------- */
export function Demat({ ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [scrips, setScrips] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  async function load() { setRows(await api.demat({ co: ctx.co, yr: ctx.yr })); }
  useEffect(() => { load(); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); api.master('EQSC_MAST', { co: ctx.co }).then(setScrips); }, [ctx.co, ctx.yr]);
  async function save() {
    setMsg('');
    if (!form.PT_CODE || !form.SC_CODE || !form.QTY) { setMsg('Client, scrip and qty required'); return; }
    try {
      await api.saveDemat({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: 'NSEEQ', DMAT_DATE: form.DMAT_DATE, PT_CODE: form.PT_CODE,
        SC_CODE: form.SC_CODE, DRCR: form.DRCR, QTY: form.QTY, RATE: form.RATE, DP_ID: form.DP_ID, SETTLE_NO: form.SETTLE_NO, REMARK: form.REMARK });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Equity Demat Transaction</h2>
      <p className="page-sub">Share receipt (credit) / delivery (debit) into client demat accounts</p>
      <div className="toolbar">
        <button className="primary" onClick={() => setForm({ DMAT_DATE: today(), DRCR: 'R' })}>+ Demat Entry</button>
        <button onClick={load}>Refresh</button>
      </div>
      {msg && <div className="err">{msg}</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Client</th><th>Scrip</th><th>ISIN</th><th>Type</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Value</th><th>DP ID</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.DMAT_DATE}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td><td>{r.SC_CODE}</td><td>{r.ISIN}</td>
              <td><span className={'badge ' + (r.DRCR === 'R' ? 'b' : 's')}>{r.DRCR === 'R' ? 'RECEIVE' : 'DELIVER'}</span></td>
              <td className="num">{r.QTY}</td><td className="num">{money(r.RATE)}</td><td className="num">{money(r.QTY * r.RATE)}</td><td>{r.DP_ID}</td>
              <td><button className="sm" onClick={() => setForm({ ...r })}>Edit</button>{' '}
                <button className="sm danger" onClick={async () => { await api.delDemat(r.ID); load(); }}>Del</button></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={10} className="muted">No demat transactions.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title="Demat Entry" onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.DMAT_DATE} onChange={e => setForm({ ...form, DMAT_DATE: e.target.value })} /></F>
          <F label="Client"><select value={form.PT_CODE || ''} onChange={e => setForm({ ...form, PT_CODE: e.target.value })}>
            <option value="">— select —</option>{mems.map(m => <option key={m.MEM_CODE} value={m.MEM_CODE}>{m.MEM_CODE} — {m.MEM_NAME}</option>)}</select></F>
          <F label="Scrip"><select value={form.SC_CODE || ''} onChange={e => setForm({ ...form, SC_CODE: e.target.value })}>
            <option value="">— select —</option>{scrips.map(s => <option key={s.SC_CODE} value={s.SC_CODE}>{s.SC_CODE} — {s.SC_NAME}</option>)}</select></F>
          <F label="Type"><select value={form.DRCR} onChange={e => setForm({ ...form, DRCR: e.target.value })}><option value="R">Receive (Credit)</option><option value="D">Deliver (Debit)</option></select></F>
          <F label="Quantity"><input type="number" value={form.QTY || ''} onChange={e => setForm({ ...form, QTY: e.target.value })} /></F>
          <F label="Rate"><input type="number" value={form.RATE || ''} onChange={e => setForm({ ...form, RATE: e.target.value })} /></F>
          <F label="DP ID"><input value={form.DP_ID || ''} onChange={e => setForm({ ...form, DP_ID: e.target.value })} /></F>
          <F label="Settlement No"><input value={form.SETTLE_NO || ''} onChange={e => setForm({ ...form, SETTLE_NO: e.target.value })} /></F>
          <F label="Remark"><input value={form.REMARK || ''} onChange={e => setForm({ ...form, REMARK: e.target.value })} /></F>
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Margin data entry ---------------- */
export function Margins({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.margins({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr]);
  async function save() {
    setMsg('');
    if (!form.PT_CODE || !form.MRGN_DATE) { setMsg('Client and date required'); return; }
    try {
      await api.saveMargin({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, MRGN_DATE: form.MRGN_DATE, PT_CODE: form.PT_CODE,
        REG_MRGN: form.REG_MRGN, SPL_MRGN: form.SPL_MRGN, TEN_MRGN: form.TEN_MRGN, DEL_MRGN: form.DEL_MRGN, MRGN_AMT: form.MRGN_AMT, NOP_VALUE: form.NOP_VALUE, REMARK: form.REMARK });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  const bal = (r: any) => (r.MRGN_AMT || 0) - (r.REQUIRED || 0);
  return (
    <div>
      <h2 className="page">Margin Data</h2>
      <p className="page-sub">Margin requirement (regular / special / tender / delivery) vs collected per client</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <button className="primary" onClick={() => setForm({ MRGN_DATE: today() })}>+ Margin Entry</button>
        <button onClick={load}>Refresh</button>
      </div>
      {msg && <div className="err">{msg}</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Client</th><th className="num">Regular</th><th className="num">Special</th><th className="num">Tender</th><th className="num">Delivery</th><th className="num">Required</th><th className="num">Collected</th><th className="num">Short/Excess</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.MRGN_DATE}</td><td>{r.PT_CODE} — {r.MEM_NAME}</td>
              <td className="num">{money(r.REG_MRGN)}</td><td className="num">{money(r.SPL_MRGN)}</td><td className="num">{money(r.TEN_MRGN)}</td><td className="num">{money(r.DEL_MRGN)}</td>
              <td className="num">{money(r.REQUIRED)}</td><td className="num">{money(r.MRGN_AMT)}</td>
              <td className={'num ' + cls(bal(r))}>{money(bal(r))}</td>
              <td><button className="sm" onClick={() => setForm({ ...r })}>Edit</button>{' '}
                <button className="sm danger" onClick={async () => { await api.delMargin(r.ID); load(); }}>Del</button></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={10} className="muted">No margin entries.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title="Margin Entry" onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.MRGN_DATE} onChange={e => setForm({ ...form, MRGN_DATE: e.target.value })} /></F>
          <F label="Client"><select value={form.PT_CODE || ''} onChange={e => setForm({ ...form, PT_CODE: e.target.value })}>
            <option value="">— select —</option>{mems.map(m => <option key={m.MEM_CODE} value={m.MEM_CODE}>{m.MEM_CODE} — {m.MEM_NAME}</option>)}</select></F>
          <F label="NOP Value (exposure)"><input type="number" value={form.NOP_VALUE || ''} onChange={e => setForm({ ...form, NOP_VALUE: e.target.value })} /></F>
          <F label="Regular Margin"><input type="number" value={form.REG_MRGN || ''} onChange={e => setForm({ ...form, REG_MRGN: e.target.value })} /></F>
          <F label="Special Margin"><input type="number" value={form.SPL_MRGN || ''} onChange={e => setForm({ ...form, SPL_MRGN: e.target.value })} /></F>
          <F label="Tender Margin"><input type="number" value={form.TEN_MRGN || ''} onChange={e => setForm({ ...form, TEN_MRGN: e.target.value })} /></F>
          <F label="Delivery Margin"><input type="number" value={form.DEL_MRGN || ''} onChange={e => setForm({ ...form, DEL_MRGN: e.target.value })} /></F>
          <F label="Margin Collected"><input type="number" value={form.MRGN_AMT || ''} onChange={e => setForm({ ...form, MRGN_AMT: e.target.value })} /></F>
          <F label="Remark"><input value={form.REMARK || ''} onChange={e => setForm({ ...form, REMARK: e.target.value })} /></F>
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Voucher entry ---------------- */
export function Voucher({ ctx, dbCode }: { ctx: Ctx; dbCode: string }) {
  const NAMES: Record<string, string> = { '0100': 'Cash Book', '0200': 'Bank Book', '0300': 'Journal Voucher', '0325': 'Rojmel', '0350': 'Clearing Entry' };
  const [accs, setAccs] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [date, setDate] = useState(today());
  const [descr, setDescr] = useState('');
  const [lines, setLines] = useState<any[]>([{ kind: 'account', code: '', dr: '', cr: '' }, { kind: 'account', code: '', dr: '', cr: '' }]);
  const [msg, setMsg] = useState('');
  useEffect(() => { api.master('ACCT_MAST', { co: ctx.co }).then(setAccs); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); load(); }, [dbCode, ctx.co, ctx.yr]);
  async function load() { setRows(await api.vouchers({ co: ctx.co, yr: ctx.yr, db_code: dbCode })); }
  const drTot = lines.reduce((a, l) => a + (+l.dr || 0), 0), crTot = lines.reduce((a, l) => a + (+l.cr || 0), 0);
  async function post() {
    setMsg('');
    const L = lines.filter(l => l.code && (+l.dr || +l.cr));
    if (L.length < 2) { setMsg('Enter at least two lines'); return; }
    try {
      await api.voucher({ co: ctx.co, yr: ctx.yr, db_code: dbCode, vch_type: NAMES[dbCode]?.slice(0, 3).toUpperCase(), vch_date: date, descr,
        lines: L.map(l => ({ ac_code: l.kind === 'account' ? l.code : null, memb_no: l.kind === 'member' ? l.code : null, dr: +l.dr || 0, cr: +l.cr || 0 })) });
      setLines([{ kind: 'account', code: '', dr: '', cr: '' }, { kind: 'account', code: '', dr: '', cr: '' }]); setDescr(''); load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">{NAMES[dbCode] || 'Voucher'}</h2>
      <p className="page-sub">Double-entry voucher · day book {dbCode}</p>
      <div className="card">
        <div className="toolbar">
          <F label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></F>
          <F label="Narration" ><input value={descr} onChange={e => setDescr(e.target.value)} placeholder="Being…" /></F>
        </div>
        <table className="grid">
          <thead><tr><th>Type</th><th>Account / Client</th><th className="num">Debit</th><th className="num">Credit</th><th></th></tr></thead>
          <tbody>
            {lines.map((l, i) => <tr key={i}>
              <td><select value={l.kind} onChange={e => upd(i, { kind: e.target.value, code: '' })}><option value="account">Account</option><option value="member">Client</option></select></td>
              <td><select value={l.code} onChange={e => upd(i, { code: e.target.value })}>
                <option value="">— select —</option>
                {(l.kind === 'account' ? accs.map(a => [a.AC_CODE, a.AC_NAME]) : mems.map(m => [m.MEM_CODE, m.MEM_NAME])).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}
              </select></td>
              <td><input type="number" value={l.dr} onChange={e => upd(i, { dr: e.target.value, cr: '' })} /></td>
              <td><input type="number" value={l.cr} onChange={e => upd(i, { cr: e.target.value, dr: '' })} /></td>
              <td><button className="sm danger" onClick={() => setLines(lines.filter((_, x) => x !== i))}>×</button></td>
            </tr>)}
            <tr className="totrow"><td colSpan={2}>Total</td><td className="num">{money(drTot)}</td><td className="num">{money(crTot)}</td><td></td></tr>
          </tbody>
        </table>
        {msg && <div className="err">{msg}</div>}
        <div className="right">
          <button onClick={() => setLines([...lines, { kind: 'account', code: '', dr: '', cr: '' }])}>+ Line</button>
          <button className="primary" disabled={Math.abs(drTot - crTot) > 0.005 || !drTot} onClick={post}>Post Voucher</button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '45vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Vch</th><th>Account/Client</th><th>Narration</th><th className="num">Dr</th><th className="num">Cr</th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}><td>{r.VCH_DT}</td><td>{r.VCH_NO}</td><td>{r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO}</td><td>{r.DESCR}</td><td className="num">{r.DR_AMT ? money(r.DR_AMT) : ''}</td><td className="num">{r.CR_AMT ? money(r.CR_AMT) : ''}</td></tr>)}
            {!rows.length && <tr><td colSpan={6} className="muted">No vouchers in this day book.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
  function upd(i: number, patch: any) { setLines(lines.map((l, x) => x === i ? { ...l, ...patch } : l)); }
}

/* ---------------- Settlement ---------------- */
export function Settlement({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(today());
  const [brokPerLot, setBrokPerLot] = useState('0');
  const [brokPct, setBrokPct] = useState('0.02');
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function run() {
    setMsg('');
    try { setResult(await api.settle({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date, brokPerLot: +brokPerLot || 0, brokPct: +brokPct || 0 })); }
    catch (e: any) { setMsg(e.message); }
  }
  async function rb() {
    if (!confirm('Roll back this settlement? Bills will be removed and trades reopened.')) return;
    try { const r = await api.rollback({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date }); setResult(null); setMsg(`Rolled back · ${r.reopened} bill(s) reversed`); }
    catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Close Settlement</h2>
      <p className="page-sub">Net open trades, compute brokerage + STT + SEBI + stamp + GST, generate bills &amp; ledger postings</p>
      <div className="card">
        <div className="toolbar">
          <F label="Exchange"><select value={ex} onChange={e => setEx(e.target.value)}>{excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></F>
          <F label="Settlement Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></F>
          <F label="Brokerage / lot (₹)"><input type="number" value={brokPerLot} onChange={e => setBrokPerLot(e.target.value)} /></F>
          <F label="Brokerage % of turnover"><input type="number" step="0.001" value={brokPct} onChange={e => setBrokPct(e.target.value)} /></F>
          <button className="primary" onClick={run}>Run Settlement</button>
          <button className="danger" onClick={rb}>Roll Back</button>
        </div>
        {msg && <div className="err">{msg}</div>}
        {result && <div className="ok">Settlement complete · {result.count} bill(s) generated. See Reports → Bill Summary.</div>}
      </div>
      {result?.bills?.length > 0 && <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="grid">
          <thead><tr><th>Bill</th><th>Client</th><th>Contract</th><th className="num">Buy</th><th className="num">Sell</th><th className="num">Net Qty</th><th className="num">Profit</th><th className="num">Brok</th><th className="num">STT</th><th className="num">Exch</th><th className="num">Stamp</th><th className="num">GST</th><th className="num">Net Amt</th></tr></thead>
          <tbody>{result.bills.map((b: any, i: number) => <tr key={i}>
            <td>{b.BILL_NO}</td><td>{b.PT_CODE}</td><td>{b.CONT_NO}</td><td className="num">{b.BUY_QTY}</td><td className="num">{b.SEL_QTY}</td>
            <td className={'num ' + cls(b.NET_QTY)}>{b.NET_QTY}</td><td className={'num ' + cls(b.PROFIT)}>{money(b.PROFIT)}</td>
            <td className="num">{money(b.BROKERAGE)}</td><td className="num">{money(b.STT)}</td><td className="num">{money(b.EXCH_CHG)}</td>
            <td className="num">{money(b.STAMP)}</td><td className="num">{money(b.SER_TAX)}</td><td className={'num ' + cls(b.NET_AMT)}>{money(b.NET_AMT)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
  );
}

/* ---------------- Reports ---------------- */
export function Reports({ ctx, kind, arg }: { ctx: Ctx; kind: string; arg?: string }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(today());
  const [data, setData] = useState<any>(null);
  const [mems, setMems] = useState<any[]>([]);
  const [key, setKey] = useState('');
  const [kkind, setKkind] = useState('member');
  const [rate, setRate] = useState('18');
  const [note, setNote] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [excn, ctx.co]);
  async function run() {
    try {
      if (kind === 'nop') setData(await api.nop({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'bill') setData(await api.bill({ co: ctx.co, yr: ctx.yr, excn: ex, date }));
      else if (kind === 'ledger') setData(await api.ledger({ co: ctx.co, yr: ctx.yr, key, kind: kkind }));
      else if (kind === 'trial') setData(await api.trial({ co: ctx.co, yr: ctx.yr }));
      else if (kind === 'pl') setData(await api.pl({ co: ctx.co, yr: ctx.yr }));
      else if (kind === 'bs') setData(await api.bs({ co: ctx.co, yr: ctx.yr }));
      else if (kind === 'optlist') setData(await api.optList({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'optdiary') setData(await api.optDiary({ co: ctx.co, yr: ctx.yr, excn: ex, pt: key }));
      else if (kind === 'margin') setData(await api.marginBal({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'margint') setData(await api.marginInt({ co: ctx.co, yr: ctx.yr, excn: ex, rate, upto: date }));
      else if (kind === 'demat') setData(await api.dematHold({ co: ctx.co, yr: ctx.yr, pt: key }));
      else if (kind === 'dtrlst') setData(await api.dtrlst({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'netclg') setData(await api.netclg({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'curpos') setData(await api.curpos({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'clgrpt') setData(await api.clgrpt({ co: ctx.co, yr: ctx.yr, excn: ex, date }));
      else if (kind === 'turnover') setData(await api.turnover({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'bkrrpt') setData(await api.bkrrpt({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'eqlist') setData(await api.eqlist({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'eqcur') setData(await api.eqcur({ co: ctx.co, yr: ctx.yr, excn: ex, upto: date }));
      else if (kind === 'mastbrok') setData(await api.mastbrok({ co: ctx.co }));
      else if (kind === 'trialdiff') setData(await api.trialdiff({ co: ctx.co, yr: ctx.yr }));
      else if (kind === 'missing') setData(await api.missing({ co: ctx.co, yr: ctx.yr }));
      else if (kind === 'dbook') setData(await api.dbook({ co: ctx.co, yr: ctx.yr, db_code: arg || '' }));
    } catch (e: any) { alert(e.message); }
  }
  useEffect(() => { setData(null); }, [kind, arg]);

  const dbookNames: Record<string, string> = { '0100': 'Cash Book', '0200': 'Bank Book', '0300': 'Journal Book', '0325': 'Rojmel' };
  const titles: Record<string, string> = { nop: 'Net Open Position (Oliya)', bill: 'Bill / Contract Note Summary', ledger: 'Ledger Report', trial: 'Trial Balance', pl: 'Profit & Loss Account', bs: 'Balance Sheet', optlist: 'Option List (Open Positions)', optdiary: 'Option Diary', margin: 'Client Margin Balance Report', margint: 'Interest on Margin', demat: 'Demat Holdings',
    dtrlst: 'Contract Book (Trade List)', netclg: 'Net Clearing Report (Net Valan)', curpos: 'Current Position & Margin', clgrpt: 'Clearing Report (Ankada)', turnover: 'Turn Over Report', bkrrpt: 'Brokerage Report', eqlist: 'Equity Transaction List', eqcur: 'Equity Current Position', mastbrok: 'Brokerage Master', trialdiff: 'Trial Balance Difference', missing: 'Find Master Missing', dbook: (dbookNames[arg || ''] || 'Day Book') + ' Report' };
  const needEx = ['nop', 'bill', 'optlist', 'optdiary', 'margin', 'margint', 'dtrlst', 'netclg', 'curpos', 'clgrpt', 'turnover', 'bkrrpt', 'eqlist', 'eqcur'].includes(kind);
  const needDate = ['nop', 'bill', 'optlist', 'margin', 'margint', 'dtrlst', 'netclg', 'curpos', 'clgrpt', 'turnover', 'bkrrpt', 'eqlist', 'eqcur'].includes(kind);
  return (
    <div>
      <h2 className="page">{titles[kind]}</h2>
      <div className="toolbar">
        {needEx && <F label="Exchange"><select value={ex} onChange={e => setEx(e.target.value)}>{excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></F>}
        {needDate && <F label={kind === 'bill' || kind === 'clgrpt' ? 'Settlement Date' : 'As on'}><input type="date" value={date} onChange={e => setDate(e.target.value)} /></F>}
        {(kind === 'ledger' || kind === 'optdiary' || kind === 'demat') && <>{kind === 'ledger' && <F label="Type"><select value={kkind} onChange={e => { setKkind(e.target.value); setKey(''); }}><option value="member">Client</option><option value="account">Account</option></select></F>}
          <F label={kind === 'ledger' ? 'Select' : 'Client (blank = all)'}><select value={key} onChange={e => setKey(e.target.value)}><option value="">{kind === 'ledger' ? '— select —' : '— all clients —'}</option>{(kind === 'ledger' && kkind === 'account' ? [] : mems.map(m => [m.MEM_CODE, m.MEM_NAME])).map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}</select></F></>}
        {kind === 'margint' && <F label="Interest Rate % p.a."><input type="number" step="0.01" value={rate} onChange={e => setRate(e.target.value)} /></F>}
        <button className="primary" onClick={() => { setNote(''); run(); }}>Show</button>
        {kind === 'margint' && <button onClick={async () => {
          if (!confirm(`Post margin interest @${rate}% upto ${date} to the ledger?`)) return;
          try { const r = await api.postMarginInt({ co: ctx.co, yr: ctx.yr, excn: ex, rate, upto: date }); setNote(`Posted interest for ${r.clients} client(s) · total ₹${r.total.toLocaleString('en-IN')}`); run(); }
          catch (e: any) { alert(e.message); }
        }}>Post to Ledger</button>}
        <button onClick={() => window.print()}>Print</button>
      </div>
      {note && <div className="ok">{note}</div>}

      {kind === 'nop' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Contract', 'Buy Lots', 'Sell Lots', 'Net Lots', 'Net Value']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CONT_NO, r.buyLots, r.selLots, { n: r.netLots }, { n: r.netVal, m: 1 }])} />}

      {kind === 'bill' && data?.tot && <>
        <Grid cols={['Bill', 'Client', 'Contract', 'Profit', 'Brokerage', 'STT', 'Exch', 'Stamp', 'GST', 'Net Amt']}
          rows={data.rows.map((r: any) => [r.BILL_NO, (r.PT_CODE + ' ' + (r.MEM_NAME || '')), r.CONT_NO, { n: r.PROFIT, m: 1 }, { n: r.BROKERAGE, m: 1 }, { n: r.STT, m: 1 }, { n: r.EXCH_CHG, m: 1 }, { n: r.STAMP, m: 1 }, { n: r.SER_TAX, m: 1 }, { n: r.NET_AMT, m: 1 }])}
          tot={['', '', 'TOTAL', { n: data.tot.profit, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.stt, m: 1 }, { n: data.tot.exch, m: 1 }, { n: data.tot.stamp, m: 1 }, { n: data.tot.serv, m: 1 }, { n: data.tot.net, m: 1 }]} />
        {!data.rows.length && <p className="muted">No bills for this date — run a settlement first.</p>}
      </>}

      {kind === 'ledger' && data?.lines && <>
        <p className="muted">Opening balance: <b>{money(data.openingBal)}</b></p>
        <Grid cols={['Date', 'Vch', 'Day Book', 'Narration', 'Debit', 'Credit', 'Balance']}
          rows={data.lines.map((r: any) => [r.VCH_DT, r.VCH_NO, r.DB_CODE, r.DESCR, { n: r.DR_AMT, m: 1 }, { n: r.CR_AMT, m: 1 }, { n: r.BAL, m: 1 }])} />
        <p>Closing balance: <b>{money(data.closingBal)}</b> {data.closingBal >= 0 ? 'Dr' : 'Cr'}</p>
      </>}

      {kind === 'trial' && data?.tot && <Grid cols={['Code', 'Account', 'Group', 'Debit', 'Credit']}
        rows={data.rows.map((r: any) => [r.AC_CODE, r.AC_NAME, r.GR_NAME, { n: r.DEBIT, m: 1 }, { n: r.CREDIT, m: 1 }])}
        tot={['', 'TOTAL', '', { n: data.tot.dr, m: 1 }, { n: data.tot.cr, m: 1 }]} />}

      {kind === 'pl' && data?.expenses && <TwoSided
        leftTitle="Expenses (Dr)" leftGroups={data.expenses} leftTotalRaw={data.totExp}
        rightTitle="Income (Cr)" rightGroups={data.incomes} rightTotalRaw={data.totInc}
        balance={{ label: data.net >= 0 ? 'Net Profit c/d' : 'Net Loss c/d', amount: Math.abs(data.net), onLeft: data.net >= 0 }} />}

      {kind === 'bs' && data?.assets && <TwoSided
        leftTitle="Liabilities" leftGroups={data.liabilities} leftTotalRaw={data.totLiab}
        rightTitle="Assets" rightGroups={data.assets} rightTotalRaw={data.totAssets} />}

      {kind === 'optlist' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Contract', 'Strike', 'C/P', 'Buy Lots', 'Sell Lots', 'Net Lots', 'Net Premium']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CONT_NO, { n: r.STRIKE, m: 1 }, r.OPT_TYPE, r.buyLots, r.selLots, { n: r.netLots }, { n: r.netPrem, m: 1 }])} />}

      {kind === 'optdiary' && Array.isArray(data) && <Grid cols={['Date', 'Client', 'Contract', 'Strike', 'C/P', 'B/S', 'Lots', 'Premium', 'Prem Value', 'Trade No']}
        rows={data.map((r: any) => [r.TRN_DATE, (r.PT_CODE + ' ' + (r.MEM_NAME || '')), r.CONT_NO, { n: r.STRIKE, m: 1 }, r.OPT_TYPE, r.OP_SIGN === 'B' ? 'BUY' : 'SELL', r.OP_QTY, { n: r.OP_PREM, m: 1 }, { n: r.premVal, m: 1 }, r.TRN_NO || ''])} />}

      {kind === 'margin' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'As On', 'Required', 'Collected', 'Shortfall', 'Excess', 'NOP Value']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.MRGN_DATE, { n: r.required, m: 1 }, { n: r.collected, m: 1 }, { n: r.shortfall, m: 1 }, { n: r.excess, m: 1 }, { n: r.NOP_VALUE, m: 1 }])} />}

      {kind === 'margint' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Product (Short×Days)', 'Peak Shortfall', 'Rate %', 'Interest']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.product, m: 1 }, { n: r.peakShortfall, m: 1 }, r.rate, { n: r.interest, m: 1 }])}
        tot={['', 'TOTAL', '', '', '', { n: data.reduce((a: number, r: any) => a + r.interest, 0), m: 1 }]} />}

      {kind === 'demat' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Scrip', 'ISIN', 'Received', 'Delivered', 'Net Holding', 'Avg Rate', 'Value']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.SC_CODE, r.ISIN, r.recQty, r.delQty, { n: r.netQty }, { n: r.avgRate, m: 1 }, { n: r.netQty * r.avgRate, m: 1 }])} />}

      {(kind === 'dtrlst' || kind === 'eqlist') && Array.isArray(data) && <Grid cols={['Date', 'Client', 'Contract', 'B/S', 'Type', 'Qty', 'Rate', 'Value', 'Settled']}
        rows={data.map((r: any) => [r.TRN_DATE, (r.PT_CODE + ' ' + (r.MEM_NAME || '')), r.CONT_NO, r.TRN_SIGN === 'B' ? 'BUY' : 'SELL', ({ R: 'Regular', D: 'Delivery', C: 'Cut', O: 'Opening' } as any)[r.TRN_TYPE] || r.TRN_TYPE, r.TRN_QTY, { n: r.TRN_RATE, m: 1 }, { n: r.value, m: 1 }, r.MOVED === 'Y' ? '✔' : ''])} />}

      {(kind === 'netclg' || kind === 'eqcur') && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Contract', 'Net Lots', 'Avg Rate', 'Close Rate', 'MTM P/L']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.CONT_NO, { n: r.netLots }, { n: r.avgRate, m: 1 }, { n: r.clRate, m: 1 }, { n: r.mtm, m: 1 }])} />}

      {kind === 'curpos' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Net Lots', 'Position Value', 'Margin Required', 'Collected', 'Shortfall', 'Excess']}
        rows={data.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.lots }, { n: r.posValue, m: 1 }, { n: r.required, m: 1 }, { n: r.collected, m: 1 }, { n: r.shortfall, m: 1 }, { n: r.excess, m: 1 }])} />}

      {kind === 'clgrpt' && data?.tot && <Grid cols={['Client', 'Name', 'Profit', 'Net MTM', 'Brokerage', 'Charges', 'Net Amount']}
        rows={data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.profit, m: 1 }, { n: r.netVal, m: 1 }, { n: r.brokerage, m: 1 }, { n: r.charges, m: 1 }, { n: r.netAmt, m: 1 }])}
        tot={['', 'TOTAL', { n: data.tot.profit, m: 1 }, { n: data.tot.netVal, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.charges, m: 1 }, { n: data.tot.netAmt, m: 1 }]} />}

      {kind === 'turnover' && data?.tot && <Grid cols={['Client', 'Name', 'Buy Turnover', 'Sell Turnover', 'Total Turnover']}
        rows={data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, { n: r.buyTO, m: 1 }, { n: r.selTO, m: 1 }, { n: r.totalTO, m: 1 }])}
        tot={['', 'TOTAL', { n: data.tot.buyTO, m: 1 }, { n: data.tot.selTO, m: 1 }, { n: data.tot.totalTO, m: 1 }]} />}

      {kind === 'bkrrpt' && data?.tot && <Grid cols={['Client', 'Name', 'Bills', 'Turnover', 'Brokerage', 'GST']}
        rows={data.rows.map((r: any) => [r.PT_CODE, r.MEM_NAME, r.bills, { n: r.turnover, m: 1 }, { n: r.brokerage, m: 1 }, { n: r.gst, m: 1 }])}
        tot={['', 'TOTAL', '', { n: data.tot.turnover, m: 1 }, { n: data.tot.brokerage, m: 1 }, { n: data.tot.gst, m: 1 }]} />}

      {kind === 'mastbrok' && Array.isArray(data) && <Grid cols={['Client', 'Name', 'Type', 'Type Name', 'Def Brok %', 'Rec Int %', 'Pay Int %']}
        rows={data.map((r: any) => [r.MEM_CODE, r.MEM_NAME, r.MEM_TYPE, r.CT_NAME || '', { n: r.BROK_RATE, m: 1 }, { n: r.REC_INT, m: 1 }, { n: r.PAY_INT, m: 1 }])} />}

      {kind === 'trialdiff' && data && 'difference' in data && <div className="card">
        <table className="grid"><tbody>
          <tr><td>Total Debit</td><td className="num">{money(data.dr)}</td></tr>
          <tr><td>Total Credit</td><td className="num">{money(data.cr)}</td></tr>
          <tr className="totrow"><td>Difference (Dr − Cr)</td><td className={'num ' + cls(data.difference)}>{money(data.difference)}</td></tr>
        </tbody></table>
        <p className="muted">{Math.abs(data.difference) < 0.005 ? '✔ Trial balance ties — books are balanced.' : '⚠ Books are out of balance by the amount above.'}</p>
      </div>}

      {kind === 'missing' && data && 'acctNoGroup' in data && <div className="card">
        <b>Accounts without a valid group</b>
        <ul>{data.acctNoGroup.length ? data.acctNoGroup.map((a: any) => <li key={a.AC_CODE}>{a.AC_CODE} — {a.AC_NAME}</li>) : <li className="muted">None</li>}</ul>
        <b>Trades referencing a missing client</b>
        <ul>{data.tradeNoClient.length ? data.tradeNoClient.map((c: string) => <li key={c}>{c}</li>) : <li className="muted">None</li>}</ul>
        <b>Ledger lines referencing a missing account</b>
        <ul>{data.ledgerNoAcct.length ? data.ledgerNoAcct.map((c: string) => <li key={c}>{c}</li>) : <li className="muted">None</li>}</ul>
      </div>}

      {kind === 'dbook' && data?.tot && <>
        <Grid cols={['Date', 'Vch', 'Type', 'Account / Client', 'Narration', 'Debit', 'Credit']}
          rows={data.rows.map((r: any) => [r.VCH_DT, r.VCH_NO, r.VCH_TYPE, (r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO || ''), r.DESCR, { n: r.DR_AMT, m: 1 }, { n: r.CR_AMT, m: 1 }])}
          tot={['', '', '', '', 'TOTAL', { n: data.tot.dr, m: 1 }, { n: data.tot.cr, m: 1 }]} />
        {!data.rows.length && <p className="muted">No entries in this day book yet.</p>}
      </>}

      {!data && <p className="muted">Choose filters and click <b>Show</b>.</p>}
    </div>
  );
}

/* ---------------- Bank Data ---------------- */
export function BankData({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [accs, setAccs] = useState<any[]>([]);
  const [mems, setMems] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function load() { if (ex) setRows(await api.bankData({ co: ctx.co, yr: ctx.yr, excn: ex })); }
  useEffect(() => { load(); api.master('ACCT_MAST', { co: ctx.co }).then(setAccs); api.master('MEMB_MAST', { co: ctx.co }).then(setMems); }, [ex, ctx.co, ctx.yr]);
  async function save() {
    setMsg('');
    if (!form.TRAN_DATE || (!(+form.DR_AMT) && !(+form.CR_AMT))) { setMsg('Date and a debit or credit amount required'); return; }
    try {
      await api.saveBank({ ID: form.ID, CO_CODE: ctx.co, YR_CODE: ctx.yr, EXCN_CODE: ex, TRAN_DATE: form.TRAN_DATE, VCH_NO: form.VCH_NO,
        AC_CODE: form.AC_CODE, MEMB_NO: form.MEMB_NO, DR_AMT: +form.DR_AMT || 0, CR_AMT: +form.CR_AMT || 0, TRAN_DESC: form.TRAN_DESC, CLG_DATE: form.CLG_DATE, RECONCILED: form.RECONCILED || 'N' });
      setForm(null); load();
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Bank Data</h2>
      <p className="page-sub">Settlement-bank statement lines (pay-in / pay-out) for reconciliation per exchange</p>
      <div className="toolbar">
        <div className="f"><label>Exchange</label><select value={ex} onChange={e => setEx(e.target.value)}>
          {excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></div>
        <button className="primary" onClick={() => setForm({ TRAN_DATE: today(), RECONCILED: 'N' })}>+ Bank Entry</button>
        <button onClick={load}>Refresh</button>
      </div>
      {msg && <div className="err">{msg}</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr><th>Date</th><th>Vch</th><th>Account / Client</th><th>Narration</th><th className="num">Debit</th><th className="num">Credit</th><th>Clg Date</th><th>Recon</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.ID}>
              <td>{r.TRAN_DATE}</td><td>{r.VCH_NO}</td><td>{r.AC_NAME || r.MEM_NAME || r.AC_CODE || r.MEMB_NO}</td><td>{r.TRAN_DESC}</td>
              <td className="num">{r.DR_AMT ? money(r.DR_AMT) : ''}</td><td className="num">{r.CR_AMT ? money(r.CR_AMT) : ''}</td>
              <td>{r.CLG_DATE}</td><td>{r.RECONCILED === 'Y' ? '✔' : ''}</td>
              <td><button className="sm" onClick={() => setForm({ ...r })}>Edit</button>{' '}
                <button className="sm danger" onClick={async () => { await api.delBank(r.ID); load(); }}>Del</button></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={9} className="muted">No bank statement lines.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <Modal title="Bank Entry" onClose={() => setForm(null)} onSave={save} msg={msg}>
        <div className="form-grid c3">
          <F label="Date"><input type="date" value={form.TRAN_DATE} onChange={e => setForm({ ...form, TRAN_DATE: e.target.value })} /></F>
          <F label="Voucher No"><input value={form.VCH_NO || ''} onChange={e => setForm({ ...form, VCH_NO: e.target.value })} /></F>
          <F label="Account"><select value={form.AC_CODE || ''} onChange={e => setForm({ ...form, AC_CODE: e.target.value, MEMB_NO: '' })}>
            <option value="">— none —</option>{accs.map(a => <option key={a.AC_CODE} value={a.AC_CODE}>{a.AC_CODE} — {a.AC_NAME}</option>)}</select></F>
          <F label="…or Client"><select value={form.MEMB_NO || ''} onChange={e => setForm({ ...form, MEMB_NO: e.target.value, AC_CODE: '' })}>
            <option value="">— none —</option>{mems.map(m => <option key={m.MEM_CODE} value={m.MEM_CODE}>{m.MEM_CODE} — {m.MEM_NAME}</option>)}</select></F>
          <F label="Debit (pay-out)"><input type="number" value={form.DR_AMT || ''} onChange={e => setForm({ ...form, DR_AMT: e.target.value })} /></F>
          <F label="Credit (pay-in)"><input type="number" value={form.CR_AMT || ''} onChange={e => setForm({ ...form, CR_AMT: e.target.value })} /></F>
          <F label="Narration"><input value={form.TRAN_DESC || ''} onChange={e => setForm({ ...form, TRAN_DESC: e.target.value })} /></F>
          <F label="Clearing Date"><input type="date" value={form.CLG_DATE || ''} onChange={e => setForm({ ...form, CLG_DATE: e.target.value })} /></F>
          <F label="Reconciled"><select value={form.RECONCILED || 'N'} onChange={e => setForm({ ...form, RECONCILED: e.target.value })}><option value="N">No</option><option value="Y">Yes</option></select></F>
        </div>
      </Modal>}
    </div>
  );
}

/* ---------------- Option (Limit) Posting ---------------- */
export function OptionPosting({ ctx }: { ctx: Ctx }) {
  const excn = useExcn();
  const [ex, setEx] = useState('');
  const [date, setDate] = useState(today());
  const [res, setRes] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (excn.length && !ex) setEx(excn[0].EXCN_CODE); }, [excn]);
  async function run() { setMsg(''); try { setRes(await api.settleOptions({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date })); } catch (e: any) { setMsg(e.message); } }
  async function rb() {
    if (!confirm('Roll back option posting? Options will reopen and premium postings removed.')) return;
    try { await api.rollbackOptions({ co: ctx.co, yr: ctx.yr, excn: ex, stlDate: date }); setRes(null); setMsg('Option posting rolled back.'); } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Option (Limit) Posting</h2>
      <p className="page-sub">Settle open option trades up to a date — nets premium per client and posts the premium P/L to the ledger.</p>
      <div className="card">
        <div className="toolbar">
          <F label="Exchange"><select value={ex} onChange={e => setEx(e.target.value)}>{excn.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></F>
          <F label="Posting Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></F>
          <button className="primary" onClick={run}>Post Options</button>
          <button className="danger" onClick={rb}>Roll Back</button>
        </div>
        {msg && <div className="err">{msg}</div>}
        {res && <div className="ok">Posted {res.count} option group(s) across {res.clients} client(s).</div>}
      </div>
      {res?.perClient?.length > 0 && <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="grid"><thead><tr><th>Client</th><th className="num">Net Premium P/L</th></tr></thead>
          <tbody>{res.perClient.map((r: any, i: number) => <tr key={i}><td>{r.PT_CODE}</td><td className={'num ' + cls(r.premium)}>{money(r.premium)}</td></tr>)}</tbody></table>
      </div>}
    </div>
  );
}

/* ---------------- Change Password ---------------- */
export function ChangePassword({ ctx }: { ctx: Ctx }) {
  const [oldpw, setOld] = useState('');
  const [newpw, setNew] = useState('');
  const [conf, setConf] = useState('');
  const [msg, setMsg] = useState('');
  const [ok2, setOk2] = useState('');
  async function go() {
    setMsg(''); setOk2('');
    if (newpw !== conf) { setMsg('New password and confirmation do not match'); return; }
    try { await api.changePw({ user: ctx.user, oldpw, newpw }); setOk2('Password changed.'); setOld(''); setNew(''); setConf(''); }
    catch (e: any) { setMsg(e.message); }
  }
  return (
    <div>
      <h2 className="page">Change Password</h2>
      <p className="page-sub">Update the signed-in user's login password</p>
      <div className="card" style={{ maxWidth: 420 }}>
        <F label="Current Password"><input type="password" value={oldpw} onChange={e => setOld(e.target.value)} /></F>
        <F label="New Password"><input type="password" value={newpw} onChange={e => setNew(e.target.value)} /></F>
        <F label="Confirm New Password"><input type="password" value={conf} onChange={e => setConf(e.target.value)} /></F>
        {msg && <div className="err">{msg}</div>}
        {ok2 && <div className="ok">{ok2}</div>}
        <div className="right"><button className="primary" onClick={go}>Change Password</button></div>
      </div>
    </div>
  );
}

/* ---------------- Utility / Data Maintenance ---------------- */
export function Utility({ ctx, action }: { ctx: Ctx; action: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [dbCode, setDbCode] = useState('0300');
  const [scope, setScope] = useState(action.startsWith('remove') ? action.split(':')[1] : 'transaction');
  const [toYr, setToYr] = useState('2526');
  const base = action.split(':')[0];
  const META: Record<string, { title: string; sub: string; btn: string; danger?: boolean }> = {
    compress: { title: 'Compress Data Base', sub: 'Reclaim free space in the SQLite data file (VACUUM).', btn: 'Compress Now' },
    recover: { title: 'Recover Data Base', sub: 'Run an integrity check on the data file and report problems.', btn: 'Run Integrity Check' },
    reposting: { title: 'Ledger Reposting', sub: 'Re-verify ledger postings are intact and consistent.', btn: 'Verify Ledger' },
    renumber: { title: 'Renumbering Voucher No.', sub: 'Resequence voucher numbers in a day book in date order.', btn: 'Renumber' },
    remove: { title: 'Remove Data', sub: 'Permanently delete transaction and/or account data for this year.', btn: 'Remove Data', danger: true },
    bf: { title: 'B/F Balances', sub: 'Carry this year closing balances into the opening balances of the next year.', btn: 'Carry Forward' },
  };
  const m = META[base] || { title: 'Utility', sub: '', btn: 'Run' };
  async function go() {
    setMsg(''); setNote(''); setBusy(true);
    try {
      const body: any = { co: ctx.co, yr: ctx.yr };
      if (base === 'renumber') body.db_code = dbCode;
      if (base === 'remove') { body.scope = scope; if (!confirm(`Permanently remove ${scope} data for ${ctx.co}/${ctx.yr}? This cannot be undone.`)) { setBusy(false); return; } }
      if (base === 'bf') body.toYr = toYr;
      const r = await api.util(base, body);
      setNote(r.message || (r.ok != null ? (r.ok ? '✔ Integrity OK' : '⚠ Problems: ' + (r.checks || []).join('; ')) : 'Done.'));
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div>
      <h2 className="page">{m.title}</h2>
      <p className="page-sub">{m.sub}</p>
      <div className="card" style={{ maxWidth: 560 }}>
        {base === 'renumber' && <F label="Day Book Code"><input value={dbCode} onChange={e => setDbCode(e.target.value)} placeholder="e.g. 0300" /></F>}
        {base === 'remove' && <F label="Scope"><select value={scope} onChange={e => setScope(e.target.value)}>
          <option value="transaction">Transaction (Contract) Data</option><option value="account">Account Data</option><option value="all">All</option></select></F>}
        {base === 'bf' && <F label="Target (next) Year Code"><input value={toYr} onChange={e => setToYr(e.target.value)} placeholder="e.g. 2526" /></F>}
        {msg && <div className="err">{msg}</div>}
        {note && <div className="ok">{note}</div>}
        <div className="right"><button className={m.danger ? 'danger' : 'primary'} disabled={busy} onClick={go}>{busy ? 'Working…' : m.btn}</button></div>
      </div>
    </div>
  );
}

/* ---------------- Import Bhavcopy ---------------- */
export function Import({ ctx, excnCode }: { ctx: Ctx; excnCode: string }) {
  const [date, setDate] = useState(today());
  const [csv, setCsv] = useState('');
  const [res, setRes] = useState<any>(null);
  const [msg, setMsg] = useState('');
  async function run() {
    setMsg(''); setRes(null);
    try { setRes(await api.importBhav({ co: ctx.co, yr: ctx.yr, excn: excnCode, date, format: excnCode, csv })); }
    catch (e: any) { setMsg(e.message); }
  }
  function onFile(e: any) { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => setCsv(String(r.result)); r.readAsText(f); }
  return (
    <div>
      <h2 className="page">Import Bhavcopy — {excnCode}</h2>
      <p className="page-sub">Load a daily bhavcopy CSV; close prices update the Rate Register for matching contracts.</p>
      <div className="card">
        <div className="toolbar">
          <F label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></F>
          <F label="CSV file"><input type="file" accept=".csv,text/csv" onChange={onFile} /></F>
        </div>
        <label>…or paste CSV (header row required: SYMBOL/CONTRACT, OPEN, HIGH, LOW, CLOSE/SETTLE_PR)</label>
        <textarea rows={8} value={csv} onChange={e => setCsv(e.target.value)} placeholder="SYMBOL,OPEN,HIGH,LOW,CLOSE&#10;GOLD25FEB,71800,72200,71700,72050" />
        {msg && <div className="err">{msg}</div>}
        {res && <div className="ok">Parsed {res.rows} rows · matched {res.matched} contracts · imported {res.imported} rates.</div>}
        <div className="right"><button className="primary" disabled={!csv.trim()} onClick={run}>Import</button></div>
      </div>
    </div>
  );
}

/* ---------------- Backup ---------------- */
export function Backup() {
  return (
    <div>
      <h2 className="page">Database Management</h2>
      <p className="page-sub">The whole company lives in one SQLite file — backup / restore = copy that file (just like the original .mdb).</p>
      <div className="card">
        <b>Backup</b>
        <p className="muted">Download a point-in-time copy of the database file.</p>
        <a href="/api/backup"><button className="primary">⬇ Download Backup (.db)</button></a>
      </div>
      <div className="card">
        <b>Restore</b>
        <p className="muted">Stop the server, replace <code>server/data/fmt.db</code> with your backup file, then restart. (Guided in-app restore is planned.)</p>
      </div>
    </div>
  );
}

/* ---------------- Calculator ---------------- */
export function Calc() {
  const [v, setV] = useState('0');
  const press = (k: string) => {
    if (k === '=') { try { /* eslint-disable-next-line no-eval */ setV(String(eval(v.replace(/[^-+*/.0-9]/g, '')))); } catch { setV('Error'); } }
    else if (k === 'C') setV('0');
    else setV(v === '0' || v === 'Error' ? k : v + k);
  };
  return (
    <div>
      <h2 className="page">Calculator</h2>
      <div className="card" style={{ width: 260 }}>
        <input value={v} readOnly style={{ textAlign: 'right', fontSize: 22, marginBottom: 10 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
          {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '=', '+', 'C'].map(k =>
            <button key={k} className={k === '=' ? 'primary' : ''} onClick={() => press(k)}>{k}</button>)}
        </div>
      </div>
    </div>
  );
}

export function Planned({ label }: { label: string }) {
  return (
    <div>
      <h2 className="page">{label}</h2>
      <div className="planned-box">
        <div style={{ fontSize: 40 }}>🚧</div>
        <p>This screen exists in the menu to mirror the original FMT structure.<br />
          Its data model is in place; the interactive form is planned for a later build.</p>
      </div>
    </div>
  );
}

/* ---------------- shared bits ---------------- */
function F({ label, children }: { label: string; children: any }) { return <div className="f"><label>{label}</label>{children}</div>; }
function Modal({ title, children, onClose, onSave, msg }: any) {
  return (
    <div className="login-wrap" style={{ position: 'fixed', inset: 0, background: '#000a', zIndex: 50 }}>
      <div className="login-card" style={{ width: 620, maxHeight: '92vh', overflow: 'auto' }}>
        <div className="brand" style={{ fontSize: 18 }}>{title}</div><hr />
        {children}
        {msg && <div className="err">{msg}</div>}
        <div className="right"><button onClick={onClose}>Cancel</button><button className="primary" onClick={onSave}>Save</button></div>
      </div>
    </div>
  );
}
function TwoSided({ leftTitle, leftGroups, leftTotalRaw, rightTitle, rightGroups, rightTotalRaw, balance }:
  { leftTitle: string; leftGroups: any[]; leftTotalRaw: number; rightTitle: string; rightGroups: any[]; rightTotalRaw: number;
    balance?: { label: string; amount: number; onLeft: boolean } }) {
  const leftGrand = leftTotalRaw + (balance?.onLeft ? balance.amount : 0);
  const rightGrand = rightTotalRaw + (balance && !balance.onLeft ? balance.amount : 0);
  const grand = Math.max(leftGrand, rightGrand);
  const Side = ({ title, groups, bal }: { title: string; groups: any[]; bal?: { label: string; amount: number } }) => (
    <div className="card" style={{ padding: 0, overflow: 'auto' }}>
      <table className="grid">
        <thead><tr><th>{title}</th><th className="num">Amount</th></tr></thead>
        <tbody>
          {groups.map((g, i) => <GroupBlock key={i} g={g} />)}
          {bal && <tr><td style={{ paddingLeft: 18 }}><b>{bal.label}</b></td><td className="num"><b>{money(bal.amount)}</b></td></tr>}
          <tr className="totrow"><td>TOTAL</td><td className="num">{money(grand)}</td></tr>
        </tbody>
      </table>
    </div>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
      <Side title={leftTitle} groups={leftGroups} bal={balance?.onLeft ? balance : undefined} />
      <Side title={rightTitle} groups={rightGroups} bal={balance && !balance.onLeft ? balance : undefined} />
    </div>
  );
  function GroupBlock({ g }: { g: any }) {
    return (<>
      <tr><td colSpan={2} style={{ background: '#0b122088', fontWeight: 700 }}>{g.grName}</td></tr>
      {g.rows.map((r: any, i: number) => <tr key={i}><td style={{ paddingLeft: 18 }}>{r.name}</td><td className="num">{money(r.amount)}</td></tr>)}
      <tr><td style={{ paddingLeft: 10, color: 'var(--muted)' }}>— {g.grName} total</td><td className="num" style={{ color: 'var(--muted)' }}>{money(g.total)}</td></tr>
    </>);
  }
}

function Grid({ cols, rows, tot }: { cols: string[]; rows: any[][]; tot?: any[] }) {
  const cell = (c: any) => (c && typeof c === 'object' && 'n' in c) ? <td className={'num ' + cls(c.n)}>{money(c.n)}</td> : <td className={typeof c === 'number' ? 'num' : ''}>{String(c ?? '')}</td>;
  return (
    <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '68vh' }}>
      <table className="grid">
        <thead><tr>{cols.map(c => <th key={c} className={/qty|lot|value|debit|credit|profit|brok|stt|exch|stamp|gst|amt|bal/i.test(c) ? 'num' : ''}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <Cellish key={j} c={c} />)}</tr>)}
          {tot && <tr className="totrow">{tot.map((c, j) => <Cellish key={j} c={c} />)}</tr>}
          {!rows.length && <tr><td colSpan={cols.length} className="muted">No data.</td></tr>}
        </tbody>
      </table>
    </div>
  );
  function Cellish({ c }: { c: any }) { return cell(c); }
}
