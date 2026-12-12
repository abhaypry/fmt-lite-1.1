// Shared building blocks that reproduce FMT Pro's screen language
// (title strip, code + F2 lookup, Save/Cancel/Delete/eXit bar, Help List,
// Name/Value grid, report parameter grid, print-preview viewer) with a modern skin.
import { Icon } from './Icons';
import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { resetPageZoom } from '../zoom';

export const money = (n: any) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cls = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
export const today = () => new Date().toISOString().slice(0, 10);
/** Default date of a screen: today's date, as FMT Pro pre-fills its date fields with the system date. */
export function fyDate(_ctx?: { yr: string }) { return today(); }
/** Today clamped into the financial year ('2425' → 2024-04-01 .. 2025-03-31). */
export function inYear(ctx: { yr: string }) {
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

/* ---- Enter = next field (Shift+Enter = previous), like FMT Pro / Excel ----
   Put on a container's onKeyDown. A field's own Enter handler wins if it calls
   preventDefault (e.g. "save the row"). After the last field the cursor goes to
   the window's primary (Save / OK) button. */
const FIELD = 'input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea';
function usable(el: HTMLElement) {
  const i = el as HTMLInputElement;
  return !i.disabled && !i.readOnly && el.tabIndex >= 0 && el.offsetParent !== null;
}
export function enterToNext(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Enter' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const t = e.target as HTMLElement;
  if (!t.matches?.(FIELD) || t.tagName === 'TEXTAREA') return;
  const root = (t.closest('.overlay, .mdi-window') as HTMLElement) || e.currentTarget;
  const fields = Array.from(root.querySelectorAll<HTMLElement>(FIELD)).filter(usable);
  const i = fields.indexOf(t);
  if (i < 0) return;
  e.preventDefault();
  const next = e.shiftKey ? fields[i - 1] : fields[i + 1];
  if (next) {
    next.focus();
    if (next instanceof HTMLInputElement && /^(text|search|tel|email|url|)$/.test(next.type)) next.select();
  } else if (!e.shiftKey) {
    const btns = Array.from(root.querySelectorAll<HTMLButtonElement>('.btnbar button')).filter(b => !b.disabled && b.offsetParent !== null);
    (btns.find(b => b.classList.contains('primary')) || btns[0])?.focus();
  }
}

/** Move the cursor to the field after (or before) el, as Enter does. */
export function focusNext(el: HTMLElement | null, back = false) {
  if (!el) return;
  const root = (el.closest('.mdi-window, .overlay') as HTMLElement) || document.body;
  const fields = Array.from(root.querySelectorAll<HTMLElement>(FIELD)).filter(usable);
  const i = fields.indexOf(el);
  const next = fields[i + (back ? -1 : 1)];
  if (next) { next.focus(); if (next instanceof HTMLInputElement && /^(text|search|tel|email|url|)$/.test(next.type)) next.select(); }
  else if (!back) {
    const btns = Array.from(root.querySelectorAll<HTMLButtonElement>('.btnbar button')).filter(b => !b.disabled && b.offsetParent !== null);
    (btns.find(b => b.classList.contains('primary')) || btns[0])?.focus();
  }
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
    <div className={'btnbar' + (center ? ' center' : '')} onKeyDown={btnKeys}>
      {note && <div className="note">{note}</div>}
      {btns.map(b => <button key={b.t} disabled={b.disabled} className={b.primary ? 'primary' : b.danger ? 'danger' : ''} onClick={b.on}><AK t={b.t} /></button>)}
    </div>
  );
}
/* In the button bar, as in FMT Pro: ← → (↑ ↓) move between the buttons, Enter presses one,
   Shift+Enter goes back to the last field of the window. */
function btnKeys(e: React.KeyboardEvent<HTMLDivElement>) {
  const t = e.target as HTMLElement;
  if (t.tagName !== 'BUTTON') return;
  const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button')).filter(b => !b.disabled);
  const i = btns.indexOf(t as HTMLButtonElement);
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  else if (e.key === 'Enter' && e.shiftKey) {
    e.preventDefault();
    const root = t.closest('.overlay, .mdi-window') || document;
    const fields = Array.from(root.querySelectorAll<HTMLElement>(FIELD)).filter(usable);
    fields[fields.length - 1]?.focus();
  }
}
/** After Save: put the cursor back where entry continues — the first cell of a grid's
    entry row (FMT Pro's next line), else the first field of the window. */
function refocus(root: Element | null) {
  if (!root) return;
  setTimeout(() => {
    const row = root.querySelector('tr.newrow');
    const fields = Array.from((row || root).querySelectorAll<HTMLElement>(FIELD)).filter(usable);
    fields[0]?.focus();
  }, 0);
}
/* Standard FMT bar: Save / Cancel / Delete / eXit */
export function CmdBar({ onSave, onCancel, onDelete, canSave = true, canDelete = false, note }:
  { onSave?: () => void | Promise<unknown>; onCancel?: () => void; onDelete?: () => void; canSave?: boolean; canDelete?: boolean; note?: ReactNode }) {
  const { close } = useWin();
  const save = onSave && (async () => {
    const root = document.activeElement?.closest('.overlay, .mdi-window') || null;
    await onSave();
    refocus(root);
  });
  return <BtnBar note={note} btns={[
    { t: '&Save', on: save, disabled: !onSave || !canSave, primary: true },
    { t: '&Cancel', on: onCancel, disabled: !onCancel },
    { t: '&Delete', on: onDelete, disabled: !onDelete || !canDelete, danger: true },
    { t: 'e&Xit', on: close },
  ]} />;
}

/* ---- Help List (the F2 picker) ---- */
export interface HelpCol { k: string; t: string; w?: number; num?: boolean }
export function HelpList({ title = 'Help List', cols, rows, onPick, onClose, initial = '', empty = 'Nothing to show', onAdd }:
  { title?: string; cols: HelpCol[]; rows: any[]; onPick: (r: any) => void; onClose: () => void; initial?: string; empty?: string;
    onAdd?: () => void }) {
  // FMT Pro: the whole list stays in view, sorted on its first column; what is typed
  // moves the cursor to the first row that starts with it (a seek, not a filter)
  const [q, setQ] = useState(initial);
  const [sel, setSel] = useState(0);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const list = useMemo(() => {
    const k = cols[0]?.k;
    return k ? [...rows].sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true })) : rows;
  }, [rows, cols]);
  useEffect(() => {
    const s = q.trim().toLowerCase();
    if (!s) return;
    const txt = (r: any, k: string) => String(r[k] ?? '').toLowerCase();
    let i = list.findIndex(r => txt(r, cols[0].k).startsWith(s));
    if (i < 0) i = list.findIndex(r => cols.some(c => txt(r, c.k).startsWith(s)));
    if (i < 0) i = list.findIndex(r => cols.some(c => txt(r, c.k).includes(s)));
    if (i >= 0) setSel(i);
  }, [q, list, cols]);
  useEffect(() => { bodyRef.current?.rows[sel]?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  function key(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === 'PageDown') { e.preventDefault(); setSel(s => Math.min(s + 10, list.length - 1)); }
    else if (e.key === 'PageUp') { e.preventDefault(); setSel(s => Math.max(s - 10, 0)); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setSel(0); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); setSel(list.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[sel]) onPick(list[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'F3' && onAdd) { e.preventDefault(); onAdd(); }   // FMT Pro: "Press F3 To Add New"
  }
  // rendered at page level: a list opened from a grid cell must not take the cell's or the
  // phone card grid's styles (white text of the selected row, column labels of the grid)
  return createPortal(
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog helplist" style={{ width: 560 }} onMouseDown={e => e.stopPropagation()}>
        <div className="dialog-head">{title}<button className="x" onClick={onClose}>×</button></div>
        <div className="dialog-body">
          <div className="gwrap">
            <table className="grid pick-list">
              <thead><tr>{cols.map(c => <th key={c.k} className={c.num ? 'num' : ''} style={{ width: c.w }}>{c.t}</th>)}</tr></thead>
              <tbody ref={bodyRef}>
                {list.map((r, i) => <tr key={i} className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => onPick(r)}>
                  {cols.map(c => <td key={c.k} className={c.num ? 'num' : ''}>{String(r[c.k] ?? '')}</td>)}</tr>)}
                {!list.length && <tr className="empty"><td colSpan={cols.length}>{empty}</td></tr>}
              </tbody>
            </table>
          </div>
          <input className="search" autoFocus placeholder={document.documentElement.classList.contains('m') ? 'Type to find · tap a row to pick' : 'Type to seek · ↑ ↓ to move · Enter to pick · Esc to close'} value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} />
          {onAdd && <button type="button" className="hl-add" onClick={onAdd}><span className="d-only">Press F3 To Add New</span><span className="m-only">+ Add New</span></button>}
        </div>
      </div>
    </div>, document.body);
}

/* ---- Code field + F2 lookup + read-only name (the FMT pattern) ---- */
/* FMT Pro: Enter on a blank code, or on one that is not in the list, opens the Help
   List seeking what was typed; a known code moves on. After a pick the cursor stays on
   the field (Enter again moves on). `blank`: a blank code is allowed (e.g. "all");
   `free`: a new code is allowed (the code field of a master). */
export function Lookup({ value, onChange, rows, codeKey, nameKey, cols, title, width = 110, autoFocus, readOnly, f4, placeholder, blank, free }:
  { value: string; onChange: (code: string, row?: any) => void; rows: any[]; codeKey: string; nameKey?: string;
    cols?: HelpCol[]; title?: string; width?: number; autoFocus?: boolean; readOnly?: boolean; f4?: () => void; placeholder?: string;
    blank?: boolean; free?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const find = (v: string) => rows.find(r => String(r[codeKey]).toUpperCase() === v.toUpperCase());
  const row = rows.find(r => String(r[codeKey]) === String(value));
  const columns = cols || [{ k: codeKey, t: 'Code', w: 110 }, ...(nameKey ? [{ k: nameKey, t: 'Name' }] : [])];
  const refocus = () => { const go = () => { ref.current?.focus(); ref.current?.select(); }; go(); setTimeout(go, 0); };
  return (
    <div className="fx">
      <input ref={ref} className="code" style={{ width }} value={value ?? ''} autoFocus={autoFocus} readOnly={readOnly} placeholder={placeholder}
        onChange={e => { const v = e.target.value.toUpperCase(); onChange(v, find(v)); }}
        onDoubleClick={() => { if (!readOnly) setOpen(''); }}
        onKeyDown={e => {
          if (readOnly) return;
          if (e.key === 'F2') { e.preventDefault(); setOpen(value || ''); return; }
          if (e.key === 'F4' && f4) { e.preventDefault(); f4(); return; }
          if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey) return;
          const v = (value || '').trim();
          if (!v ? blank : (find(v) || free)) return;          // let Enter move on
          e.preventDefault(); setOpen(v);
        }} />
      {!readOnly && <button type="button" className="key" tabIndex={-1} title="F2 — Help List" onClick={() => setOpen('')}>F2</button>}
      {f4 && <button type="button" className="key f4" tabIndex={-1} title="F4 — New" onClick={f4}>F4</button>}
      {/* name box, left out when the name only repeats the code (exchange NSE : NSE) */}
      {nameKey && !(row && String(row[nameKey] ?? '').trim().toUpperCase() === String(value ?? '').trim().toUpperCase()) &&
        <input className="name ro" readOnly tabIndex={-1} value={row ? String(row[nameKey] ?? '') : ''} />}
      {open != null && <HelpList title={title} cols={columns} rows={rows} initial={open} onClose={() => { setOpen(null); refocus(); }}
        onPick={r => { onChange(String(r[codeKey]), r); setOpen(null); refocus(); }} />}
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
  useEffect(() => resetPageZoom, []);   // leaving the report: undo a pinch-zoom of the page
  return (
    <div className="viewer">
      <div className="viewer-bar">
        <span className="t">{title}</span>
        <button onClick={() => window.print()}><Icon name="printer" size={14} /> Print</button>
        <button onClick={onClose}>Close<span className="d-only"> (Esc)</span></button>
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

/* ---- FMT Pro message box: a question or a notice with Yes / No / OK.
   The default button has the focus (FMT Pro asks "Are you Sure to Delete ?" with No as default). */
export interface MsgBoxBtn { t: string; on: () => void; def?: boolean }
export function MsgBox({ title, text, btns, icon = 'q' }: { title: string; text: string; btns: MsgBoxBtn[]; icon?: 'q' | 'i' | '!' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bs = Array.from(ref.current?.querySelectorAll('button') || []);
    (bs[btns.findIndex(b => b.def)] || bs[0])?.focus();
  }, []);
  const plain = (t: string) => t.replace('&', '').toLowerCase();
  const esc = btns.find(b => /^(no|ok|cancel)$/.test(plain(b.t))) || btns[btns.length - 1];
  return (
    <div className="overlay" onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); esc.on(); return; }
      const hot = btns.find(b => /&(.)/.test(b.t) && b.t.match(/&(.)/)![1].toLowerCase() === e.key.toLowerCase());
      if (hot && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); hot.on(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const bs = Array.from(ref.current?.querySelectorAll('button') || []); const i = bs.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault(); bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]?.focus();
      }
    }}>
      <div className="dialog msgbox" style={{ width: 380 }} ref={ref}>
        <div className="dialog-head">{title}</div>
        <div className="dialog-body"><div className="mb-row"><span className={'mb-ico ' + icon}>{icon === 'q' ? '?' : icon === '!' ? '!' : 'i'}</span><span>{text}</span></div></div>
        <div className="dialog-foot">{btns.map(b => <button key={b.t} className={b.def ? 'primary' : ''}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); b.on(); } }}
          onClick={b.on}><AK t={b.t} /></button>)}</div>
      </div>
    </div>
  );
}

/* ---- data grid used by reports & lists ---- */
export type Cell = string | number | null | undefined | { n: number; m?: 1 };
export function DataGrid({ cols, rows, tot, height, paper, onRow, rowTitle }: { cols: string[]; rows: Cell[][]; tot?: Cell[]; height?: number | string; paper?: boolean; onRow?: (i: number) => void; rowTitle?: string }) {
  const isNumCol = (c: string) => /qty|lot|value|debit|credit|profit|brok|stt|exch|stamp|gst|amt|bal|rate|premium|turnover|interest|shortfall|excess|required|collected|holding|strike|mtm|amount|charges/i.test(c);
  const signed = (j: number) => /profit|net|mtm|bal|differ|short|excess|p\/l/i.test(cols[j] || '');
  const cell = (c: Cell, j: number) => (c && typeof c === 'object')
    ? <td key={j} className={'num ' + (signed(j) ? cls(c.n) : '')}>{c.m ? money(c.n) : c.n}</td>
    : <td key={j} className={typeof c === 'number' ? 'num' : ''}>{String(c ?? '')}</td>;
  const table = (
    <table className={paper ? '' : 'grid'}>
      <thead><tr>{cols.map(c => <th key={c} className={isNumCol(c) ? 'num' : ''}>{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i} className={onRow ? 'pick' : undefined} title={onRow ? rowTitle : undefined} onClick={onRow ? () => onRow(i) : undefined}>{r.map(cell)}</tr>)}
        {tot && <tr className="totrow">{tot.map(cell)}</tr>}
        {!rows.length && <tr className="empty"><td colSpan={cols.length}>No data</td></tr>}
      </tbody>
    </table>
  );
  return paper ? table : <div className="gwrap" style={{ maxHeight: height || '62vh' }}>{table}</div>;
}
