// FMT-style master screen. Same flow as FMT Pro: type a code (or press F2 for the
// Help List); an existing code loads the record for editing, a new code starts a
// new record; then Save / Cancel / Delete / eXit.
import { useEffect, useMemo, useState } from 'react';
import { api, Ctx } from '../api';
import { DEFS, Field, LAYOUT } from '../masters';
import { BtnBar, CmdBar, Lookup, Panel, PropGrid, Win, useWin } from './fmt';

type Opt = { value: string; label: string };

export function MasterGrid({ table, ctx }: { table: string; ctx: Ctx }) {
  const def = DEFS[table];
  const layout = LAYOUT[table] || 'form';
  const { close } = useWin();
  const scoped = (def.scoped || []) as string[];
  const scopeVal = (k: string) => (k === 'YR_CODE' ? ctx.yr : ctx.co);
  const headKeys = def.keys.filter(k => !scoped.includes(k) || k === 'EXCN_CODE');
  const recKey = headKeys[headKeys.length - 1];
  const fieldOf = (k: string): Field => def.fields.find(f => f.name === k) || { name: k, label: k };
  const nameField = def.fields.find(f => !headKeys.includes(f.name) && /NAME|DESC/.test(f.name))?.name;
  const bodyFields = def.fields.filter(f => !headKeys.includes(f.name));

  const [rows, setRows] = useState<any[]>([]);
  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  const [rec, setRec] = useState<any>({});
  const [isNew, setIsNew] = useState(true);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);

  const scopeQ = () => { const q: Record<string, string> = {}; scoped.forEach(k => { q[k.toLowerCase()] = scopeVal(k); }); return q; };
  async function load() { try { setRows(await api.master(table, scopeQ())); } catch (e: any) { setMsg({ t: e.message, bad: true }); } }
  useEffect(() => {
    load(); blank();
    (async () => { const o: Record<string, Opt[]> = {}; for (const f of def.fields) if (f.options) o[f.name] = await f.options().catch(() => []); setOpts(o); })();
    // eslint-disable-next-line
  }, [table, ctx.co, ctx.yr]);

  function blank(keep: any = {}) {
    const b: any = {}; def.fields.forEach(f => { b[f.name] = ''; });
    if (table === 'COMP_PARM' || table === 'COMP_REMK') b.CO_CODE = ctx.co;
    setRec({ ...b, ...keep }); setIsNew(true);
  }
  function matchRow(r: any) { return rows.find(x => headKeys.every(k => String(x[k] ?? '') === String(r[k] ?? ''))); }
  function setHead(k: string, v: string) {
    const next = { ...rec, [k]: v };
    const filled = headKeys.every(h => String(next[h] ?? '').trim() !== '');
    const hit = filled ? matchRow(next) : null;
    if (hit) { setRec({ ...hit }); setIsNew(false); setMsg(null); }
    else { const keep: any = {}; headKeys.forEach(h => keep[h] = next[h]); if (!isNew) blank(keep); else setRec(next); setIsNew(true); }
  }
  const setF = (k: string, v: any) => setRec((r: any) => ({ ...r, [k]: v }));

  async function save() {
    setMsg(null);
    for (const f of def.fields) if (f.req && !String(rec[f.name] ?? '').trim()) { setMsg({ t: `${f.label} is required`, bad: true }); return; }
    const payload: any = {}; def.fields.forEach(f => { payload[f.name] = rec[f.name]; });
    scoped.forEach(k => { if (k !== 'EXCN_CODE') payload[k] = scopeVal(k); });
    try { await api.saveMaster(table, payload); await load(); setIsNew(false); setMsg({ t: 'Record saved.' }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  async function del() {
    if (!confirm(`Delete ${def.title} "${rec[recKey]}"? This cannot be undone.`)) return;
    const keys: Record<string, string> = {}; def.keys.forEach(k => { keys[k] = rec[k] ?? scopeVal(k); });
    try { await api.delMaster(table, keys); await load(); blank(); setMsg({ t: 'Record deleted.' }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  }
  const note = msg && <span className={msg.bad ? 'err' : 'ok'}>{msg.t}</span>;

  /* lookup rows for a head key */
  function lookupFor(k: string, i: number) {
    const f = fieldOf(k);
    if (f.options) {
      const r = (opts[k] || []).map(o => ({ code: o.value, name: o.label.replace(/^.*? — /, '') }));
      return <Lookup value={rec[k] ?? ''} rows={r} codeKey="code" nameKey="name" title={f.label}
        cols={[{ k: 'code', t: 'Code', w: 110 }, { k: 'name', t: 'Name' }]} onChange={v => setHead(k, v)} />;
    }
    const prev = headKeys.slice(0, i);
    const r = rows.filter(x => prev.every(p => !rec[p] || String(x[p]) === String(rec[p])));
    return <Lookup value={rec[k] ?? ''} rows={r} codeKey={k} nameKey={k === recKey ? nameField : undefined} autoFocus={i === 0} free={k === recKey}
      title={f.label} width={140} onChange={v => setHead(k, v)}
      cols={[{ k, t: f.label, w: 140 }, ...(nameField ? [{ k: nameField, t: 'Name' }] : [])]} />;
  }

  const input = (f: Field, ro?: boolean) => f.options
    ? <select value={rec[f.name] ?? ''} disabled={ro || f.ro} onChange={e => setF(f.name, e.target.value)}>
        <option value=""></option>{(opts[f.name] || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        {rec[f.name] != null && rec[f.name] !== '' && !(opts[f.name] || []).some(o => String(o.value) === String(rec[f.name]))
          && <option value={rec[f.name]}>{rec[f.name]}</option>}</select>
    : <input className={f.type === 'num' ? 'num' : ''} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'num' ? 'decimal' : undefined}
        readOnly={ro || f.ro} value={rec[f.name] ?? ''} onChange={e => setF(f.name, e.target.value)} />;

  /* ---------------- list + detail layout ---------------- */
  if (layout === 'list') {
    const listCols = [nameField || def.grid[1] || recKey, recKey];
    const sel = (r: any) => { setRec({ ...r }); setIsNew(false); setMsg(null); };
    const isSel = (r: any) => !isNew && headKeys.every(k => String(r[k]) === String(rec[k]));
    return (
      <Win title={def.title} size="wide" sub={def.sub}>
        <div className="listmaster">
          <div>
            <div className="gwrap">
              <table className="grid pick-list">
                <thead><tr>{headKeys.length > 1 && <th>{fieldOf(headKeys[0]).label}</th>}<th>{fieldOf(listCols[0]).label}</th><th>{fieldOf(recKey).label}</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => <tr key={i} className={isSel(r) ? 'sel' : ''} onClick={() => sel(r)}>
                    {headKeys.length > 1 && <td>{r[headKeys[0]]}</td>}<td>{String(r[listCols[0]] ?? '')}</td><td>{String(r[recKey] ?? '')}</td></tr>)}
                  {!rows.length && <tr className="empty"><td colSpan={3}>No records</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{rows.length} record(s) · click a row to edit</div>
          </div>
          <div>
            <Panel cap={isNew ? 'New record' : 'Edit record'}>
              <div className="fr">
                {def.fields.map(f => [<label key={'l' + f.name}>{f.label}</label>,
                  <div key={f.name}>{input(f, !isNew && def.keys.includes(f.name))}</div>])}
              </div>
            </Panel>
            <BtnBar note={note} btns={[
              { t: '&Add', on: () => { blank(); setMsg(null); } },
              { t: '&Save', on: save, primary: true },
              { t: '&Delete', on: del, disabled: isNew, danger: true },
              { t: '&Cancel', on: () => { blank(); setMsg(null); } },
              { t: 'e&Xit', on: close },
            ]} />
          </div>
        </div>
      </Win>
    );
  }

  /* ---------------- key fields + body (prop / form) ---------------- */
  const head = (
    <Panel>
      <div className="fr" style={{ ['--lw' as any]: '150px' }}>
        {headKeys.map((k, i) => [<label key={'l' + k}>{fieldOf(k).label}</label>, <div key={k}>{lookupFor(k, i)}</div>])}
      </div>
    </Panel>
  );
  const status = <span className="muted">{isNew ? (rec[recKey] ? 'New record' : 'Enter a code or press F2') : 'Existing record'}</span>;

  return (
    <Win title={def.title} size={layout === 'prop' ? 'narrow' : undefined} sub={def.sub}>
      {head}
      {layout === 'prop'
        ? <div style={{ marginBottom: 10 }}><PropGrid fields={bodyFields.map(f => ({ name: f.name, label: f.label, type: f.options ? 'select' : f.type as any, opts: opts[f.name], ro: f.ro }))}
            value={rec} onChange={setF} /></div>
        : <Panel>
            <div className="fr cols2">
              {bodyFields.map(f => [<label key={'l' + f.name}>{f.label}</label>, <div key={f.name}>{input(f)}</div>])}
            </div>
          </Panel>}
      <CmdBar note={note || status} onSave={save} canSave={headKeys.every(k => String(rec[k] ?? '').trim() !== '')}
        onCancel={() => { blank(); setMsg(null); }} onDelete={del} canDelete={!isNew} />
    </Win>
  );
}

export function useMasterRows(table: string, q: Record<string, string>) {
  const [rows, setRows] = useState<any[]>([]);
  const key = useMemo(() => JSON.stringify(q), [q]);
  useEffect(() => { api.master(table, q).then(setRows).catch(() => setRows([])); /* eslint-disable-next-line */ }, [table, key]);
  return rows;
}
