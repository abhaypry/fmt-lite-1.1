// Shared building blocks that reproduce FMT Pro's screen language
// (title strip, code + F2 lookup, Save/Cancel/Delete/eXit bar, Help List,
// Name/Value grid, report parameter grid, print-preview viewer) with a modern skin.
import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';

export const money = (n: any) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cls = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
export const today = () => new Date().toISOString().slice(0, 10);
/** Today clamped into the financial year ('2425' → 2024-04-01 .. 2025-03-31). */
export function fyDate(ctx: { yr: string }) {
  const t = today(), y = Number(ctx?.yr?.slice(0, 2));
  if (!y && y !== 0) return t;
  const from = `20${String(y).padStart(2, '0')}-04-01`, to = `20${String(y + 1).padStart(2, '0')}-03-31`;
  return t < from ? from : t > to ? to : t;
}

/* ---- window context: lets a screen close itself (eXit) or open another ---- */
export const WinCtx = createContext<{ close: () => void; open: (view: string, label: string) => void }>({ close: () => {}, open: () => {} });
export const useWin = () => useContext(WinCtx);

/* ---- accelerator label: "e&Xit" -> e<u>X</u>it ---- */
export function AK({ t }: { t: string }) {
  const i = t.indexOf('&');
  if (i < 0) return <>{t}</>;
  return <>{t.slice(0, i)}<u className="ak">{t[i + 1]}</u>{t.slice(i + 2)}</>;
}
const akKey = (t: string) => { const i = t.indexOf('&'); return i < 0 ? '' : t[i + 1].toLowerCase(); };

/* ---- Alt+letter shortcuts for the buttons of the active window ---- */
export function useAltKeys(map: Record<string, (() => void) | undefined | false>) {
  const ref = useRef(map); ref.current = map;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const fn = ref.current[e.key.toLowerCase()];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
}

/* ---- window frame ---- */
export function Win({ title, db, sub, size, children }: { title: string; db?: boolean; sub?: ReactNode; size?: 'wide' | 'narrow'; children: ReactNode }) {
  return (
    <div className={'fw' + (size ? ' ' + size : '')}>
      <div className={'fw-title' + (db ? ' db' : '')}>{title}</div>
      {sub && <div className="fw-sub">{sub}</div>}
      {children}
    </div>
  );
}
export function Panel({ cap, inset, flush, children, style }: { cap?: string; inset?: boolean; flush?: boolean; children: ReactNode; style?: any }) {
  return <div className={'panel' + (inset ? ' inset' : '') + (flush ? ' flush' : '')} style={style}>{cap && <div className="panel-cap">{cap}</div>}{children}</div>;
}

/* ---- button bar. Each button: [label with &accelerator, handler, opts] ---- */
export type Btn = { t: string; on?: () => void; disabled?: boolean; primary?: boolean; danger?: boolean };
export function BtnBar({ btns, note, center }: { btns: Btn[]; note?: ReactNode; center?: boolean }) {
  const map: Record<string, any> = {};
  btns.forEach(b => { const k = akKey(b.t); if (k) map[k] = !b.disabled && b.on; });
  useAltKeys(map);
  return (
    <div className={'btnbar' + (center ? ' center' : '')}>
      {note && <div className="note">{note}</div>}
      {btns.map(b => <button key={b.t} disabled={b.disabled} className={b.primary ? 'primary' : b.danger ? 'danger' : ''} onClick={b.on}><AK t={b.t} /></button>)}
    </div>
  );
}
/* Standard FMT bar: Save / Cancel / Delete / eXit */
export function CmdBar({ onSave, onCancel, onDelete, canSave = true, canDelete = false, note }:
  { onSave?: () => void; onCancel?: () => void; onDelete?: () => void; canSave?: boolean; canDelete?: boolean; note?: ReactNode }) {
  const { close } = useWin();
  return <BtnBar note={note} btns={[
    { t: '&Save', on: onSave, disabled: !onSave || !canSave, primary: true },
    { t: '&Cancel', on: onCancel, disabled: !onCancel },
    { t: '&Delete', on: onDelete, disabled: !onDelete || !canDelete, danger: true },
    { t: 'e&Xit', on: close },
  ]} />;
}

/* ---- Help List (the F2 picker) ---- */
export interface HelpCol { k: string; t: string; w?: number; num?: boolean }
export function HelpList({ title = 'Help List', cols, rows, onPick, onClose }:
  { title?: string; cols: HelpCol[]; rows: any[]; onPick: (r: any) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter(r => cols.some(c => String(r[c.k] ?? '').toLowerCase().includes(s))) : rows;
  }, [q, rows, cols]);
  useEffect(() => setSel(0), [q]);
  function key(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[sel]) onPick(list[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  }
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog helplist" style={{ width: 560 }} onMouseDown={e => e.stopPropagation()}>
        <div className="dialog-head">{title}<button className="x" onClick={onClose}>×</button></div>
        <div className="dialog-body">
          <div className="gwrap">
            <table className="grid pick-list">
              <thead><tr>{cols.map(c => <th key={c.k} className={c.num ? 'num' : ''} style={{ width: c.w }}>{c.t}</th>)}</tr></thead>
              <tbody>
                {list.map((r, i) => <tr key={i} className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => onPick(r)}>
                  {cols.map(c => <td key={c.k} className={c.num ? 'num' : ''}>{String(r[c.k] ?? '')}</td>)}</tr>)}
                {!list.length && <tr className="empty"><td colSpan={cols.length}>Nothing to show</td></tr>}
              </tbody>
            </table>
          </div>
          <input className="search" autoFocus placeholder="Type to search · ↑ ↓ to move · Enter to pick · Esc to close" value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} />
        </div>
      </div>
    </div>
  );
}

/* ---- Code field + F2 lookup + read-only name (the FMT pattern) ---- */
export function Lookup({ value, onChange, rows, codeKey, nameKey, cols, title, width = 110, autoFocus, readOnly, f4, placeholder }:
  { value: string; onChange: (code: string, row?: any) => void; rows: any[]; codeKey: string; nameKey?: string;
    cols?: HelpCol[]; title?: string; width?: number; autoFocus?: boolean; readOnly?: boolean; f4?: () => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const row = rows.find(r => String(r[codeKey]) === String(value));
  const columns = cols || [{ k: codeKey, t: 'Code', w: 110 }, ...(nameKey ? [{ k: nameKey, t: 'Name' }] : [])];
  return (
    <div className="fx">
      <input className="code" style={{ width }} value={value ?? ''} autoFocus={autoFocus} readOnly={readOnly} placeholder={placeholder}
        onChange={e => { const v = e.target.value.toUpperCase(); onChange(v, rows.find(r => String(r[codeKey]).toUpperCase() === v)); }}
        onKeyDown={e => { if (e.key === 'F2') { e.preventDefault(); setOpen(true); } if (e.key === 'F4' && f4) { e.preventDefault(); f4(); } }} />
      {!readOnly && <button type="button" className="key" title="F2 — Help List" onClick={() => setOpen(true)}>F2</button>}
      {f4 && <button type="button" className="key f4" title="F4 — New" onClick={f4}>F4</button>}
      {nameKey && <input className="name ro" readOnly tabIndex={-1} value={row ? String(row[nameKey] ?? '') : ''} />}
      {open && <HelpList title={title} cols={columns} rows={rows} onClose={() => setOpen(false)} onPick={r => { onChange(String(r[codeKey]), r); setOpen(false); }} />}
    </div>
  );
}

/* ---- Name | Value property grid ---- */
export interface PField { name: string; label: string; type?: 'text' | 'num' | 'date' | 'select'; opts?: { value: string; label: string }[]; ro?: boolean }
export function PropGrid({ fields, value, onChange, height }: { fields: PField[]; value: any; onChange: (k: string, v: any) => void; height?: number }) {
  return (
    <div className="gwrap" style={{ maxHeight: height || 420 }}>
      <table className="prop">
        <thead><tr><th>Name</th><th>Value</th></tr></thead>
        <tbody>
          {fields.map(f => <tr key={f.name}>
            <td className="k">{f.label}</td>
            <td>{f.type === 'select'
              ? <select value={value[f.name] ?? ''} disabled={f.ro} onChange={e => onChange(f.name, e.target.value)}>
                  <option value=""></option>{(f.opts || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              : <input className={f.type === 'num' ? 'num' : ''} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'num' ? 'decimal' : undefined}
                  readOnly={f.ro} value={value[f.name] ?? ''} onChange={e => onChange(f.name, e.target.value)} />}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}

/* ---- Report: parameter grid + option groups + SCREEN / PRINT / EXIT ---- */
export interface Param { k: string; t: string; input: ReactNode; name?: ReactNode }
export function ReportScreen({ title, params, groups, onScreen, onPrint, extra, busy }:
  { title: string; params: (Param | null)[]; groups?: ReactNode; onScreen: () => void; onPrint?: () => void; extra?: ReactNode; busy?: boolean }) {
  const { close } = useWin();
  return (
    <div className="mdi-report">
      <div className="rpt">
        <div>
          <div className="rpt-title">{title}</div>
          <div className="panel flush">
            <table className="param">
              <thead><tr><th>Report Parameter</th><th>Values</th><th>Name</th></tr></thead>
              <tbody>
                {params.map((p, i) => p
                  ? <tr key={p.k}><td className="k">{p.t}</td><td>{p.input}</td><td className="nm">{p.name}</td></tr>
                  : <tr key={'g' + i} className="gap"><td colSpan={3}></td></tr>)}
              </tbody>
            </table>
          </div>
          <BtnBar center btns={[
            { t: '&Screen', on: onScreen, primary: true, disabled: busy },
            { t: '&Print', on: onPrint || onScreen, disabled: busy },
            { t: 'E&xit', on: close },
          ]} />
          {extra}
        </div>
        <div>{groups}</div>
      </div>
    </div>
  );
}
export function OptGroup<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="optgrp">
      {options.map(([v, l]) => <label key={v}><input type="radio" checked={value === v} onChange={() => onChange(v)} /><span><AK t={l} /></span></label>)}
    </div>
  );
}
export function CheckGroup({ items }: { items: [boolean, (b: boolean) => void, string][] }) {
  return <div className="optgrp">{items.map(([v, set, l]) => <label key={l}><input type="checkbox" checked={v} onChange={e => set(e.target.checked)} /><span><AK t={l} /></span></label>)}</div>;
}

/* ---- print-preview viewer (FMT opens reports in a paper preview) ---- */
export function Viewer({ title, head, sub, onClose, children }: { title: string; head?: string; sub?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <span className="t">{title}</span>
        <button onClick={() => window.print()}>🖶 Print</button>
        <button onClick={onClose}>Close (Esc)</button>
      </div>
      <div className="viewer-body">
        <div className="paper">
          {head && <div className="ph">{head}</div>}
          {sub && <div className="ps">{sub}</div>}
          {children}
        </div>
      </div>
    </div>
  );
}

/* ---- simple dialog ---- */
export function Dialog({ title, onClose, children, foot, width }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; width?: number }) {
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog" style={{ width }} onMouseDown={e => e.stopPropagation()}>
        <div className="dialog-head">{title}<button className="x" onClick={onClose}>×</button></div>
        <div className="dialog-body">{children}</div>
        {foot && <div className="dialog-foot">{foot}</div>}
      </div>
    </div>
  );
}

/* ---- data grid used by reports & lists ---- */
export type Cell = string | number | null | undefined | { n: number; m?: 1 };
export function DataGrid({ cols, rows, tot, height, paper }: { cols: string[]; rows: Cell[][]; tot?: Cell[]; height?: number | string; paper?: boolean }) {
  const isNumCol = (c: string) => /qty|lot|value|debit|credit|profit|brok|stt|exch|stamp|gst|amt|bal|rate|premium|turnover|interest|shortfall|excess|required|collected|holding|strike|mtm|amount|charges/i.test(c);
  const signed = (j: number) => /profit|net|mtm|bal|differ|short|excess|p\/l/i.test(cols[j] || '');
  const cell = (c: Cell, j: number) => (c && typeof c === 'object')
    ? <td key={j} className={'num ' + (signed(j) ? cls(c.n) : '')}>{c.m ? money(c.n) : c.n}</td>
    : <td key={j} className={typeof c === 'number' ? 'num' : ''}>{String(c ?? '')}</td>;
  const table = (
    <table className={paper ? '' : 'grid'}>
      <thead><tr>{cols.map(c => <th key={c} className={isNumCol(c) ? 'num' : ''}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i}>{r.map(cell)}</tr>)}
        {tot && <tr className="totrow">{tot.map(cell)}</tr>}
        {!rows.length && <tr className="empty"><td colSpan={cols.length}>No data</td></tr>}
      </tbody>
    </table>
  );
  return paper ? table : <div className="gwrap" style={{ maxHeight: height || '62vh' }}>{table}</div>;
}
