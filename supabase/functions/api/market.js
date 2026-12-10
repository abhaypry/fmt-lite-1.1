// NCDEX live quotes with best buy / best sell, read from the exchange's own public
// "Live Quotes" page (https://www.ncdex.com/market-watch/live_quotes). The browser cannot
// read ncdex.com itself (no CORS), so the API fetches the page and returns JSON.
// The page is ~400 KB, so one fetch is shared by all callers for CACHE_MS.

const URL = 'https://www.ncdex.com/market-watch/live_quotes';
const CACHE_MS = 3000;
let cache = { at: 0, data: null, wait: null };

const text = s => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const num = s => { const v = parseFloat(text(s).replace(/,/g, '')); return Number.isFinite(v) ? v : null; };

/** Parse the quote table: one row per contract (symbol + expiry). */
export function parseNcdex(html) {
  const start = html.indexOf('<tbody', html.indexOf('id="example"'));
  const end = html.indexOf('</tbody>', start);
  if (start < 0 || end < 0) throw new Error('NCDEX page layout changed');
  const body = html.slice(start, end).replace(/<!--[\s\S]*?-->/g, '');   // the page has commented-out <td>s
  const out = [];
  for (const [, row] of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const td = [...row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(m => m[2]);
    if (td.length < 13) continue;
    const g = row.match(/graph_price\('([^']+)','([^']+)','([^']+)'\)/);
    const li = c => { const m = td[3].match(new RegExp(`class="${c}"[^>]*>\\s*([\\d.,-]+)`)); return m ? num(m[1]) : null; };
    out.push({
      symbol: g ? g[1] : text(td[0]).toUpperCase().replace(/\s+/g, ''),
      name: text(td[0]),
      expiry: g ? g[2] : text(td[1]),
      instr: g ? g[3] : '',
      open: num(td[2]), low: li('low'), ltp: li('ltp'), high: li('high'),
      prev: num(td[4]), chg: num(td[5]), pct: num(td[6]), atp: num(td[7]),
      spot: num(td[8]), spotAt: text(td[9]),
      buy: num(td[10]), sell: num(td[11]), oi: num(td[12]),
    });
  }
  return out;
}

async function load() {
  const r = await fetch(URL, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', Accept: 'text/html' } });
  if (!r.ok) throw new Error(`NCDEX answered ${r.status}`);
  return parseNcdex(await r.text());
}

/** Quotes, at most CACHE_MS old; parallel callers share one fetch. */
export async function ncdexQuotes() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return { at: cache.at, rows: cache.data };
  if (!cache.wait) cache.wait = load().then(d => { cache = { at: Date.now(), data: d, wait: null }; }, e => { cache.wait = null; throw e; });
  await cache.wait;
  return { at: cache.at, rows: cache.data };
}
