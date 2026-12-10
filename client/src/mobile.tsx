// Phone layout of Sodabook: app bar, bottom navigation, menu lists and full-screen screens.
// Same screens, same server and data as the desktop layout; only the frame around them changes.
// Used on narrow screens (phones, the Android app); "Desktop layout" in More switches back.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ctx } from './api';
import { MENU, MenuNode, TOOLBAR1, TOOLBAR2, ToolBtn } from './menu';
import { WinCtx, enterToNext } from './components/fmt';
import { AppLogo, Icon, Tile, iconFor } from './components/Icons';
import { Screen } from './screens';
import { resetPageZoom } from './zoom';
import './mobile.css';

/* ---------------- layout choice ---------------- */
const NARROW = '(max-width: 820px)';
type ViewPref = 'auto' | 'mobile' | 'desktop';
const viewPref = (): ViewPref => (localStorage.getItem('fmt_view') as ViewPref) || 'auto';
export const isNarrow = () => window.matchMedia(NARROW).matches;
export function setViewPref(v: ViewPref) {
  if (v === 'auto') localStorage.removeItem('fmt_view'); else localStorage.setItem('fmt_view', v);
  window.dispatchEvent(new Event('fmt-view'));
}
export function useMobile() {
  const calc = () => { const p = viewPref(); return p === 'mobile' || (p === 'auto' && isNarrow()); };
  const [m, setM] = useState(calc);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const h = () => setM(calc());
    mq.addEventListener('change', h); window.addEventListener('fmt-view', h);
    return () => { mq.removeEventListener('change', h); window.removeEventListener('fmt-view', h); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle('m', m); }, [m]);
  return m;
}

/** Colour the phone's status bar (top) and navigation bar (bottom) from two CSS variables (Android app only). */
export function syncBars(topVar: string, bottomVar: string) {
  const a = (window as any).FMTAndroid;
  if (!a?.setBars) return;
  requestAnimationFrame(() => {
    const cs = getComputedStyle(document.documentElement);
    a.setBars(cs.getPropertyValue(topVar).trim(), cs.getPropertyValue(bottomVar).trim());
  });
}

/* ---------------- grids on a phone ----------------
   A grid wider than the screen is shown as cards: one card per row, each cell with its
   column title above it (data-l, from the header). Narrow grids stay tables. */
function cardGrids(root: HTMLElement) {
  // report preview: shrink the page to the phone's width (down to 55 %; wider reports still swipe)
  root.querySelectorAll<HTMLElement>('.paper').forEach(p => {
    const box = p.parentElement as HTMLElement, w = p.scrollWidth;
    const key = w + ':' + box.clientWidth;
    if (p.dataset.mfit === key) return;
    p.style.zoom = ''; const nat = p.scrollWidth;
    const z = Math.min(1, Math.max(0.55, (box.clientWidth - 16) / nat));
    p.style.zoom = z < 1 ? String(z) : '';
    p.dataset.mfit = p.scrollWidth + ':' + box.clientWidth;
  });
  root.querySelectorAll<HTMLTableElement>('table.grid').forEach(t => {
    if (t.closest('.paper, .helplist, .ft-foot')) return;
    const heads = [...t.querySelectorAll('thead th')].map(th => (th as HTMLElement).innerText.trim());
    const sig = heads.join('|');
    if (t.dataset.msig !== sig) {             // columns changed: measure again as a table
      t.dataset.msig = sig; t.classList.remove('mcard');
      const box = t.parentElement as HTMLElement;
      if (heads.length >= 2 && t.scrollWidth > box.clientWidth + 4) t.classList.add('mcard');
    }
    if (!t.classList.contains('mcard')) return;
    t.querySelectorAll('tbody > tr').forEach(tr => {
      let c = 0;
      for (const td of tr.children as any as HTMLTableCellElement[]) {
        const l = td.colSpan > 1 ? '' : heads[c] || '';
        if (td.dataset.l !== l) td.dataset.l = l;
        c += td.colSpan || 1;
      }
    });
  });
}
function useCardGrids(ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let q = 0;
    const run = () => { cancelAnimationFrame(q); q = requestAnimationFrame(() => cardGrids(el)); };
    const mo = new MutationObserver(run);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', run);
    run();
    return () => { mo.disconnect(); window.removeEventListener('resize', run); cancelAnimationFrame(q); };
  }, [ref]);
}

/* ---------------- menu data ---------------- */
type TabId = 'home' | 'entry' | 'reports' | 'masters' | 'more';
const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'entry', label: 'Entry', icon: 'pen' },
  { id: 'reports', label: 'Reports', icon: 'file' },
  { id: 'masters', label: 'Masters', icon: 'layers' },
  { id: 'more', label: 'More', icon: 'cog' },
];
const sub = (label: string) => MENU.find(m => m.label === label)?.children || [];
const spaced = (t: string) => t.replace(/([a-z])([A-Z])/g, '$1 $2');
const fromTool = (b: ToolBtn): MenuNode => ({ label: spaced(b.label), view: b.view, children: b.items });

interface Leaf { label: string; view: string; path: string }
function leaves(nodes: MenuNode[], path: string[] = [], out: Leaf[] = []) {
  for (const n of nodes) {
    if (n.children) leaves(n.children, [...path, n.label], out);
    else if (n.view) out.push({ label: n.label, view: n.view, path: path.map(p => p[0] + p.slice(1).toLowerCase().replace(/\b\w/g, c => c.toUpperCase())).join(' › ') });
  }
  return out;
}
const ALL = leaves(MENU);

// year code is either the start year ('2026') or two two-digit years ('2627')
const fyName = (yr: string) => (/^(19|20)\d\d$/.test(yr) ? `${yr}-${String(+yr + 1).slice(2)}`
  : /^\d{4}$/.test(yr) ? `20${yr.slice(0, 2)}-${yr.slice(2)}` : yr);
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

/* ---------------- recent screens ---------------- */
interface Recent { view: string; label: string }
const getRecent = (): Recent[] => { try { return JSON.parse(localStorage.getItem('fmt_recent') || '[]'); } catch { return []; } };
const addRecent = (r: Recent) => localStorage.setItem('fmt_recent',
  JSON.stringify([r, ...getRecent().filter(x => !(x.view === r.view && x.label === r.label))].slice(0, 6)));

/* ---------------- shell ---------------- */
interface Win { id: number; view: string; label: string }
interface Drill { label: string; items: MenuNode[] }

export function MobileShell({ user, ctx, companies, theme, toggleTheme, onLogout, onSwitch }:
  { user: any; ctx: Ctx; companies: any[]; theme: string; toggleTheme: () => void; onLogout: () => void; onSwitch: () => void }) {
  const company = companies.find((c: any) => c.CO_CODE === ctx.co);
  const [tab, setTab] = useState<TabId>('home');
  const [drill, setDrill] = useState<Drill[]>([]);
  const [wins, setWins] = useState<Win[]>([]);
  const [recent, setRecent] = useState<Recent[]>(getRecent);
  const nextId = useRef(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  useCardGrids(shellRef);

  // Back (phone key, browser back, app bar arrow): close the screen, then leave a sub-menu, then go Home.
  const state = useRef({ tab, drill, wins }); state.current = { tab, drill, wins };
  const canBack = () => { const s = state.current; return s.wins.length > 0 || s.drill.length > 0 || s.tab !== 'home'; };
  const popOne = useCallback(() => {
    const s = state.current;
    if (s.wins.length) setWins(w => w.slice(0, -1));
    else if (s.drill.length) setDrill(d => d.slice(0, -1));
    else if (s.tab !== 'home') setTab('home');
  }, []);
  const push = () => window.history.pushState({ fmt: 1 }, '');
  const back = useCallback(() => { if (canBack()) window.history.back(); }, []);
  useEffect(() => {
    const h = () => popOne();
    window.addEventListener('popstate', h);
    (window as any).fmtBack = () => (canBack() ? (window.history.back(), 'pop') : 'none');
    return () => { window.removeEventListener('popstate', h); delete (window as any).fmtBack; };
  }, [popOne]);

  const open = useCallback((view: string, label: string) => {
    if (view === '__exit') { onLogout(); return; }
    if (view === '__switch') { onSwitch(); return; }
    addRecent({ view, label }); setRecent(getRecent());
    setWins(w => [...w, { id: nextId.current++, view, label }]);
    push();
  }, [onLogout, onSwitch]);
  const closeWin = useCallback((id: number) => {
    const top = state.current.wins[state.current.wins.length - 1];
    if (top?.id === id) window.history.back(); else setWins(w => w.filter(x => x.id !== id));
  }, []);
  const goDrill = (d: Drill) => { setDrill(x => [...x, d]); push(); };
  const goTab = (t: TabId) => {
    if (t === tab && !drill.length) { bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (tab === 'home' && t !== 'home') push();
    setDrill([]); setTab(t);
  };
  const pick = (n: MenuNode) => {
    if (n.children) goDrill({ label: n.label, items: n.children });
    else if (n.view === '__exit') onLogout();
    else if (n.view) open(n.view, n.label);
  };

  const top = wins[wins.length - 1];
  const dTop = drill[drill.length - 1];
  useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }); }, [tab, drill.length]);
  // a screen opened or closed: the page goes back to normal size if it was pinch-zoomed
  useEffect(() => { resetPageZoom(); }, [tab, drill.length, top?.id]);
  useEffect(() => { syncBars('--appbar', top ? '--bg' : '--navbar'); }, [theme, !!top]);

  const tabTitle: Record<TabId, string> = { home: 'Sodabook', entry: 'Data Entry', reports: 'Reports', masters: 'Masters', more: 'More' };
  const title = top ? top.label : dTop ? dTop.label : tabTitle[tab];
  const subtitle = top || dTop ? `${ctx.co} · ${company?.CO_NAME || ''}` : tab === 'home' ? `${greeting()}, ${user.US_NAME || user.US_CODE}` : '';

  let page: any;
  if (dTop) page = <Sections nodes={dTop.items} title={dTop.label} onPick={pick} />;
  else if (tab === 'home') page = <Home ctx={ctx} company={company} user={user} recent={recent} onPick={pick} onOpen={open} />;
  else if (tab === 'entry') page = <Sections nodes={sub('TRANSACTION')} title="Transaction" onPick={pick} />;
  else if (tab === 'reports') page = <Sections nodes={sub('REPORTS')} title="Reports" onPick={pick} />;
  else if (tab === 'masters') page = <Sections nodes={sub('MASTER')} title="Master" onPick={pick} />;
  else page = <More theme={theme} toggleTheme={toggleTheme} onPick={pick} onSwitch={onSwitch} onLogout={onLogout} />;

  return (
    <div className="ms" ref={shellRef}>
      <header className={'ms-bar' + (!top && !dTop && tab === 'home' ? ' flat' : '')}>
        {(top || dTop || tab !== 'home')
          ? <button className="ms-ib" aria-label="Back" onClick={back}><Icon name="chevron" size={22} /></button>
          : <span className="ms-logo"><AppLogo size={38} /></span>}
        <div className="ms-title"><b>{title}</b>{subtitle && <small>{subtitle}</small>}</div>
        {!top && <button className="ms-ib" aria-label="Switch light / dark theme" onClick={toggleTheme}><Icon name={theme === 'light' ? 'moon' : 'sun'} size={20} /></button>}
      </header>

      <div className="ms-body" ref={bodyRef} style={{ display: top ? 'none' : undefined }}>
        <div className="ms-page">{page}</div>
      </div>
      {/* open screens stay mounted under the one in front, so going back keeps what was typed */}
      {wins.map(w => (
        <div key={w.id} className="ms-win" style={{ display: w === top ? undefined : 'none' }} onKeyDown={enterToNext}>
          <div className="mdi-window">
            <WinCtx.Provider value={{ close: () => closeWin(w.id), open }}>
              <Screen view={w.view} label={w.label} ctx={ctx} />
            </WinCtx.Provider>
          </div>
        </div>
      ))}

      {!top && (
        <nav className="ms-nav">
          {TABS.map(t => (
            <button key={t.id} className={'ms-tab' + (tab === t.id ? ' on' : '')} onClick={() => goTab(t.id)}>
              <span className="ms-pill"><Icon name={t.icon} size={21} /></span><span>{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/* ---------------- pages ---------------- */
function Row({ n, onPick }: { n: MenuNode; onPick: (n: MenuNode) => void }) {
  const [ic, tone] = iconFor(n.label);
  return (
    <button className="ms-row" onClick={() => onPick(n)}>
      <Tile name={ic} tone={tone} />
      <span className="ms-row-t">{n.label}</span>
      <span className="ms-chev"><Icon name="chevron" size={18} /></span>
    </button>
  );
}

/** A menu level as grouped lists: the level's own entries first, then one card per sub-menu. */
function Sections({ nodes, title, onPick }: { nodes: MenuNode[]; title: string; onPick: (n: MenuNode) => void }) {
  const own = nodes.filter(n => !n.children);
  const groups = nodes.filter(n => n.children);
  return <>
    {own.length > 0 && <Card title={titleCase(title)}>{own.map((n, i) => <Row key={i} n={n} onPick={onPick} />)}</Card>}
    {groups.map(g => <Card key={g.label} title={g.label}>{g.children!.map((n, i) => <Row key={i} n={n} onPick={onPick} />)}</Card>)}
  </>;
}
const titleCase = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : t);

function Card({ title, children }: { title?: string; children: any }) {
  return <section className="ms-sec">{title && <h3>{title}</h3>}<div className="ms-card">{children}</div></section>;
}

function Home({ ctx, company, user, recent, onPick, onOpen }:
  { ctx: Ctx; company: any; user: any; recent: Recent[]; onPick: (n: MenuNode) => void; onOpen: (v: string, l: string) => void }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const seen = new Set<string>();
    return ALL.filter(l => (l.label.toLowerCase().includes(s) || l.path.toLowerCase().includes(s)) && !seen.has(l.view + l.label) && seen.add(l.view + l.label)).slice(0, 30);
  }, [q]);
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const quick = TOOLBAR1.filter(b => !b.exit).map(fromTool);
  const reports = TOOLBAR2.map(fromTool);
  return <>
    <div className="ms-hero">
      <div className="ms-hero-co">{company?.CO_NAME || 'Company ' + ctx.co}</div>
      <div className="ms-hero-meta">
        <span><Icon name="building" size={14} /> {ctx.co}</span>
        <span><Icon name="calendar" size={14} /> FY {fyName(ctx.yr)}</span>
        <span><Icon name="user" size={14} /> {user.US_NAME || user.US_CODE}</span>
      </div>
      <div className="ms-hero-date">{today}</div>
    </div>

    <div className="ms-search">
      <Icon name="search" size={18} />
      <input type="search" placeholder="Search screens and reports" value={q} onChange={e => setQ(e.target.value)} />
      {q && <button className="ms-ib sm" aria-label="Clear" onClick={() => setQ('')}>×</button>}
    </div>

    {q ? (
      <Card title={`${hits.length} result${hits.length === 1 ? '' : 's'}`}>
        {hits.map((h, i) => {
          const [ic, tone] = iconFor(h.label);
          return <button key={i} className="ms-row" onClick={() => onOpen(h.view, h.label)}>
            <Tile name={ic} tone={tone} /><span className="ms-row-t">{h.label}<small>{h.path}</small></span>
            <span className="ms-chev"><Icon name="chevron" size={18} /></span></button>;
        })}
        {!hits.length && <div className="ms-empty">Nothing matches “{q}”</div>}
      </Card>
    ) : <>
      <section className="ms-sec"><h3>Quick actions</h3><Grid items={quick} onPick={onPick} /></section>
      <section className="ms-sec"><h3>Reports</h3><Grid items={reports} onPick={onPick} /></section>
      {recent.length > 0 && <Card title="Recent">
        {recent.map((r, i) => {
          const [ic, tone] = iconFor(r.label);
          return <button key={i} className="ms-row" onClick={() => onOpen(r.view, r.label)}>
            <Tile name={ic} tone={tone} /><span className="ms-row-t">{r.label}</span>
            <span className="ms-chev"><Icon name="chevron" size={18} /></span></button>;
        })}
      </Card>}
    </>}
  </>;
}

function Grid({ items, onPick }: { items: MenuNode[]; onPick: (n: MenuNode) => void }) {
  return (
    <div className="ms-grid">
      {items.map(n => {
        const [ic, tone] = iconFor(n.label);
        return <button key={n.label} className="ms-gi" onClick={() => onPick(n)}>
          <Tile name={ic} tone={tone} /><span>{n.label}</span></button>;
      })}
    </div>
  );
}

function More({ theme, toggleTheme, onPick, onSwitch, onLogout }:
  { theme: string; toggleTheme: () => void; onPick: (n: MenuNode) => void; onSwitch: () => void; onLogout: () => void }) {
  const set = (label: string, icon: string, tone: any, on: () => void, right?: any, danger?: boolean) => (
    <button className={'ms-row' + (danger ? ' danger' : '')} onClick={on}>
      <Tile name={icon} tone={tone} /><span className="ms-row-t">{label}</span>{right ?? <span className="ms-chev"><Icon name="chevron" size={18} /></span>}
    </button>
  );
  return <>
    <Sections nodes={sub('UTILITY')} title="Utility" onPick={onPick} />
    <Card title="Import Data">{sub('IMPORT DATA').map((n, i) => <Row key={i} n={n} onPick={onPick} />)}</Card>
    <Card title="Settings">
      {set('Dark theme', 'moon', 'slate', toggleTheme, <span className={'ms-switch' + (theme === 'dark' ? ' on' : '')} />)}
      {set('Desktop layout', 'monitor', 'slate', () => setViewPref('desktop'))}
      {set('Change company / year', 'switch', 'slate', onSwitch)}
      {set('Log out', 'logout', 'rose', onLogout, <span />, true)}
    </Card>
    <div className="ms-foot">Sodabook · Broker back-office for MCX · NCDEX · NSE · BSE</div>
  </>;
}
