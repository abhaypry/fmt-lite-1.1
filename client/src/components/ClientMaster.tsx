// Client Master, as in FMT Pro (MEMB_MAST + COMM_MAST):
//   head     : Client Code (F2), Client Name, Client Type (F2), Interest Rate
//              Receivable / Payable, Short Name, Reference, Remark
//   Brokerage: date-wise grid — Exchange, Instrument Type, Symbol, Bkrg. Cal. Opt,
//              Bkr. Cal. Method, Brokerage Rate, Rate/Per, Min. Brokerage
//   Contact  : contact person, address, phones … plus the statutory numbers
// Then Save / Cancel / Delete / eXit. Enter moves to the next field.
import { useEffect, useRef, useState } from 'react';
import { api, Ctx } from '../api';
import { CmdBar, Lookup, Panel, Win, inYear } from './fmt';

export const COM_OPTS: [string, string][] = [
  ['T', 'T - On Sell and Buy Both'], ['S', 'S - On Sells Only'], ['B', 'B - On Buy Only'],
  ['F', 'F - On First Transaction'], ['C', 'C - On Completion of Transaction'],
  ['I', 'I - Intraday (SameDay 1, NextDay 2)'], ['N', 'N - Intraday (SameDay 1.5, NextDay 2)'],
];
export const CAL_MTHDS: [string, string][] = [['P', 'P - On Amount'], ['Q', 'Q - On Quantity']];

const MEMB_FIELDS = ['MEM_CODE', 'MEM_NAME', 'MEM_TYPE', 'REC_INT', 'PAY_INT', 'SORT_NAME', 'REF', 'MAP_REMARK', 'MEM_DATE',
  'CON_PRSN', 'CON_DESG', 'ADD1', 'ADD2', 'ADD3', 'CITY', 'PIN', 'STATE', 'CONTRY', 'PHONE', 'FAX', 'MOBILE', 'EMAIL', 'URL',
  'LST_NO', 'CST_NO', 'PAN_NO', 'IT_WARD', 'TDS_NO', 'TDS_WARD', 'AC_CODE'];
const BROK_COLS = ['EXCN_CODE', 'CMD_TYPE', 'CMD_CODE', 'COM_OPT', 'CAL_MTHD', 'COM_RATE', 'COM_PER', 'MIN_COM'];
type BRow = Record<string, any>;
const blankRow = (): BRow => ({ EXCN_CODE: '', CMD_TYPE: '', CMD_CODE: '', COM_OPT: 'T', CAL_MTHD: 'P', COM_RATE: '', COM_PER: '', MIN_COM: '' });
const dmy = (d: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d || '');

export function ClientMaster({ ctx }: { ctx: Ctx }) {
  const codeRef = useRef<HTMLDivElement>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [excns, setExcns] = useState<any[]>([]);
  const [insts, setInsts] = useState<any[]>([]);
  const [cmdts, setCmdts] = useState<any[]>([]);
  const [yrStart, setYrStart] = useState(inYear(ctx));

  const [rec, setRec] = useState<any>({});
  const [isNew, setIsNew] = useState(true);
  const [brok, setBrok] = useState<Record<string, BRow[]>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [curDate, setCurDate] = useState('');
  const [newDate, setNewDate] = useState('');
  const [selRow, setSelRow] = useState(0);
  const [section, setSection] = useState<'brok' | 'contact'>('brok');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);

  const co = { co_code: ctx.co };
  async function loadClients() { setClients(await api.master('MEMB_MAST', co).catch(() => [])); }
  useEffect(() => {
    loadClients();
    api.master('CLTY_MAST', co).then(setTypes).catch(() => {});
    api.master('EXCN_MAST', co).then(setExcns).catch(() => {});
    api.master('INST_MAST', co).then(setInsts).catch(() => {});
    api.master('CMDT_MAST', co).then(setCmdts).catch(() => {});
    api.years(ctx.co).then((ys: any[]) => { const y = ys.find(x => x.YR_CODE === ctx.yr); if (y?.YR_OPDT) setYrStart(String(y.YR_OPDT).slice(0, 10)); }).catch(() => {});
    // eslint-disable-next-line
  }, [ctx.co, ctx.yr]);
  useEffect(() => { if (isNew && !rec.MEM_CODE) reset(); /* eslint-disable-next-line */ }, [yrStart, types]);

  const defType = () => (types.find(t => t.CT_CODE === '11') || types[0])?.CT_CODE || '';
  function reset(code = '') {
    const b: any = {}; MEMB_FIELDS.forEach(f => { b[f] = ''; });
    setRec({ ...b, MEM_CODE: code, MEM_TYPE: defType(), MEM_DATE: yrStart });
    setIsNew(true);
    setBrok({ [yrStart]: [] }); setCurDate(yrStart); setDirty(new Set()); setDropped(new Set()); setSelRow(0);
  }
  async function loadClient(row: any) {
    setRec({ ...row }); setIsNew(false); setMsg(null);
    const rows: BRow[] = await api.clientBrok(ctx.co, row.MEM_CODE).catch(() => []);
    const by: Record<string, BRow[]> = {};
    for (const r of rows) { const d = String(r.MEM_DATE).slice(0, 10); (by[d] ||= []).push(r); }
    const dates = Object.keys(by).sort();
    if (!dates.length) by[yrStart] = [];
    setBrok(by); setCurDate(dates[dates.length - 1] || yrStart); setDirty(new Set()); setDropped(new Set()); setSelRow(0);
  }
  function setCode(v: string, row?: any) {
    if (row) loadClient(row);
    else if (!isNew) reset(v);
    else setRec((r: any) => ({ ...r, MEM_CODE: v }));
  }
  const setF = (k: string) => (e: any) => setRec((r: any) => ({ ...r, [k]: e.target.value }));

  /* ---- brokerage grid ---- */
  const cur = brok[curDate] || [];
  const shown = [...cur, blankRow()];                       // always one empty row to type into
  const touch = (d: string) => setDirty(s => new Set(s).add(d));
  function setCell(i: number, k: string, v: string) {
    setBrok(b => {
      const rows = [...(b[curDate] || [])];
      rows[i] = { ...(rows[i] || blankRow()), [k]: v };
      if (k === 'EXCN_CODE' && !rows[i].COM_PER) rows[i].COM_PER = rows[i].CAL_MTHD === 'Q' ? '1' : '100000';
      if (k === 'CAL_MTHD') rows[i].COM_PER = v === 'Q' ? '1' : '100000';
      return { ...b, [curDate]: rows };
    });
    touch(curDate);
  }
  function delRow() {
    if (selRow >= cur.length) return;
    setBrok(b => ({ ...b, [curDate]: cur.filter((_, i) => i !== selRow) })); touch(curDate);
  }
  function addDate() {
    if (!newDate) { setMsg({ t: 'Pick the new date first', bad: true }); return; }
    if (!brok[newDate]) {
      setBrok(b => ({ ...b, [newDate]: cur.map(r => ({ ...r })) }));       // start from the current rates
      touch(newDate);
      setDropped(s => { const n = new Set(s); n.delete(newDate); return n; });
    }
    setCurDate(newDate); setNewDate(''); setMsg(null);
  }
  function delDate() {
    if (!curDate || !confirm(`Delete brokerage of ${dmy(curDate)}?`)) return;
    const rest = Object.keys(brok).filter(d => d !== curDate).sort();
    setBrok(b => { const n = { ...b }; delete n[curDate]; if (!rest.length) n[yrStart] = []; return n; });
    setDropped(s => new Set(s).add(curDate));
    setDirty(s => { const n = new Set(s); n.delete(curDate); return n; });
    setCurDate(rest[rest.length - 1] || yrStart);
  }

  /* ---- save / delete ---- */
  async function save() {
    setMsg(null);
    if (!String(rec.MEM_CODE || '').trim()) { setMsg({ t: 'Client Code is required', bad: true }); return; }
    if (!String(rec.MEM_NAME || '').trim()) { setMsg({ t: 'Client Name is required', bad: true }); return; }
    const payload: any = { CO_CODE: ctx.co };
    MEMB_FIELDS.forEach(f => { payload[f] = rec[f] ?? ''; });
    try {
      await api.saveMaster('MEMB_MAST', payload);
      for (const d of dropped) if (!brok[d]) await api.delClientBrok(ctx.co, rec.MEM_CODE, d);
      for (const d of dirty) if (brok[d])
        await api.saveClientBrok({ co: ctx.co, mem: rec.MEM_CODE, date: d,
          rows: brok[d].filter(r => r.EXCN_CODE).map(r => { const o: any = {}; BROK_COLS.forEach(k => { o[k] = r[k]; }); return o; }) });
      await loadClients();
      setIsNew(false); setDirty(new Set()); setDropped(new Set());
      setMsg({ t: `Client ${rec.MEM_CODE} saved.` });
      reset(); focusCode();
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!confirm(`Delete client "${rec.MEM_CODE} - ${rec.MEM_NAME}" and its brokerage detail? This cannot be undone.`)) return;
    try { await api.delMaster('MEMB_MAST', { CO_CODE: ctx.co, MEM_CODE: rec.MEM_CODE }); await loadClients(); reset(); setMsg({ t: 'Client deleted.' }); focusCode(); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const focusCode = () => setTimeout(() => codeRef.current?.querySelector('input')?.focus(), 0);

  const typeName = types.find(t => t.CT_CODE === rec.MEM_TYPE)?.CT_NAME || '';
  const inp = (k: string, extra: any = {}) => <input value={rec[k] ?? ''} onChange={setF(k)} {...extra} />;
  const symList = (ex: string) => [...new Set(cmdts.filter(c => !ex || c.EXCN_CODE === ex).map(c => String(c.CMD_CODE)))].sort();
  const withCur = (list: string[], v: string) => (v && !list.includes(v) ? [v, ...list] : list);   // keep a saved value visible
  const instList = (ex: string) => {
    const s = new Set<string>(['FUTCOM', 'FUTURE', 'OPTION', 'EQTDEL', 'EQTTRD']);
    insts.filter(i => !ex || i.EXCN_CODE === ex).forEach(i => s.add(i.INST_CODE));
    return [...s];
  };
  const dates = Object.keys(brok).sort();
  const status = <span className="muted">{isNew ? (rec.MEM_CODE ? 'New client' : 'Enter a client code or press F2') : 'Existing client'}</span>;
  const note = msg ? <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span> : status;

  return (
    <Win title="Client Master" size="wide">
      <Panel>
        <div className="cm-top">
          <div className="fr" style={{ ['--lw' as any]: '110px' }}>
            <label>Client Code</label>
            <div ref={codeRef}><Lookup value={rec.MEM_CODE ?? ''} rows={clients} codeKey="MEM_CODE" autoFocus free width={150} title="Client List"
              cols={[{ k: 'MEM_CODE', t: 'Code', w: 110 }, { k: 'MEM_NAME', t: 'Client Name' }, { k: 'SORT_NAME', t: 'Short Name', w: 120 }]}
              onChange={setCode} /></div>
            <label>Client Name</label>{inp('MEM_NAME', { maxLength: 60 })}
            <label>Client Type</label>
            <Lookup value={rec.MEM_TYPE ?? ''} rows={types} codeKey="CT_CODE" nameKey="CT_NAME" width={70} title="Client Type"
              cols={[{ k: 'CT_CODE', t: 'Code', w: 80 }, { k: 'CT_NAME', t: 'Client Type' }]}
              onChange={v => setRec((r: any) => ({ ...r, MEM_TYPE: v }))} />
            <label>Short Name</label><div className="fx">{inp('SORT_NAME', { maxLength: 15, style: { width: 180 } })}</div>
            <label>Reference</label>{inp('REF', { maxLength: 30 })}
            <label>Remark</label>{inp('MAP_REMARK', { maxLength: 30 })}
          </div>
          <div>
            <div className="panel inset cm-int">
              <div className="panel-cap">Interest Rate</div>
              <div className="fr" style={{ ['--lw' as any]: '90px' }}>
                <label>Receivable</label>{inp('REC_INT', { className: 'num', inputMode: 'decimal' })}
                <label>Payable</label>{inp('PAY_INT', { className: 'num', inputMode: 'decimal' })}
              </div>
            </div>
            {typeName && <div className="muted" style={{ fontSize: 12, textAlign: 'right' }}>{rec.MEM_TYPE} · {typeName}</div>}
          </div>
        </div>
        <div className="seg">
          <button type="button" tabIndex={-1} className={section === 'brok' ? 'on' : ''} onClick={() => setSection('brok')}>Brokerage Detail</button>
          <button type="button" tabIndex={-1} className={section === 'contact' ? 'on' : ''} onClick={() => setSection('contact')}>Contact &amp; Statutory Detail</button>
        </div>
      </Panel>

      {section === 'brok' ? (
        <Panel>
          <div className="cm-dates">
            <label>Date</label>
            <select value={curDate} onChange={e => setCurDate(e.target.value)} style={{ width: 150 }}>
              {dates.map(d => <option key={d} value={d}>{dmy(d)}</option>)}</select>
            <span className="muted" style={{ marginLeft: 12 }}>New date</span>
            <input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} data-noenter style={{ width: 160 }} tabIndex={-1} />
            <button type="button" tabIndex={-1} onClick={addDate}>Add New Date</button>
            <button type="button" tabIndex={-1} onClick={delDate} disabled={!cur.length && dates.length <= 1}>Delete Date</button>
          </div>
          <div className="gwrap" style={{ maxHeight: 300 }}>
            <table className="grid cm-grid">
              <thead><tr><th className="sr">Sr</th><th>Exchange Code</th><th>Instrument Type</th><th>Symbol (Script)</th>
                <th>Bkrg. Cal. Opt</th><th>Bkr. Cal. Method</th><th className="num">Brokerage Rate</th><th className="num">Rate / Per</th><th className="num">Min. Brokerage</th></tr></thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={i} className={(i === cur.length ? 'newrow' : '') + (i === selRow && i < cur.length ? ' cursel' : '')} onFocus={() => setSelRow(i)}>
                    <td className="sr">{i + 1}</td>
                    <td className="inp"><select value={r.EXCN_CODE} onChange={e => setCell(i, 'EXCN_CODE', e.target.value)}>
                      <option value=""></option>{excns.map(x => <option key={x.EXCN_CODE} value={x.EXCN_CODE}>{x.EXCN_CODE}</option>)}</select></td>
                    <td className="inp"><select value={r.CMD_TYPE ?? ''} onChange={e => setCell(i, 'CMD_TYPE', e.target.value)}>
                      <option value="">(All)</option>{withCur(instList(r.EXCN_CODE), r.CMD_TYPE).map(c => <option key={c} value={c}>{c}</option>)}</select></td>
                    <td className="inp"><select value={r.CMD_CODE ?? ''} onChange={e => setCell(i, 'CMD_CODE', e.target.value)}>
                      <option value="">(All)</option>{withCur(symList(r.EXCN_CODE), r.CMD_CODE).map(c => <option key={c} value={c}>{c}</option>)}</select></td>
                    <td className="inp"><select value={r.COM_OPT || 'T'} onChange={e => setCell(i, 'COM_OPT', e.target.value)}>
                      {COM_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                    <td className="inp"><select value={r.CAL_MTHD || 'P'} onChange={e => setCell(i, 'CAL_MTHD', e.target.value)}>
                      {CAL_MTHDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                    {(['COM_RATE', 'COM_PER', 'MIN_COM'] as const).map(k =>
                      <td key={k} className="inp"><input className="num" inputMode="decimal" value={r[k] ?? ''} onChange={e => setCell(i, k, e.target.value)} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid-foot">
            <span>{cur.length ? `${Math.min(selRow + 1, cur.length)}/${cur.length}` : '0/0'}</span>
            <span className="muted" style={{ fontWeight: 400 }}>Rate on Quantity = per lot ÷ Per · on Amount = per Per rupees of turnover (e.g. 30 per 100000)</span>
            <span className="sp" />
            <button type="button" tabIndex={-1} onClick={delRow} disabled={selRow >= cur.length}>Delete Row</button>
          </div>
        </Panel>
      ) : (
        <Panel>
          <div className="cm-contact">
            <div className="fr" style={{ ['--lw' as any]: '120px' }}>
              <label>Contact Person</label>{inp('CON_PRSN')}
              <label>Designation</label>{inp('CON_DESG')}
              <label>Address</label>{inp('ADD1')}
              <span />{inp('ADD2')}
              <span />{inp('ADD3')}
              <label>City</label>{inp('CITY')}
              <label>Pin</label>{inp('PIN', { maxLength: 6 })}
              <label>State</label>{inp('STATE')}
              <label>Country</label>{inp('CONTRY')}
            </div>
            <div className="fr" style={{ ['--lw' as any]: '90px' }}>
              <label>Phone</label>{inp('PHONE')}
              <label>Fax</label>{inp('FAX')}
              <label>Mobile</label>{inp('MOBILE')}
              <label>Email</label>{inp('EMAIL')}
              <label>URL</label>{inp('URL')}
            </div>
            <div className="panel inset" style={{ marginBottom: 0 }}>
              <div className="panel-cap">Statutory Details</div>
              <div className="fr" style={{ ['--lw' as any]: '100px' }}>
                <label>LST TIN No</label>{inp('LST_NO')}
                <label>CST TIN No</label>{inp('CST_NO')}
                <label>PAN/GIR No</label>{inp('PAN_NO', { onChange: (e: any) => setRec((r: any) => ({ ...r, PAN_NO: e.target.value.toUpperCase() })) })}
                <label>IT Ward</label>{inp('IT_WARD')}
                <label>TDS No</label>{inp('TDS_NO')}
                <label>TDS Circle</label>{inp('TDS_WARD')}
              </div>
            </div>
          </div>
        </Panel>
      )}

      <CmdBar note={note} onSave={save} canSave={!!String(rec.MEM_CODE || '').trim()}
        onCancel={() => { reset(); setMsg(null); focusCode(); }} onDelete={del} canDelete={!isNew} />
    </Win>
  );
}
