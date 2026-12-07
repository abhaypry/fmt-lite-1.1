import { useEffect, useState } from 'react';
import { api, Ctx } from '../api';
import { DEFS, Field } from '../masters';

export function MasterGrid({ table, ctx }: { table: string; ctx: Ctx }) {
  const def = DEFS[table];
  const [rows, setRows] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [opts, setOpts] = useState<Record<string, { value: string; label: string }[]>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const scope = () => {
    const q: Record<string, string> = {};
    (def.scoped || []).forEach(k => { q[k.toLowerCase()] = k === 'YR_CODE' ? ctx.yr : ctx.co; });
    return q;
  };

  async function load() {
    setBusy(true);
    try { setRows(await api.master(table, scope())); } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [table, ctx.co, ctx.yr]);

  async function openForm(row?: any) {
    const base: any = {};
    for (const f of def.fields) base[f.name] = row ? row[f.name] : '';
    (def.scoped || []).forEach(k => { base[k] = k === 'YR_CODE' ? ctx.yr : ctx.co; });
    if (!row) { if (table === 'COMP_PARM' || table === 'COMP_REMK') base.CO_CODE = ctx.co; }
    // load selects
    const o: any = {};
    for (const f of def.fields) if (f.options) o[f.name] = await f.options();
    setOpts(o);
    setEditing({ ...base, _isNew: !row });
  }

  async function save() {
    setMsg('');
    for (const f of def.fields) if (f.req && !String(editing[f.name] ?? '').trim()) { setMsg(`${f.label} is required`); return; }
    const payload: any = {};
    for (const f of def.fields) payload[f.name] = editing[f.name];
    (def.scoped || []).forEach(k => { payload[k] = k === 'YR_CODE' ? ctx.yr : ctx.co; });
    try { await api.saveMaster(table, payload); setEditing(null); await load(); }
    catch (e: any) { setMsg(e.message); }
  }

  async function del(row: any) {
    if (!confirm(`Delete ${def.title} record "${row[def.keys[def.keys.length - 1]]}"? This cannot be undone.`)) return;
    const keys: Record<string, string> = {};
    def.keys.forEach(k => keys[k] = row[k] ?? (k === 'YR_CODE' ? ctx.yr : ctx.co));
    try { await api.delMaster(table, keys); await load(); } catch (e: any) { setMsg(e.message); }
  }

  return (
    <div>
      <h2 className="page">{def.title}</h2>
      <p className="page-sub">{def.sub} · <span className="muted">table {def.table}</span></p>
      <div className="toolbar">
        <button className="primary" onClick={() => openForm()}>+ New</button>
        <button onClick={load}>Refresh</button>
        <span className="muted">{rows.length} record(s){busy ? ' · loading…' : ''}</span>
      </div>
      {msg && <div className="err">{msg}</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '70vh' }}>
        <table className="grid">
          <thead><tr>{def.grid.map(c => <th key={c}>{c}</th>)}<th>Actions</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {def.grid.map(c => <td key={c} className={typeof r[c] === 'number' ? 'num' : ''}>{String(r[c] ?? '')}</td>)}
                <td>
                  <button className="sm" onClick={() => openForm(r)}>Edit</button>{' '}
                  <button className="sm danger" onClick={() => del(r)}>Del</button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={def.grid.length + 1} className="muted">No records yet — click “+ New”.</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="login-wrap" style={{ position: 'fixed', inset: 0, background: '#000a', zIndex: 50 }}>
          <div className="login-card" style={{ width: 560, maxHeight: '90vh', overflow: 'auto' }}>
            <div className="brand" style={{ fontSize: 18 }}>{editing._isNew ? 'New' : 'Edit'} — {def.title}</div>
            <hr />
            <div className="form-grid">
              {def.fields.map((f: Field) => (
                <div key={f.name} className="field">
                  <label>{f.label}{f.req ? ' *' : ''}</label>
                  {f.options
                    ? <select value={editing[f.name] ?? ''} disabled={f.ro}
                        onChange={e => setEditing({ ...editing, [f.name]: e.target.value })}>
                        <option value="">— select —</option>
                        {(opts[f.name] || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    : <input type={f.type === 'num' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                        value={editing[f.name] ?? ''} readOnly={f.ro}
                        onChange={e => setEditing({ ...editing, [f.name]: e.target.value })} />}
                </div>
              ))}
            </div>
            {msg && <div className="err">{msg}</div>}
            <div className="right">
              <button onClick={() => { setEditing(null); setMsg(''); }}>Cancel</button>
              <button className="primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
