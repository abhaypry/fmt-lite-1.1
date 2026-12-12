export interface Ctx { co: string; yr: string; user: string; }

// API base: '' in local dev (Vite proxies /api), the Supabase functions URL on GitHub Pages.
export const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
export const apiUrl = (u: string) => API_BASE + u;
// Session: sessionStorage, or localStorage when "Remember me" was ticked at login (stays signed in on this device)
export const session = {
  store: (): Storage => (localStorage.getItem('fmt_user') ? localStorage : sessionStorage),
  get: (k: string) => { try { return JSON.parse(session.store().getItem(k) || 'null'); } catch { return null; } },
  set: (k: string, v: any) => session.store().setItem(k, JSON.stringify(v)),
  remove: (k: string) => session.store().removeItem(k),
  login: (u: any, remember: boolean) => { session.clear(); (remember ? localStorage : sessionStorage).setItem('fmt_user', JSON.stringify(u)); },
  clear: () => { sessionStorage.clear(); localStorage.removeItem('fmt_user'); localStorage.removeItem('fmt_ctx'); },
};
export const token = (): string => session.get('fmt_user')?.token || '';

/** This browser / phone: a random id kept in localStorage, and a readable name (Users & Devices page). */
export function thisDevice() {
  let id = localStorage.getItem('fmt_device');
  if (!id) { id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^\w-]/g, ''); localStorage.setItem('fmt_device', id); }
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' + ((ua.match(/;\s*([^;)]+?)\s+Build\//) || [])[1] ? ' · ' + ua.match(/;\s*([^;)]+?)\s+Build\//)![1] : '')
    : /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : /Windows/.test(ua) ? 'Windows PC' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux PC' : 'Device';
  const app = (window as any).FMTAndroid ? 'Sodabook app' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return { id, name: `${os} — ${app}`, platform: (window as any).FMTAndroid ? 'app' : /Android|iPhone|iPad/.test(ua) ? 'mobile' : 'desktop' };
}

async function req(method: string, url: string, body?: any) {
  const headers: Record<string, string> = {};
  const t = token();
  if (t) headers['X-FMT-Token'] = t;
  const opt: RequestInit = { method, headers };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r: Response;
  try { r = await fetch(apiUrl(url), opt); }
  catch { throw new Error('Cannot reach the FMT server — check your internet connection'); }
  const j = await r.json().catch(() => ({ ok: false, error: `Server error (${r.status})` }));
  if (r.status === 401 && t && url !== '/api/login') {   // session expired → back to login
    session.clear(); location.reload();
  }
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j.data;
}

export const api = {
  get: (u: string) => req('GET', u),
  post: (u: string, b: any) => req('POST', u, b),
  del: (u: string) => req('DELETE', u),

  login: (user: string, pass: string, remember = false) => req('POST', '/api/login', { user, pass, remember, device: thisDevice() }),
  companies: () => req('GET', '/api/companies'),
  createCompany: (b: any) => req('POST', '/api/companies', b),
  createYear: (b: any) => req('POST', '/api/years', b),
  years: (co: string) => req('GET', `/api/years?co=${co}`),

  master: (t: string, q: Record<string, string> = {}) =>
    req('GET', `/api/master/${t}?` + new URLSearchParams(q)),
  saveMaster: (t: string, row: any) => req('POST', `/api/master/${t}`, row),
  delMaster: (t: string, keys: Record<string, string>) =>
    req('DELETE', `/api/master/${t}?` + new URLSearchParams(keys)),

  clientBrok: (co: string, mem: string) => req('GET', '/api/clientbrok?' + new URLSearchParams({ co, mem })),
  saveClientBrok: (b: { co: string; mem: string; date: string; rows: any[] }) => req('POST', '/api/clientbrok', b),
  delClientBrok: (co: string, mem: string, date: string) => req('DELETE', '/api/clientbrok?' + new URLSearchParams({ co, mem, date })),

  rates: (q: Record<string, string>) => req('GET', '/api/rates?' + new URLSearchParams(q)),
  saveRate: (r: any) => req('POST', '/api/rates', r),
  delRate: (id: number) => req('DELETE', `/api/rates/${id}`),

  positions: (q: Record<string, string>) => req('GET', '/api/positions?' + new URLSearchParams(q)),
  closePosition: (b: any) => req('POST', '/api/positions/close', b),

  trades: (q: Record<string, string>) => req('GET', '/api/trades?' + new URLSearchParams(q)),
  daybooks: (co: string, yr: string, base: string) => req('GET', '/api/daybooks?' + new URLSearchParams({ co, yr, base })),
  // one day of a day book, kept in SLIP_DATA as FMT Pro does
  slipDay: (q: Record<string, string>) => req('GET', '/api/slipday?' + new URLSearchParams(q)),
  saveSlipDay: (b: any) => req('POST', '/api/slipday', b),
  delSlipDay: (q: Record<string, string>) => req('DELETE', '/api/slipday?' + new URLSearchParams(q)),
  brokClients: (co: string, excn: string) => req('GET', '/api/brokclients?' + new URLSearchParams({ co, excn })),

  options: (q: Record<string, string>) => req('GET', '/api/options?' + new URLSearchParams(q)),
  saveOption: (o: any) => req('POST', '/api/options', o),
  delOption: (id: number) => req('DELETE', `/api/options/${id}`),
  optList: (q: Record<string, string>) => req('GET', '/api/report/optlist?' + new URLSearchParams(q)),
  optDiary: (q: Record<string, string>) => req('GET', '/api/report/optdiary?' + new URLSearchParams(q)),

  demat: (q: Record<string, string>) => req('GET', '/api/demat?' + new URLSearchParams(q)),
  saveDemat: (d: any) => req('POST', '/api/demat', d),
  delDemat: (id: number) => req('DELETE', `/api/demat/${id}`),
  dematHold: (q: Record<string, string>) => req('GET', '/api/report/demat?' + new URLSearchParams(q)),

  margins: (q: Record<string, string>) => req('GET', '/api/margins?' + new URLSearchParams(q)),
  saveMargin: (m: any) => req('POST', '/api/margins', m),
  delMargin: (id: number) => req('DELETE', `/api/margins/${id}`),
  marginBal: (q: Record<string, string>) => req('GET', '/api/report/margin?' + new URLSearchParams(q)),
  marginInt: (q: Record<string, string>) => req('GET', '/api/report/margint?' + new URLSearchParams(q)),
  postMarginInt: (b: any) => req('POST', '/api/margins/postinterest', b),

  settle: (b: any) => req('POST', '/api/settlement/run', b),
  rollback: (b: any) => req('POST', '/api/settlement/rollback', b),

  nop: (q: Record<string, string>) => req('GET', '/api/report/nop?' + new URLSearchParams(q)),
  nopTrades: (q: Record<string, string>) => req('GET', '/api/nop/trades?' + new URLSearchParams(q)),
  nopEdit: (id: number, qty: number, rate: number) => req('POST', `/api/nop/trade/${id}`, { qty, rate }),
  nopDel: (id: number) => req('DELETE', `/api/nop/trade/${id}`),
  // accounts + devices
  signup: (b: any) => req('POST', '/api/signup', b),
  users: () => req('GET', '/api/users'),
  setUser: (b: any) => req('POST', '/api/users', b),
  devices: () => req('GET', '/api/devices'),
  delDevice: (id: string, forget = false) => req('DELETE', `/api/devices/${encodeURIComponent(id)}${forget ? '?forget=1' : ''}`),
  bill: (q: Record<string, string>) => req('GET', '/api/report/bill?' + new URLSearchParams(q)),
  ledger: (q: Record<string, string>) => req('GET', '/api/report/ledger?' + new URLSearchParams(q)),
  trial: (q: Record<string, string>) => req('GET', '/api/report/trial?' + new URLSearchParams(q)),
  pl: (q: Record<string, string>) => req('GET', '/api/report/pl?' + new URLSearchParams(q)),
  bs: (q: Record<string, string>) => req('GET', '/api/report/bs?' + new URLSearchParams(q)),

  voucher: (b: any) => req('POST', '/api/voucher', b),
  vouchers: (q: Record<string, string>) => req('GET', '/api/vouchers?' + new URLSearchParams(q)),

  importBhav: (b: any) => req('POST', '/api/import/bhavcopy', b),
  ncdex: () => req('GET', '/api/market/ncdex'),
  stats: (q: Record<string, string>) => req('GET', '/api/stats?' + new URLSearchParams(q)),

  // bank data
  bankData: (q: Record<string, string>) => req('GET', '/api/bankdata?' + new URLSearchParams(q)),
  saveBank: (b: any) => req('POST', '/api/bankdata', b),
  delBank: (id: number) => req('DELETE', `/api/bankdata/${id}`),

  // option (limit) posting
  settleOptions: (b: any) => req('POST', '/api/options/settle', b),
  rollbackOptions: (b: any) => req('POST', '/api/options/rollback', b),

  // full-build reports
  dtrlst: (q: Record<string, string>) => req('GET', '/api/report/dtrlst?' + new URLSearchParams(q)),
  netclg: (q: Record<string, string>) => req('GET', '/api/report/netclg?' + new URLSearchParams(q)),
  curpos: (q: Record<string, string>) => req('GET', '/api/report/curpos?' + new URLSearchParams(q)),
  clgrpt: (q: Record<string, string>) => req('GET', '/api/report/clgrpt?' + new URLSearchParams(q)),
  turnover: (q: Record<string, string>) => req('GET', '/api/report/turnover?' + new URLSearchParams(q)),
  bkrrpt: (q: Record<string, string>) => req('GET', '/api/report/bkrrpt?' + new URLSearchParams(q)),
  eqlist: (q: Record<string, string>) => req('GET', '/api/report/eqlist?' + new URLSearchParams(q)),
  eqcur: (q: Record<string, string>) => req('GET', '/api/report/eqcur?' + new URLSearchParams(q)),
  mastbrok: (q: Record<string, string>) => req('GET', '/api/report/mastbrok?' + new URLSearchParams(q)),
  trialdiff: (q: Record<string, string>) => req('GET', '/api/report/trialdiff?' + new URLSearchParams(q)),
  missing: (q: Record<string, string>) => req('GET', '/api/report/missing?' + new URLSearchParams(q)),
  dbook: (q: Record<string, string>) => req('GET', '/api/report/dbook?' + new URLSearchParams(q)),

  // security + utility
  changePw: (b: any) => req('POST', '/api/changepw', b),
  util: (action: string, b: any) => req('POST', `/api/util/${action}`, b),
  backup: () => req('GET', '/api/backup'),
  restore: (b: any) => req('POST', '/api/restore', b),
};
