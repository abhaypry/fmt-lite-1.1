// Market Watch: free NSE / MCX / NCDEX quotes, laid out like a broker app's watch list.
//  - My list: TradingView's public scanner (scanner.tradingview.com), called straight from the
//    browser (it allows any origin; a text/plain body needs no CORS pre-flight). NSE is 15 min
//    delayed there, MCX / NCDEX near real time.
//  - NCDEX Buy/Sell: the exchange's own Live Quotes page, read by our API (/api/market/ncdex),
//    with best buy / best sell.
// The symbol list is kept per device in localStorage.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Win } from './fmt';
import { Icon } from './Icons';
import { api } from '../api';

type Exch = 'NSE' | 'MCX' | 'NCDEX';
type Tab = 'ALL' | Exch;
const EXCH: Exch[] = ['NSE', 'MCX', 'NCDEX'];
const KEY = 'fmt_watch';
const DEFAULT = [
  'NSE:NIFTY', 'NSE:BANKNIFTY', 'NSE:RELIANCE', 'NSE:HDFCBANK', 'NSE:TCS',
  'MCX:GOLD1!', 'MCX:SILVER1!', 'MCX:CRUDEOIL1!', 'MCX:NATURALGAS1!', 'MCX:COPPER1!',
  'NCDEX:DHANIYA1!', 'NCDEX:JEERAUNJHA1!', 'NCDEX:GUARSEED101!', 'NCDEX:CASTOR1!',
];
// index strip at the top
const INDEX: [string, string][] = [['NSE:NIFTY', 'NIFTY'], ['NSE:BANKNIFTY', 'BANK NIFTY'], ['MCX:GOLD1!', 'MCX GOLD']];
const COLS = ['name', 'description', 'close', 'change', 'change_abs', 'open', 'high', 'low', 'volume', 'update_mode', 'pricescale'];

interface Quote {
  t: string; ex: Exch; name: string; desc: string; ltp: number; pct: number; chg: number;
  open: number; high: number; low: number; vol: number; delayed: boolean; dec: number;
}

const scanUrl = (ex: Exch) => `https://scanner.tradingview.com/${ex === 'NSE' ? 'india' : 'futures'}/scan`;
async function scan(ex: Exch, body: any): Promise<Quote[]> {
  const r = await fetch(scanUrl(ex), { method: 'POST', body: JSON.stringify({ columns: COLS, ...body }) });   // string body → text/plain
  if (!r.ok) throw new Error(`Quote server answered ${r.status}`);
  const j = await r.json();
  return (j.data || []).map((x: any): Quote => {
    const d = x.d, ps = d[10] || 100;
    return {
      t: x.s, ex: x.s.split(':')[0], name: d[0], desc: d[1], ltp: d[2], pct: d[3], chg: d[4],
      open: d[5], high: d[6], low: d[7], vol: d[8], delayed: String(d[9] || '').startsWith('delayed'),
      // NSE always 2 decimals; MCX / NCDEX as the contract's tick
      dec: x.s.startsWith('NSE:') ? 2 : Math.max(0, Math.round(Math.log10(ps))),
    };
  });
}
/** Every running near-month contract of an exchange (MCX:GOLD1!, NCDEX:DHANIYA1!, …), A→Z. */
async function allContracts(ex: Exch): Promise<string[]> {
  const r = await scan(ex, { filter: [{ left: 'exchange', operation: 'equal', right: ex }, { left: 'name', operation: 'match', right: '1!' }], range: [0, 300] });
  return r.filter(q => q.name.endsWith('1!')).map(q => q.t).sort();
}
async function search(tab: Tab, s: string): Promise<Quote[]> {
  const by = (exs: Exch[], market: Exch) => scan(market, {
    filter: [{ left: 'exchange', operation: 'in_range', right: exs }, { left: 'name', operation: 'match', right: s }],
    sort: { sortBy: 'volume', sortOrder: 'desc' }, range: [0, 30],
  });
  const parts = await Promise.all([
    tab === 'ALL' || tab === 'NSE' ? by(['NSE'], 'NSE') : Promise.resolve([]),
    tab !== 'NSE' ? by(tab === 'ALL' ? ['MCX', 'NCDEX'] : [tab], 'MCX') : Promise.resolve([]),
  ]);
  // running contracts (GOLD1!) first
  return parts.flat().sort((a, b) => +b.name.endsWith('1!') - +a.name.endsWith('1!'));
}

const load = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(v) ? v : DEFAULT; } catch { return DEFAULT; } };
const fmt = (n: number | null | undefined, dec = 2) => n == null || isNaN(n) ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const sign = (n: number) => (n > 0 ? '+' : '');
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'dn' : '');
// GOLD1! (TradingView's running near-month contract) → GOLD; GUARSEED101! → GUARSEED10
const short = (n: string) => n.replace(/1!$/, '');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const expShort = (d: string) => { const [y, m, dd] = d.split('-'); return m ? `${dd}-${MON[+m - 1]}-${y.slice(2)}` : d; };
const expLong = (d: string) => { const [y, m, dd] = d.split('-'); return m ? `${dd} ${MON[+m - 1]} ${y}` : d; };

/** Remembers the last price of each key and says which ones just moved (for a short flash). */
function useTicks() {
  const prev = useRef<Record<string, number>>({});
  const [flash, setFlash] = useState<Record<string, 'up' | 'dn'>>({});
  const track = useCallback((items: [string, number][]) => {
    const f: Record<string, 'up' | 'dn'> = {};
    for (const [k, v] of items) {
      const p = prev.current[k];
      if (p != null && v !== p) f[k] = v > p ? 'up' : 'dn';
      prev.current[k] = v;
    }
    setFlash(f);
    if (Object.keys(f).length) setTimeout(() => setFlash({}), 900);
  }, []);
  return [flash, track] as const;
}

/** One watch-list line: name + tag / sub-line on the left, price ▲▼ / change on the right. */
function Row({ name, tag, tagCls, sub, price, chg, pct, flash, onClick, edit, dragKey, dragging }:
  { name: any; tag?: string; tagCls?: string; sub: any; price: string; chg: number | null; pct: number | null; flash?: string; onClick?: () => void; edit?: any; dragKey?: string; dragging?: boolean }) {
  const t = tone(chg ?? 0);
  return (
    <div className={'wq-row' + (onClick ? ' tap' : '') + (dragging ? ' drag' : '')} onClick={onClick} data-wq={dragKey}>
      <div className="wq-l">
        <div className="wq-n">{name}{tag && <span className={'wq-tag ' + (tagCls || '')}>{tag}</span>}</div>
        <div className="wq-s">{sub}</div>
      </div>
      {edit || <div className="wq-r">
        <div className={'wq-p ' + t + (flash ? ' fl-' + flash : '')}>{price}{t && <i>{t === 'up' ? '▲' : '▼'}</i>}</div>
        <div className="wq-c">{chg == null ? '' : <>{sign(chg)}{chg.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ({sign(pct ?? 0)}{fmt(pct)}%)</>}</div>
      </div>}
    </div>
  );
}

export function WatchList() {
  const [list, setList] = useState<string[]>(load);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [tab, setTab] = useState<Tab>(() => { const t = localStorage.getItem(KEY + '_tab') as Tab; return (['ALL', ...EXCH] as string[]).includes(t) ? t : 'ALL'; });
  const [mode, setMode] = useState<'list' | 'bs'>(() => (localStorage.getItem(KEY + '_mode') === 'bs' ? 'bs' : 'list'));
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [at, setAt] = useState<Date | null>(null);
  const [q, setQ] = useState('');
  const [flash, track] = useTicks();
  // own names for symbols (Edit → tap the name), kept per device like the list
  const [names, setNames] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(KEY + '_names') || '{}') || {}; } catch { return {}; } });
  useEffect(() => { localStorage.setItem(KEY + '_names', JSON.stringify(names)); }, [names]);
  const rename = (t: string, v: string) => setNames(n => { const m = { ...n }; if (v.trim()) m[t] = v; else delete m[t]; return m; });
  const [drag, setDrag] = useState<string | null>(null);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(list)); }, [list]);
  useEffect(() => { localStorage.setItem(KEY + '_tab', tab); localStorage.setItem(KEY + '_mode', mode); }, [tab, mode]);

  const refresh = useCallback(async () => {
    const tickers = [...new Set([...INDEX.map(i => i[0]), ...list])];
    try {
      const nse = tickers.filter(t => t.startsWith('NSE:')), fut = tickers.filter(t => !t.startsWith('NSE:'));
      const parts = await Promise.all([
        nse.length ? scan('NSE', { symbols: { tickers: nse } }) : [],
        fut.length ? scan('MCX', { symbols: { tickers: fut } }) : [],
      ]);
      const m: Record<string, Quote> = {};
      for (const x of parts.flat()) m[x.t] = x;
      track(Object.values(m).map(x => [x.t, x.ltp]));
      setQuotes(m); setErr(''); setAt(new Date());
    } catch (e: any) {
      setErr(navigator.onLine ? (e.message || 'Could not load prices') : 'No internet connection');
    }
  }, [list, track]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) refresh(); }, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  const add = (t: string) => setList(l => (l.includes(t) ? l : [...l, t]));
  const remove = (t: string) => setList(l => l.filter(x => x !== t));
  // move among the lines on screen (a tab shows one exchange: the next line there may be far away in the whole list)
  const move = (t: string, d: -1 | 1) => setList(l => {
    const shown = l.filter(x => tab === 'ALL' || x.startsWith(tab + ':'));
    const k = shown.indexOf(t), u = shown[k + d];
    if (k < 0 || !u) return l;
    const n = [...l], i = n.indexOf(t), j = n.indexOf(u);
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  // drag the ≡ handle (mouse or finger): the line follows the pointer
  const dragTo = (t: string, over: string) => setList(l => {
    if (t === over) return l;
    const n = l.filter(x => x !== t), j = n.indexOf(over);
    if (j < 0) return l;
    n.splice(l.indexOf(over) > l.indexOf(t) ? j + 1 : j, 0, t); return n;
  });
  const startDrag = (t: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    setDrag(t);
    const mv = (ev: PointerEvent) => {
      const el = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-wq]') as HTMLElement | null;
      const over = el?.dataset.wq;
      if (over) dragTo(t, over);
    };
    const up = () => { setDrag(null); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  const addAll = async (ex: Exch) => {
    setBusy(true);
    try { const all = await allContracts(ex); setList(l => [...l, ...all.filter(t => !l.includes(t))]); setTab(ex); setMode('list'); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const rows = list.filter(t => tab === 'ALL' || t.startsWith(tab + ':'));
  const count = (e: Exch) => list.filter(t => t.startsWith(e + ':')).length;

  return (
    <Win title="Market Watch" size="wide">
      <div className="wq">
        <div className="wq-head">
          <span className="wq-title">Watchlist <b>{mode === 'bs' ? 'NCDEX' : tab === 'ALL' ? 'All' : tab}</b></span>
          <label className="wq-search">
            <Icon name="search" size={15} />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" />
          </label>
        </div>

        <div className="wq-idx">
          {INDEX.map(([t, label]) => {
            const x = quotes[t];
            return (
              <div key={t} className="wq-ix">
                <div className="wq-ixn">{label}</div>
                <div className={'wq-ixp ' + tone(x?.chg ?? 0)}>{x ? fmt(x.ltp, x.dec) : '—'}{x && tone(x.chg) && <i>{x.chg > 0 ? '▲' : '▼'}</i>}</div>
                <div className="wq-ixc">{x && <>{sign(x.chg)}{fmt(x.chg, x.dec)} ({sign(x.pct)}{fmt(x.pct)}%)</>}</div>
              </div>
            );
          })}
        </div>

        {q.trim().length >= 2 ? <SearchResults tab={tab} q={q.trim().toUpperCase()} have={list} onAdd={add} onDone={() => setQ('')} /> : <>
          <div className="wq-tabs">
            <div className="wq-seg">
              {(['ALL', ...EXCH] as Tab[]).map(e => (
                <button key={e} type="button" className={tab === e && mode === 'list' ? 'on' : ''} onClick={() => { setTab(e); setMode('list'); }}>
                  {e}<small>{e === 'ALL' ? list.length : count(e)}</small>
                </button>
              ))}
            </div>
            <div className="wq-seg">
              <button type="button" className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')}>LTP</button>
              <button type="button" className={mode === 'bs' ? 'on' : ''} onClick={() => setMode('bs')} title="NCDEX best buy / best sell"><span className="wq-lg">BUY/SELL</span><span className="wq-sm">B/S</span></button>
            </div>
          </div>

          {mode === 'bs' ? <NcdexLive /> : <>
            <div className="wq-links">
              <button type="button" onClick={() => addAll('MCX')} disabled={busy}>+ All MCX</button>
              <button type="button" onClick={() => addAll('NCDEX')} disabled={busy}>+ All NCDEX</button>
              <button type="button" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button>
              <span className="wq-sp" />
              <span className="wq-at">{busy ? 'Loading…' : at ? at.toLocaleTimeString('en-IN') : ''}</span>
            </div>
            {err && <div className="wq-err">{err}</div>}
            <div className="wq-list">
              {rows.map(t => {
                const x = quotes[t], [ex, sym] = t.split(':');
                return (
                  <Row key={t} dragKey={t} dragging={drag === t}
                    name={edit ? <input className="wq-name" value={names[t] ?? short(x?.name || sym)} title="Rename"
                      onChange={e => rename(t, e.target.value)} onBlur={e => { if (!e.target.value.trim()) rename(t, ''); }} />
                      : names[t] || short(x?.name || sym)} tag={ex + (x?.delayed ? ' · 15m' : '')} tagCls={ex.toLowerCase()}
                    sub={names[t] ? short(x?.name || sym) + (x?.desc ? ' · ' + x.desc : '') : x?.desc || (at ? 'no data' : '…')} price={x ? fmt(x.ltp, x.dec) : '—'} chg={x?.chg ?? null} pct={x?.pct ?? null}
                    flash={flash[t]}
                    edit={edit && <div className="wq-edit">
                      <span className="wq-grip" title="Drag to move" onPointerDown={startDrag(t)}>≡</span>
                      <button type="button" title="Move up" onClick={() => move(t, -1)}>▲</button>
                      <button type="button" title="Move down" onClick={() => move(t, 1)}>▼</button>
                      <button type="button" className="danger" title="Remove" onClick={() => remove(t)}>×</button>
                    </div>} />
                );
              })}
              {!rows.length && <div className="wq-empty">No symbols here. Use Search above, or + All MCX / + All NCDEX.</div>}
            </div>
            <div className="wq-note">
              <span>NSE 15 min delayed · MCX / NCDEX near real time · Source: TradingView, for reference only</span>
              {edit && <button type="button" onClick={() => { if (confirm('Reset the watch list to the default symbols?')) { setList(DEFAULT); setNames({}); } }}>Reset list</button>}
            </div>
          </>}
        </>}
      </div>
    </Win>
  );
}

/** Search results: tap a line to add it to the list. */
function SearchResults({ tab, q, have, onAdd, onDone }: { tab: Tab; q: string; have: string[]; onAdd: (t: string) => void; onDone: () => void }) {
  const [res, setRes] = useState<Quote[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stop = false;
    setRes(null);
    const id = setTimeout(() => search(tab, q).then(r => { if (!stop) { setRes(r); setErr(''); } }, e => { if (!stop) setErr(e.message); }), 300);
    return () => { stop = true; clearTimeout(id); };
  }, [tab, q]);
  return <>
    <div className="wq-links"><span className="wq-at">Searching {tab === 'ALL' ? 'NSE, MCX, NCDEX' : tab} · tap to add</span><span className="wq-sp" /><button type="button" onClick={onDone}>Close</button></div>
    {err && <div className="wq-err">{err}</div>}
    <div className="wq-list">
      {res === null && !err && <div className="wq-empty">Searching…</div>}
      {res?.length === 0 && <div className="wq-empty">Nothing found for “{q}”</div>}
      {res?.map(x => {
        const inList = have.includes(x.t);
        return <Row key={x.t} name={short(x.name)} tag={x.ex} tagCls={x.ex.toLowerCase()} sub={x.desc} price={fmt(x.ltp, x.dec)} chg={x.chg} pct={x.pct}
          onClick={() => onAdd(x.t)}
          edit={<div className="wq-edit"><span className="wq-pp">{fmt(x.ltp, x.dec)}</span>
            <span className={'wq-add' + (inList ? ' added' : '')} title={inList ? 'In your list' : 'Add'}>{inList ? <Icon name="check" size={14} /> : '+'}</span></div>} />;
      })}
    </div>
  </>;
}

/* ---------------- NCDEX Buy/Sell: the exchange's own quotes, with best buy / best sell ---------------- */
interface NQ { symbol: string; name: string; expiry: string; open: number; low: number; ltp: number; high: number; prev: number;
  chg: number; pct: number; atp: number; spot: number; spotAt: string; buy: number; sell: number; oi: number }
const px = (n: number | null) => (n ? n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : '—');   // 0 = no order on that side

function NcdexLive() {
  const [rows, setRows] = useState<NQ[]>([]);
  const [at, setAt] = useState(0);
  const [err, setErr] = useState('');
  const [exp, setExp] = useState(() => localStorage.getItem(KEY + '_exp') || 'near');   // 'near' | 'all' | yyyy-mm-dd
  const [open, setOpen] = useState(false);
  const [flash, track] = useTicks();
  useEffect(() => { localStorage.setItem(KEY + '_exp', exp); }, [exp]);

  const pull = useCallback(async () => {
    try {
      const r = await api.ncdex();
      track((r.rows as NQ[]).map(x => [x.symbol + x.expiry, x.ltp]));
      setRows(r.rows); setAt(r.at); setErr('');
    } catch (e: any) { setErr(navigator.onLine ? e.message || 'Could not load NCDEX quotes' : 'No internet connection'); }
  }, [track]);
  useEffect(() => { pull(); }, [pull]);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) pull(); }, 3000);
    return () => clearInterval(id);
  }, [pull]);

  const expiries = useMemo(() => [...new Set(rows.map(r => r.expiry))].sort(), [rows]);
  const shown = useMemo(() => {
    const sorted = [...rows].sort((a, b) => a.symbol.localeCompare(b.symbol) || a.expiry.localeCompare(b.expiry));
    if (exp === 'all') return sorted;
    if (exp !== 'near') return sorted.filter(r => r.expiry === exp);
    const seen = new Set<string>();
    return sorted.filter(r => !seen.has(r.symbol) && seen.add(r.symbol));
  }, [rows, exp]);
  const expLabel = exp === 'near' ? 'Near month' : exp === 'all' ? 'All' : expLong(exp);

  return <>
    <div className="wq-links">
      <span className="wq-at">{at ? 'NCDEX ' + new Date(at).toLocaleTimeString('en-IN') : 'Loading…'}</span>
      <span className="wq-sp" />
      <div className="wq-exp">
        <button type="button" onClick={() => setOpen(!open)}><small>Expiry</small><b>{expLabel}</b><Icon name="chevron" size={12} /></button>
        {open && <div className="wq-menu">
          {[['near', 'Near month'], ['all', 'All expiries'], ...expiries.map(e => [e, expLong(e)])].map(([v, l]) => (
            <button key={v} type="button" className={exp === v ? 'on' : ''} onClick={() => { setExp(v); setOpen(false); }}>{l}</button>
          ))}
        </div>}
      </div>
    </div>
    {err && <div className="wq-err">{err}</div>}
    <div className="wq-list">
      {shown.map(x => {
        const k = x.symbol + x.expiry;
        return <Row key={k} name={x.symbol} tag="NCDEX" tagCls="ncdex"
          sub={<>{expShort(x.expiry)} <span className="wq-b">B {px(x.buy)}</span> <span className="wq-a">S {px(x.sell)}</span></>}
          price={px(x.ltp)} chg={x.chg} pct={x.pct} flash={flash[k]} />;
      })}
      {!shown.length && !err && <div className="wq-empty">Loading NCDEX quotes…</div>}
    </div>
    <div className="wq-note"><span>B = best buy (bid) · S = best sell (offer) · — = no order · Source: ncdex.com Live Quotes, every 3 s</span></div>
  </>;
}
