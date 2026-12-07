import { useEffect, useState } from 'react';
import { api, Ctx } from './api';
import { MENU, MenuNode } from './menu';
import { MasterGrid } from './components/MasterGrid';
import { Dashboard, RateRegister, Trades, Options, PositionAction, Margins, Demat, Voucher, Settlement, Reports, Import, Backup, Calc, BankData, OptionPosting, ChangePassword, Utility, Planned } from './pages';

export default function App() {
  const [user, setUser] = useState<any>(() => JSON.parse(sessionStorage.getItem('fmt_user') || 'null'));
  const [ctx, setCtx] = useState<Ctx | null>(() => JSON.parse(sessionStorage.getItem('fmt_ctx') || 'null'));
  const [companies, setCompanies] = useState<any[]>([]);

  if (!user) return <Login onDone={u => { setUser(u); sessionStorage.setItem('fmt_user', JSON.stringify(u)); }} />;
  if (!ctx) return <PickCompany user={user} onDone={(c) => { setCtx(c); sessionStorage.setItem('fmt_ctx', JSON.stringify(c)); }} companies={companies} setCompanies={setCompanies} />;

  return <Shell user={user} ctx={ctx} companies={companies}
    onLogout={() => { sessionStorage.clear(); setUser(null); setCtx(null); }}
    onSwitch={() => { sessionStorage.removeItem('fmt_ctx'); setCtx(null); }} />;
}

/* ---------------- Login ---------------- */
function Login({ onDone }: { onDone: (u: any) => void }) {
  const [u, setU] = useState('Administrator');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e: any) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onDone(await api.login(u, p)); } catch (ex: any) { setErr(ex.message); } finally { setBusy(false); }
  }
  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={go}>
        <div className="brand">FMT <span>Lite</span> 1.1</div>
        <div className="sub">Broker Back-Office · Web Edition</div>
        <div className="field"><label>User ID / Name</label><input value={u} onChange={e => setU(e.target.value)} autoFocus /></div>
        <div className="field"><label>Password</label><input type="password" value={p} onChange={e => setP(e.target.value)} /></div>
        {err && <div className="err">{err}</div>}
        <button className="primary" style={{ width: '100%', marginTop: 6 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
        <div className="muted" style={{ fontSize: 11, marginTop: 14 }}>Demo login — user <b>Administrator</b>, password <b>admin</b></div>
      </form>
    </div>
  );
}

/* ---------------- Company / Year picker ---------------- */
function PickCompany({ user, onDone, companies, setCompanies }: any) {
  const [co, setCo] = useState('');
  const [years, setYears] = useState<any[]>([]);
  const [yr, setYr] = useState('');
  useEffect(() => { api.companies().then((c: any[]) => { setCompanies(c); if (c[0]) setCo(c[0].CO_CODE); }); }, []);
  useEffect(() => { if (co) api.years(co).then((y: any[]) => { setYears(y); if (y[0]) setYr(y[0].YR_CODE); }); }, [co]);
  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand">Select <span>Company</span></div>
        <div className="sub">Welcome, {user.US_NAME}</div>
        <div className="field"><label>Company</label><select value={co} onChange={e => setCo(e.target.value)}>
          {companies.map((c: any) => <option key={c.CO_CODE} value={c.CO_CODE}>{c.CO_CODE} — {c.CO_NAME}</option>)}</select></div>
        <div className="field"><label>Financial Year</label><select value={yr} onChange={e => setYr(e.target.value)}>
          {years.map((y: any) => <option key={y.YR_CODE} value={y.YR_CODE}>{y.YR_NAME}</option>)}</select></div>
        <button className="primary" style={{ width: '100%', marginTop: 6 }} disabled={!co || !yr}
          onClick={() => onDone({ co, yr, user: user.US_CODE })}>Open</button>
      </div>
    </div>
  );
}

/* ---------------- Shell + menu + router ---------------- */
function Shell({ user, ctx, companies, onLogout, onSwitch }: any) {
  const [view, setView] = useState('dashboard');
  const [label, setLabel] = useState('Dashboard');
  const company = companies.find((c: any) => c.CO_CODE === ctx.co);

  function render() {
    if (view === 'dashboard') return <Dashboard ctx={ctx} company={company} />;
    if (view.startsWith('m:')) return <MasterGrid table={view.slice(2)} ctx={ctx} />;
    if (view === 'rates') return <RateRegister ctx={ctx} />;
    if (view === 'trades') return <Trades ctx={ctx} />;
    if (view === 'opening') return <Trades ctx={ctx} opening />;
    if (view.startsWith('options:')) return <Options ctx={ctx} segment={view.split(':')[1]} />;
    if (view.startsWith('posaction:')) return <PositionAction ctx={ctx} mode={view.split(':')[1] as 'C' | 'D'} />;
    if (view === 'margins') return <Margins ctx={ctx} />;
    if (view === 'demat') return <Demat ctx={ctx} />;
    if (view === 'bankdata') return <BankData ctx={ctx} />;
    if (view.startsWith('voucher:')) return <Voucher ctx={ctx} dbCode={view.split(':')[1]} />;
    if (view === 'settle') return <Settlement ctx={ctx} />;
    if (view === 'optsettle') return <OptionPosting ctx={ctx} />;
    if (view === 'changepw') return <ChangePassword ctx={ctx} />;
    if (view.startsWith('util:')) return <Utility ctx={ctx} action={view.slice(5)} />;
    if (view.startsWith('rptdb:')) return <Reports ctx={ctx} kind="dbook" arg={view.split(':')[1]} />;
    if (view.startsWith('rpt:')) return <Reports ctx={ctx} kind={view.split(':')[1]} />;
    if (view.startsWith('import:')) return <Import ctx={ctx} excnCode={view.split(':')[1]} />;
    if (view === 'backup') return <Backup />;
    if (view === 'calc') return <Calc />;
    return <Planned label={label} />;
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="logo">FMT <span>Lite</span> 1.1</div>
        <div className="ctx">{company?.CO_NAME} · FY {ctx.yr}</div>
        <div className="spacer" />
        <div className="ctx">👤 {user.US_NAME}</div>
        <button className="sm" onClick={onSwitch}>Switch Co</button>
        <button className="sm" onClick={onLogout}>Logout</button>
      </div>
      <div className="sidebar">
        <div className="mtree">
          <div className={'node' + (view === 'dashboard' ? ' active' : '')} onClick={() => { setView('dashboard'); setLabel('Dashboard'); }}>🏠 Dashboard</div>
          {MENU.map((g) => <Group key={g.label} node={g} depth={0} view={view} onPick={(v, l) => { setView(v); setLabel(l); }} />)}
        </div>
      </div>
      <div className="content">{render()}</div>
    </div>
  );
}

function Group({ node, depth, view, onPick }: { node: MenuNode; depth: number; view: string; onPick: (v: string, l: string) => void }) {
  const [open, setOpen] = useState(depth === 0 ? false : true);
  const hasKids = !!node.children?.length;
  if (depth === 0) {
    return (
      <div>
        <div className="grp" style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'} {node.label}</div>
        {open && node.children!.map(c => <Group key={c.label} node={c} depth={1} view={view} onPick={onPick} />)}
      </div>
    );
  }
  if (hasKids) {
    return (
      <div>
        <div className="node" onClick={() => setOpen(!open)}><span className="caret">{open ? '▾' : '▸'}</span>{node.label}</div>
        {open && <div className="kids">{node.children!.map(c => <Group key={c.label} node={c} depth={depth + 1} view={view} onPick={onPick} />)}</div>}
      </div>
    );
  }
  const active = node.view === view;
  return (
    <div className={'node leaf' + (active ? ' active' : '') + (node.view ? '' : ' planned')}
      onClick={() => onPick(node.view || ('planned:' + node.label), node.label)}>
      <span className="caret">·</span>{node.label}
    </div>
  );
}
