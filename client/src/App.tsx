import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, Ctx, session } from './api';
import { MENU, MenuNode, TOOLBAR1, TOOLBAR2, ToolBtn } from './menu';
import { WinCtx, enterToNext } from './components/fmt';
import { AppLogo, Icon, Tile, iconFor } from './components/Icons';
import { Dashboard } from './pages';
import { Screen } from './screens';
import { MobileShell, useMobile, isNarrow, setViewPref, syncBars } from './mobile';

/* ---------------- theme (light / dark) ---------------- */
function useTheme() {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('fmt_theme') || 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('fmt_theme', theme); }, [theme]);
  return [theme, () => setTheme(t => (t === 'light' ? 'dark' : 'light'))] as const;
}

export default function App() {
  const [theme, toggle] = useTheme();
  const mobile = useMobile();
  const [user, setUser] = useState<any>(() => session.get('fmt_user'));
  const [ctx, setCtx] = useState<Ctx | null>(() => session.get('fmt_ctx'));
  const [companies, setCompanies] = useState<any[] | null>(null); // null = not loaded yet
  useEffect(() => { if (user) api.companies().then(setCompanies).catch(() => {}); }, [user]);

  // login / company screens: phone status bar takes the header colour
  useEffect(() => { if (mobile && !(user && ctx)) syncBars('--appbar', '--bg'); }, [mobile, user, ctx, theme]);
  if (!user) return <Login onDone={(u, remember) => { session.login(u, remember); setUser(u); }} />;
  if (!ctx) return <PickCompany user={user} companies={companies}
    onCreated={() => api.companies().then(setCompanies)}
    onExit={() => { session.clear(); setUser(null); }}
    onDone={c => { setCtx(c); session.set('fmt_ctx', c); }} />;
  const onLogout = () => { session.clear(); setUser(null); setCtx(null); };
  const onSwitch = () => { session.remove('fmt_ctx'); setCtx(null); };
  if (mobile) return <MobileShell user={user} ctx={ctx} companies={companies || []} theme={theme} toggleTheme={toggle}
    onLogout={onLogout} onSwitch={onSwitch} />;
  return <Shell theme={theme} toggleTheme={toggle} user={user} ctx={ctx} companies={companies || []} onLogout={onLogout} onSwitch={onSwitch} />;
}

/* ---------------- Login Screen ---------------- */
function SplashSide({ children }: { children?: any }) {
  return (
    <div className="splash-side">
      {children}
      <AppLogo size={56} /><div className="brand">Sodabook</div>
      <div className="credit">Broker back-office for MCX · NCDEX · NSE · BSE<br />Web edition</div>
    </div>
  );
}
function Login({ onDone }: { onDone: (u: any, remember: boolean) => void }) {
  const [signup, setSignup] = useState(false);
  const [done, setDone] = useState('');
  if (signup) return <Signup onCancel={() => setSignup(false)} onDone={code => { setDone(code); setSignup(false); }} />;
  return <LoginForm onDone={onDone} onSignup={() => { setDone(''); setSignup(true); }} created={done} />;
}
function LoginForm({ onDone, onSignup, created }: { onDone: (u: any, remember: boolean) => void; onSignup: () => void; created: string }) {
  const [u, setU] = useState(created || 'Administrator');
  const [p, setP] = useState('');
  const [remember, setRemember] = useState(() => localStorage.getItem('fmt_remember') !== 'N');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: any) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { localStorage.setItem('fmt_remember', remember ? 'Y' : 'N'); onDone(await api.login(u, p, remember), remember); } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>Broker Back Office</h1></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={go}>
            <div className="dlg-title"><Icon name="key" size={16} /> Login Screen</div>
            <div className="kv">
              <label>User Id / Name</label><input value={u} onChange={e => setU(e.target.value)} autoFocus />
              <label>Password</label><input type="password" value={p} onChange={e => setP(e.target.value)} />
              <span /><label className="remember"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember me on this device</label>
            </div>
            {created && !err && <div className="ok" style={{ marginLeft: 132 }}>Account <b>{created}</b> created. You can log in once the administrator approves it.</div>}
            {err && <div className="err" style={{ marginLeft: 132 }}>{err}</div>}
            <div className="right" style={{ marginTop: 18, gap: 8 }}>
              <button type="button" onClick={onSignup}>Create new account</button>
              <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'OK'}</button>
            </div>
            {import.meta.env.DEV && <div className="muted" style={{ fontSize: 11, marginTop: 18 }}>Local dev login: user <b>Administrator</b>, password <b>admin</b></div>}
          </form>
        </div>
        <AppCard />
      </div>
    </div>
  );
}
/* ---------------- New account (sign-up) ---------------- */
function Signup({ onCancel, onDone }: { onCancel: () => void; onDone: (code: string) => void }) {
  const [f, setF] = useState({ name: '', firm: '', mobile: '', email: '', user: '', pass: '', pass2: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
  async function go(e: any) {
    e.preventDefault(); setErr('');
    if (f.pass !== f.pass2) { setErr('The two passwords do not match'); return; }
    setBusy(true);
    try { const r = await api.signup({ name: f.name, firm: f.firm, mobile: f.mobile, email: f.email, user: f.user, pass: f.pass }); onDone(r.US_CODE); }
    catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>Broker Back Office</h1></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={go}>
            <div className="dlg-title"><Icon name="user" size={16} /> Create New Account</div>
            <div className="kv">
              <label>Your Name *</label><input value={f.name} onChange={set('name')} autoFocus required />
              <label>Firm / Company</label><input value={f.firm} onChange={set('firm')} />
              <label>Mobile</label><input type="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} />
              <label>E-mail</label><input type="email" value={f.email} onChange={set('email')} />
              <label>User Id *</label><input value={f.user} onChange={set('user')} autoCapitalize="none" autoComplete="username" required placeholder="3–20 letters / digits" />
              <label>Password *</label><input type="password" value={f.pass} onChange={set('pass')} autoComplete="new-password" required placeholder="at least 6 characters" />
              <label>Confirm Password *</label><input type="password" value={f.pass2} onChange={set('pass2')} autoComplete="new-password" required />
            </div>
            {err && <div className="err" style={{ marginLeft: 132 }}>{err}</div>}
            <div className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>The administrator approves new accounts before they can log in (Utility → Security Maintenance → Users &amp; Devices).</div>
            <div className="right" style={{ marginTop: 14, gap: 8 }}>
              <button type="button" onClick={onCancel}>Back to Login</button>
              <button className="primary" disabled={busy}>{busy ? 'Creating…' : 'Create Account'}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/** "Get the Android app" strip under the login form. Hidden inside the Android app itself. */
function AppCard() {
  const [ver, setVer] = useState('');
  const inApp = !!(window as any).FMTAndroid;
  useEffect(() => {
    if (inApp) return;
    fetch(`${import.meta.env.BASE_URL}android.json`, { cache: 'no-store' }).then(r => r.json()).then(j => setVer(j.versionName || '')).catch(() => {});
  }, [inApp]);
  if (inApp) return null;
  return (
    <a className="app-card" href={`${import.meta.env.BASE_URL}download.html`}>
      <Tile name="phone" tone="green" />
      <span className="app-txt"><b>Download Android app for phone</b><small>Sodabook{ver && ` v${ver}`} · free<span className="lbl"> · updates itself</span></small></span>
      <span className="app-go"><Icon name="download" size={15} /><span className="lbl">Download</span></span>
    </a>
  );
}

/* ---------------- Company Selection ---------------- */
// Indian financial year (Apr–Mar) containing today: { yr: '2627', yrName: '2026-2027', ... }
function currentFY() {
  const d = new Date(), y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { yr: `${String(y).slice(2)}${String(y + 1).slice(2)}`, yrName: `${y}-${y + 1}`, opdt: `${y}-04-01`, cldt: `${y + 1}-03-31` };
}

function NewCompany({ user, first, onCancel, onCreated }: any) {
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
        <div className="splash-head"><h1>New Company</h1><span className="ver">Welcome, {user.US_NAME}</span></div>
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

// year after the company's latest one, keeping its code style ('2026' or '2627')
function nextFY(years: any[]) {
  const last = years[years.length - 1];
  if (!last) return currentFY();
  const code = String(last.YR_CODE);
  const from = last.YR_OPDT ? +String(last.YR_OPDT).slice(0, 4)
    : /^(19|20)\d\d$/.test(code) ? +code : /^\d{4}$/.test(code) ? 2000 + +code.slice(0, 2) : NaN;
  if (isNaN(from)) return currentFY();
  const y = from + 1;
  const yr = /^(19|20)\d\d$/.test(code) ? String(y) : `${String(y).slice(2)}${String(y + 1).slice(2)}`;
  return { yr, yrName: `${y}-${y + 1}`, opdt: `${y}-04-01`, cldt: `${y + 1}-03-31` };
}

function NewYear({ user, company, years, onCancel, onCreated }: any) {
  const [f, setF] = useState(() => nextFY(years));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  async function go(e: any) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api.createYear({ co: company.CO_CODE, ...f }); onCreated(f.yr); } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>New Year</h1><span className="ver">Welcome, {user.US_NAME}</span></div>
        <div className="splash-body">
          <SplashSide />
          <form className="splash-main" onSubmit={go}>
            <div className="kv">
              <label>Company</label><input value={`${company.CO_CODE} - ${company.CO_NAME}`} readOnly tabIndex={-1} />
              <label>Year Code</label><input value={f.yr} onChange={set('yr')} maxLength={4} required autoFocus />
              <label>Year Name</label><input value={f.yrName} onChange={set('yrName')} required />
              <label>Year From</label><input type="date" value={f.opdt} onChange={set('opdt')} required />
              <label>Year To</label><input type="date" value={f.cldt} onChange={set('cldt')} required />
            </div>
            {err && <div className="err" style={{ marginLeft: 132 }}>{err}</div>}
            <div className="right" style={{ marginTop: 22 }}>
              <button className="primary" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
              <button type="button" onClick={onCancel}>Cancel</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function PickCompany({ user, companies, onDone, onExit, onCreated }: any) {
  const [co, setCo] = useState('');
  const [years, setYears] = useState<any[]>([]);
  const [yr, setYr] = useState('');
  const [adding, setAdding] = useState(false);
  const [addingYr, setAddingYr] = useState(false);
  const list: any[] = companies || [];
  useEffect(() => { if (!co && list[0]) setCo(list[0].CO_CODE); }, [companies]);
  const loadYears = (pick?: string) => api.years(co).then((y: any[]) => { setYears(y); setYr(pick || y[0]?.YR_CODE || ''); });
  useEffect(() => { if (co) loadYears(); }, [co]);
  const first = companies !== null && !list.length;
  const company = list.find((c: any) => c.CO_CODE === co);
  if (addingYr && company) return <NewYear user={user} company={company} years={years}
    onCancel={() => setAddingYr(false)}
    onCreated={async (y: string) => { await loadYears(y); setAddingYr(false); }} />;
  if (adding || first) return <NewCompany user={user} first={first}
    onCancel={first ? onExit : () => setAdding(false)}
    onCreated={async (c: string) => { await onCreated(); setCo(c); setAdding(false); }} />;
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="splash-head"><h1>Company Selection</h1><span className="ver">Welcome, {user.US_NAME}</span></div>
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
              {user.US_LEVEL === '9' && co && <button type="button" onClick={() => setAddingYr(true)}>New Year</button>}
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

function Shell({ user, ctx, companies, onLogout, onSwitch, theme, toggleTheme }: any) {
  const company = companies.find((c: any) => c.CO_CODE === ctx.co);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string>('');

  const open = useCallback((view: string, label: string) => {
    if (view === '__exit') { onLogout(); return; }
    if (view === '__switch') { onSwitch(); return; }
    if (view === '__theme') { toggleTheme(); return; }
    const id = view + '|' + label;
    setTabs(t => (t.some(x => x.id === id) ? t : [...t, { id, view, label }]));
    setActive(id);
  }, [onLogout, onSwitch, toggleTheme]);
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

  // theme switch lives only here (desktop) and on the phone's More page
  const menu: MenuNode[] = useMemo(() => [...MENU, { label: 'EXIT', children: [
    { label: theme === 'light' ? 'Dark Theme' : 'Light Theme', view: '__theme' },
    { label: 'Change Company / Year', view: '__switch' },
    { label: 'Log Out', view: '__exit' },
  ] }], [theme]);
  const month = new Date().toLocaleString('en-IN', { month: '2-digit' });

  return (
    <div className="shell">
      <Ribbon menu={menu} onPick={open} right={<><span className="rb-co">{ctx.co} · {company?.CO_NAME}</span>
        {isNarrow() && <button className="sm" title="Switch to the phone layout" onClick={() => setViewPref('auto')}>Mobile view</button>}</>} />
      <div className="tabs">
        <div className={'tab' + (!active ? ' active' : '')} onClick={() => setActive('')}><Icon name="home" size={14} /><span>Home</span></div>
        {tabs.map(t => (
          <div key={t.id} className={'tab' + (t.id === active ? ' active' : '')} onClick={() => setActive(t.id)} title={t.label}>
            <span>{t.label}</span>
            <button className="x" title="Close (Ctrl+F4)" onClick={e => { e.stopPropagation(); close(t.id); }}>×</button>
          </div>
        ))}
      </div>
      <div className="workspace" onKeyDown={enterToNext}>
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

/* ---------------- shared dropdown helpers ---------------- */
function useOutside(ref: React.RefObject<HTMLElement>, fn: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fn(); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}
/* ---------------- Excel-style ribbon: tab strip + big icon buttons in groups ---------------- */
interface RGroup { label: string; items: MenuNode[] }
interface RTab { label: string; groups: RGroup[] }
const spaced = (t: string) => t.replace(/([a-z])([A-Z])/g, '$1 $2');
const titleCase = (t: string) => t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const fromTool = (b: ToolBtn): MenuNode => ({ label: spaced(b.label), view: b.exit ? '__exit' : b.view, children: b.items });

function buildTabs(menu: MenuNode[]): RTab[] {
  const tabs: RTab[] = [{ label: 'HOME', groups: [
    { label: 'Data Entry', items: TOOLBAR1.map(fromTool) },
    { label: 'Reports', items: TOOLBAR2.map(fromTool) },
  ] }];
  for (const m of menu) {
    const kids = m.children || [];
    const leaves = kids.filter(k => !k.children);
    const groups: RGroup[] = [];
    if (leaves.length) groups.push({ label: titleCase(m.label), items: leaves });
    for (const k of kids) if (k.children) groups.push({ label: k.label, items: k.children });
    tabs.push({ label: m.label, groups });
  }
  return tabs;
}


function Ribbon({ menu, onPick, right }: { menu: MenuNode[]; onPick: (v: string, l: string) => void; right?: any }) {
  const tabs = useMemo(() => buildTabs(menu), [menu]);
  const [open, setOpen] = useState(-1);                 // tab whose popup card is showing
  const [left, setLeft] = useState(0);                  // card x position (under its tab)
  const [drop, setDrop] = useState('');                 // open dropdown button id inside the card
  const ref = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const shut = useCallback(() => { setOpen(-1); setDrop(''); }, []);
  useOutside(ref, shut);
  const show = useCallback((i: number) => {
    const b = tabRefs.current[i];
    setLeft(b ? b.offsetLeft : 0); setOpen(i); setDrop('');
  }, []);
  // keep the card inside the window
  useEffect(() => {
    const c = cardRef.current;
    if (!c || open < 0) return;
    const over = c.getBoundingClientRect().right - (window.innerWidth - 8);
    if (over > 0) setLeft(l => Math.max(8, l - over));
  }, [open, left]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') shut();
      // Alt+H / Alt+M / Alt+T / Alt+R / Alt+U / Alt+I / Alt+E open the tab's card
      if (e.altKey && !e.ctrlKey) {
        const i = tabs.findIndex(t => t.label[0].toLowerCase() === e.key.toLowerCase());
        if (i >= 0 && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')) { e.preventDefault(); if (i === 0) shut(); else show(i); }
      }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [tabs, shut, show]);
  const pick = (v: string, l: string) => { shut(); onPick(v, l); };
  const groupsOf = (tb: RTab) => tb.groups.map(g => {
    const compact = g.items.length > 10;
    return (
      <div key={g.label} className="rb-group">
        <div className={'rb-items' + (compact ? ' compact' : '')}>
          {g.items.map((it, i) => {
            const id = tb.label + '|' + g.label + '|' + i;
            // split button (as FMT Pro's toolbar): the button opens the first entry; the arrow box
            // joined to its right (or ↓ on the button) opens the list
            const def = it.children?.[0];
            const toggle = () => setDrop(drop === id ? '' : id);
            return (
              <div key={id} className={'rb-btnwrap' + (it.children ? ' rb-split' : '') + (compact ? ' sm' : '') + (drop === id ? ' open' : '')}>
                <button type="button" className={(compact ? 'rb-sm' : 'rb-big') + (it.view === '__exit' ? ' exit' : '')}
                  title={def ? def.label : it.label + (it.sc ? ` (${it.sc})` : '')} aria-haspopup={it.children ? 'menu' : undefined}
                  onKeyDown={e => { if (it.children && e.key === 'ArrowDown') { e.preventDefault(); toggle(); } }}
                  onClick={() => def ? pick(def.view || 'planned:' + def.label, def.label) : pick(it.view || 'planned:' + it.label, it.label)}>
                  <Tile name={iconFor(it.label)[0]} tone={iconFor(it.label)[1]} size={compact ? 'sm' : 'lg'} />
                  <span className="lb">{it.label}</span>
                </button>
                {it.children && <button type="button" className="rb-arrow" tabIndex={-1} aria-label={it.label + ' list'} title={it.label + ' list'}
                  aria-expanded={drop === id} onClick={toggle}><Icon name="chevron" size={12} /></button>}
                {drop === id && it.children && <DropList items={it.children} onPick={pick} />}
              </div>
            );
          })}
        </div>
        <div className="rb-cap">{g.label}</div>
      </div>
    );
  });
  return (
    <div className="ribbon" ref={ref}>
      <div className="rb-tabs">
        <div className="rb-logo"><AppLogo size={26} />Soda<b>book</b></div>
        {tabs.map((x, i) => (
          <button key={x.label} ref={el => { tabRefs.current[i] = el; }} type="button" aria-label={titleCase(x.label)} aria-expanded={open === i}
            className={'rb-tab' + (i === open || (i === 0 && open < 0) ? ' on' : '') + (i === 0 ? ' home' : '')}
            onClick={() => (i === 0 || open === i ? shut() : show(i))} onMouseEnter={() => { if (open > 0 && open !== i && i > 0) show(i); }}>
            <u className="ak">{x.label[0]}</u>{titleCase(x.label).slice(1)}
            {i > 0 && <span className="rb-chev"><Icon name="chevron" size={12} /></span>}
          </button>
        ))}
        <div className="rb-right">{right}</div>
      </div>
      <div className="rb-body">{groupsOf(tabs[0])}</div>
      {open > 0 && <div className="rb-menu" ref={cardRef} style={{ left }}><DropList items={menu[open - 1].children || []} onPick={pick} root /></div>}
    </div>
  );
}

function DropList({ items, onPick, root }: { items: MenuNode[]; onPick: (v: string, l: string) => void; root?: boolean }) {
  const [hover, setHover] = useState(-1);
  return (
    <div className={'dd' + (root ? ' root' : '')} onMouseDown={e => e.stopPropagation()}>
      {items.map((it, i) => (
        <div key={it.label + i} className={'mi' + (hover === i && it.children ? ' open' : '')}
          onMouseEnter={() => setHover(i)}
          onClick={() => { if (!it.children) onPick(it.view || 'planned:' + it.label, it.label); }}>
          <span>{it.label}</span>
          {it.children ? <span className="arw"><Icon name="chevron" size={12} /></span> : it.sc ? <span className="sc">{it.sc}</span> : null}
          {it.children && hover === i && <DropList items={it.children} onPick={onPick} />}
        </div>
      ))}
    </div>
  );
}
