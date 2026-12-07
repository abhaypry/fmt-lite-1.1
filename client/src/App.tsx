import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, Ctx } from './api';
import { MENU, MenuNode, TOOLBAR1, TOOLBAR2, ToolBtn } from './menu';
import { MasterGrid } from './components/MasterGrid';
import { WinCtx } from './components/fmt';
import { Dashboard, RateRegister, Trades, Options, PositionAction, Margins, Demat, Voucher, Settlement, Reports, Import, Backup, Calc, BankData, OptionPosting, ChangePassword, Utility, Planned } from './pages';

/* ---------------- theme (light / dark) ---------------- */
function useTheme() {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('fmt_theme') || 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('fmt_theme', theme); }, [theme]);
  return [theme, () => setTheme(t => (t === 'light' ? 'dark' : 'light'))] as const;
}
function ThemeBtn({ theme, toggle }: { theme: string; toggle: () => void }) {
  return <button className="sm" title="Switch light / dark theme" onClick={toggle}>{theme === 'light' ? '☾ Dark' : '☀ Light'}</button>;
}

export default function App() {
  const [theme, toggle] = useTheme();
  const [user, setUser] = useState<any>(() => JSON.parse(sessionStorage.getItem('fmt_user') || 'null'));
  const [ctx, setCtx] = useState<Ctx | null>(() => JSON.parse(sessionStorage.getItem('fmt_ctx') || 'null'));
  const [companies, setCompanies] = useState<any[] | null>(null); // null = not loaded yet
  useEffect(() => { if (user) api.companies().then(setCompanies).catch(() => {}); }, [user]);

  const themeBtn = <ThemeBtn theme={theme} toggle={toggle} />;
  if (!user) return <Login themeBtn={themeBtn} onDone={u => { setUser(u); sessionStorage.setItem('fmt_user', JSON.stringify(u)); }} />;
  if (!ctx) return <PickCompany themeBtn={themeBtn} user={user} companies={companies}
    onCreated={() => api.companies().then(setCompanies)}
    onExit={() => { sessionStorage.clear(); setUser(null); }}
    onDone={c => { setCtx(c); sessionStorage.setItem('fmt_ctx', JSON.stringify(c)); }} />;
  return <Shell themeBtn={themeBtn} user={user} ctx={ctx} companies={companies || []}
    onLogout={() => { sessionStorage.clear(); setUser(null); setCtx(null); }}
    onSwitch={() => { sessionStorage.removeItem('fmt_ctx'); setCtx(null); }} />;
}

/* ---------------- Login Screen ---------------- */
function SplashSide({ children }: { children?: any }) {
  return (
    <div className="splash-side">
      {children}
      <div className="brand">FMT</div>
      <div className="credit">Broker back-office for MCX · NCDEX · NSE · BSE<br />Web edition</div>
    </div>
  );
}
function Login({ onDone, themeBtn }: { onDone: (u: any) => void; themeBtn: any }) {
  const [u, setU] = useState('Administrator');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: any) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onDone(await api.login(u, p)); } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>Forward Market Trading System</h1><span className="ver">FMT Lite 1.1</span><span style={{ marginLeft: 'auto' }}>{themeBtn}</span></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={go}>
            <div className="dlg-title">🔐 Login Screen</div>
            <div className="kv">
              <label>User Id / Name</label><input value={u} onChange={e => setU(e.target.value)} autoFocus />
              <label>Password</label><input type="password" value={p} onChange={e => setP(e.target.value)} />
            </div>
            {err && <div className="err" style={{ marginLeft: 132 }}>{err}</div>}
            <div className="right" style={{ marginTop: 18 }}>
              <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'OK'}</button>
            </div>
            {import.meta.env.DEV && <div className="muted" style={{ fontSize: 11, marginTop: 18 }}>Local dev login: user <b>Administrator</b>, password <b>admin</b></div>}
          </form>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Company Selection ---------------- */
// Indian financial year (Apr–Mar) containing today: { yr: '2627', yrName: '2026-2027', ... }
function currentFY() {
  const d = new Date(), y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { yr: `${String(y).slice(2)}${String(y + 1).slice(2)}`, yrName: `${y}-${y + 1}`, opdt: `${y}-04-01`, cldt: `${y + 1}-03-31` };
}

function NewCompany({ user, themeBtn, first, onCancel, onCreated }: any) {
  const [f, setF] = useState({ co: '01', name: '', city: '', ...currentFY(), demo: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  async function go(e: any) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api.createCompany(f); onCreated(f.co); } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>New Company</h1><span className="ver">Welcome, {user.US_NAME}</span><span style={{ marginLeft: 'auto' }}>{themeBtn}</span></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={go}>
            {first && <div className="muted" style={{ marginBottom: 12 }}>No company exists yet. Create the first one to start.</div>}
            <div className="kv">
              <label>Company Code</label><input value={f.co} onChange={set('co')} maxLength={5} required autoFocus />
              <label>Company Name</label><input value={f.name} onChange={set('name')} required />
              <label>City</label><input value={f.city} onChange={set('city')} />
              <label>Year Code</label><input value={f.yr} onChange={set('yr')} maxLength={4} required />
              <label>Year Name</label><input value={f.yrName} onChange={set('yrName')} required />
              <label>Year From</label><input type="date" value={f.opdt} onChange={set('opdt')} required />
              <label>Year To</label><input type="date" value={f.cldt} onChange={set('cldt')} required />
              <label>Demo Data</label><span><input type="checkbox" checked={f.demo} onChange={set('demo')} /> add sample clients, contracts and accounts</span>
            </div>
            {err && <div className="err" style={{ marginLeft: 132 }}>{err}</div>}
            <div className="right" style={{ marginTop: 22 }}>
              <button className="primary" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
              <button type="button" onClick={onCancel}>{first ? 'Exit' : 'Cancel'}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function PickCompany({ user, companies, onDone, onExit, onCreated, themeBtn }: any) {
  const [co, setCo] = useState('');
  const [years, setYears] = useState<any[]>([]);
  const [yr, setYr] = useState('');
  const [adding, setAdding] = useState(false);
  const list: any[] = companies || [];
  useEffect(() => { if (!co && list[0]) setCo(list[0].CO_CODE); }, [companies]);
  useEffect(() => { if (co) api.years(co).then((y: any[]) => { setYears(y); setYr(y[0]?.YR_CODE || ''); }); }, [co]);
  const first = companies !== null && !list.length;
  if (adding || first) return <NewCompany user={user} themeBtn={themeBtn} first={first}
    onCancel={first ? onExit : () => setAdding(false)}
    onCreated={async (c: string) => { await onCreated(); setCo(c); setAdding(false); }} />;
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>Company Selection</h1><span className="ver">Welcome, {user.US_NAME}</span><span style={{ marginLeft: 'auto' }}>{themeBtn}</span></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={e => { e.preventDefault(); if (co && yr) onDone({ co, yr, user: user.US_CODE }); }}>
            <div className="kv">
              <label>Company</label>
              <select value={co} onChange={e => setCo(e.target.value)} autoFocus>
                {list.map((c: any) => <option key={c.CO_CODE} value={c.CO_CODE}>{c.CO_CODE} - {c.CO_NAME}</option>)}</select>
              <label>Select Year</label>
              <select value={yr} onChange={e => setYr(e.target.value)}>
                {years.map((y: any) => <option key={y.YR_CODE} value={y.YR_CODE}>{y.YR_NAME || y.YR_CODE}</option>)}</select>
            </div>
            <div className="right" style={{ marginTop: 22 }}>
              <button className="primary" disabled={!co || !yr}><u className="ak">S</u>elect</button>
              {user.US_LEVEL === '9' && <button type="button" onClick={() => setAdding(true)}>New Company</button>}
              <button type="button" onClick={onExit}>E<u className="ak">x</u>it</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ---------------- MDI shell ---------------- */
interface Tab { id: string; view: string; label: string }

function Shell({ user, ctx, companies, onLogout, onSwitch, themeBtn }: any) {
  const company = companies.find((c: any) => c.CO_CODE === ctx.co);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string>('');

  const open = useCallback((view: string, label: string) => {
    if (view === '__exit') { onLogout(); return; }
    if (view === '__switch') { onSwitch(); return; }
    const id = view + '|' + label;
    setTabs(t => (t.some(x => x.id === id) ? t : [...t, { id, view, label }]));
    setActive(id);
  }, [onLogout, onSwitch]);
  const close = useCallback((id: string) => {
    setTabs(t => {
      const i = t.findIndex(x => x.id === id);
      const next = t.filter(x => x.id !== id);
      setActive(a => (a === id ? (next[i] || next[i - 1])?.id || '' : a));
      return next;
    });
  }, []);

  // F12 = calculator (as in FMT), Ctrl+F4 = close window
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'F12') { e.preventDefault(); open('calc', 'Calculator'); }
      if (e.key === 'F4' && e.ctrlKey && active) { e.preventDefault(); close(active); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [open, close, active]);

  const menu: MenuNode[] = useMemo(() => [...MENU, { label: 'EXIT', children: [
    { label: 'Change Company / Year', view: '__switch' },
    { label: 'Log Out', view: '__exit' },
  ] }], []);
  const month = new Date().toLocaleString('en-IN', { month: '2-digit' });

  return (
    <div className="shell">
      <MenuBar menu={menu} onPick={open} right={<>{themeBtn}</>} />
      <ToolRow cls="toolbar1" items={TOOLBAR1} onPick={open} onExit={onLogout} />
      <ToolRow cls="toolbar2" items={TOOLBAR2} onPick={open} />
      <div className="tabs">
        <div className={'tab' + (!active ? ' active' : '')} onClick={() => setActive('')}><span>⌂ Home</span></div>
        {tabs.map(t => (
          <div key={t.id} className={'tab' + (t.id === active ? ' active' : '')} onClick={() => setActive(t.id)} title={t.label}>
            <span>{t.label}</span>
            <button className="x" title="Close (Ctrl+F4)" onClick={e => { e.stopPropagation(); close(t.id); }}>×</button>
          </div>
        ))}
      </div>
      <div className="workspace">
        {!active && <Dashboard ctx={ctx} company={company} onOpen={open} />}
        {tabs.map(t => (
          <div key={t.id} className="mdi-window" style={{ display: t.id === active ? undefined : 'none' }}>
            <WinCtx.Provider value={{ close: () => close(t.id), open }}>
              <Screen view={t.view} label={t.label} ctx={ctx} />
            </WinCtx.Provider>
          </div>
        ))}
      </div>
      <div className="statusbar">
        <div>{ctx.co}</div>
        <div style={{ minWidth: 180 }}>{company?.CO_NAME}</div>
        <div>FY<b>{ctx.yr}</b></div>
        <div>User<b>{user.US_CODE || user.US_NAME}</b></div>
        <div>FNOSUD</div>
        <div>{month}</div>
        <div className="grow">{tabs.find(t => t.id === active)?.label || 'Ready'}</div>
        <div>F2 Help List · Alt+letter buttons · F12 Calculator</div>
      </div>
    </div>
  );
}

function Screen({ view, label, ctx }: { view: string; label: string; ctx: Ctx }) {
  if (view.startsWith('m:')) return <MasterGrid table={view.slice(2)} ctx={ctx} />;
  if (view === 'rates') return <RateRegister ctx={ctx} />;
  if (view === 'trades') return <Trades ctx={ctx} title={label} />;
  if (view === 'opening') return <Trades ctx={ctx} opening />;
  if (view.startsWith('options:')) return <Options ctx={ctx} segment={view.split(':')[1]} />;
  if (view.startsWith('posaction:')) return <PositionAction ctx={ctx} mode={view.split(':')[1] as 'C' | 'D'} />;
  if (view === 'margins') return <Margins ctx={ctx} />;
  if (view === 'demat') return <Demat ctx={ctx} />;
  if (view === 'bankdata') return <BankData ctx={ctx} />;
  if (view.startsWith('voucher:')) return <Voucher ctx={ctx} dbCode={view.split(':')[1]} />;
  if (view === 'settle') return <Settlement ctx={ctx} title={label} />;
  if (view === 'optsettle') return <OptionPosting ctx={ctx} />;
  if (view === 'changepw') return <ChangePassword ctx={ctx} />;
  if (view.startsWith('util:')) return <Utility ctx={ctx} action={view.slice(5)} />;
  if (view.startsWith('rptdb:')) return <Reports ctx={ctx} kind="dbook" arg={view.split(':')[1]} label={label} />;
  if (view.startsWith('rpt:')) return <Reports ctx={ctx} kind={view.split(':')[1]} label={label} />;
  if (view.startsWith('import:')) return <Import ctx={ctx} excnCode={view.split(':')[1]} />;
  if (view === 'backup') return <Backup />;
  if (view === 'calc') return <Calc />;
  return <Planned label={label} />;
}

/* ---------------- menu bar with cascading dropdowns ---------------- */
function useOutside(ref: React.RefObject<HTMLElement>, fn: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fn(); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}
function MenuBar({ menu, onPick, right }: { menu: MenuNode[]; onPick: (v: string, l: string) => void; right?: any }) {
  const [open, setOpen] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const shut = useCallback(() => setOpen(-1), []);
  useOutside(ref, shut);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(-1);
      // Alt+M / Alt+T / Alt+R / Alt+U / Alt+I / Alt+E open the top menus
      if (e.altKey && !e.ctrlKey) {
        const i = menu.findIndex(m => m.label[0].toLowerCase() === e.key.toLowerCase());
        if (i >= 0 && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); setOpen(i); }
      }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [menu]);
  return (
    <div className="menubar" ref={ref}>
      <div className="logo">FMT <b>Lite</b></div>
      {menu.map((m, i) => (
        <div key={m.label} className={'mtop' + (open === i ? ' open' : '')}
          onMouseDown={() => setOpen(open === i ? -1 : i)} onMouseEnter={() => { if (open >= 0) setOpen(i); }}>
          <span><u className="ak">{m.label[0]}</u>{m.label.slice(1)}</span>
          {open === i && <DropList items={m.children || []} onPick={(v, l) => { setOpen(-1); onPick(v, l); }} />}
        </div>
      ))}
      <div className="spacer" />
      <div className="tool">{right}</div>
    </div>
  );
}
function DropList({ items, onPick }: { items: MenuNode[]; onPick: (v: string, l: string) => void }) {
  const [hover, setHover] = useState(-1);
  return (
    <div className="dd" onMouseDown={e => e.stopPropagation()}>
      {items.map((it, i) => (
        <div key={it.label + i} className={'mi' + (hover === i && it.children ? ' open' : '')}
          onMouseEnter={() => setHover(i)}
          onClick={() => { if (!it.children) onPick(it.view || 'planned:' + it.label, it.label); }}>
          <span>{it.label}</span>
          {it.children ? <span className="arw">▶</span> : it.sc ? <span className="sc">{it.sc}</span> : null}
          {it.children && hover === i && <DropList items={it.children} onPick={onPick} />}
        </div>
      ))}
    </div>
  );
}

/* ---------------- toolbars ---------------- */
function ToolRow({ cls, items, onPick, onExit }: { cls: string; items: ToolBtn[]; onPick: (v: string, l: string) => void; onExit?: () => void }) {
  const [open, setOpen] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const shut = useCallback(() => setOpen(-1), []);
  useOutside(ref, shut);
  return (
    <div className={cls} ref={ref}>
      {items.map((b, i) => (
        <div key={b.label} style={{ position: 'relative' }}>
          <button className={'tb' + (b.exit ? ' exit' : '')}
            onClick={() => b.exit ? onExit?.() : b.items ? setOpen(open === i ? -1 : i) : onPick(b.view!, b.label)}>
            {b.label}{b.items && <span className="caret">▼</span>}
          </button>
          {open === i && b.items && <DropList items={b.items} onPick={(v, l) => { setOpen(-1); onPick(v, l); }} />}
        </div>
      ))}
    </div>
  );
}
