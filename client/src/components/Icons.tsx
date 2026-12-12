// Line-icon set for the ribbon (24×24, stroke-drawn, currentColor), shown on a
// softly tinted tile whose tone groups the buttons by kind of work.
import { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 13.8c2.2.8 3.5 3 3.5 6.2" /></>,
  landmark: <path d="M3 21h18M4 10h16M12 3l9 5H3l9-5zM6 10v8M10 10v8M14 10v8M18 10v8" />,
  hash: <path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" />,
  contract: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  trending: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  scale: <path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z" />,
  receipt: <><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>,
  sliders: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  percent: <><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /></>,
  cog: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  building: <><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3" /></>,
  candle: <><path d="M7 3v4M7 15v6M17 5v3M17 16v3" /><rect x="5" y="7" width="4" height="8" rx="1" /><rect x="15" y="8" width="4" height="8" rx="1" /></>,
  scissors: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.1 8.1 20 20M8.1 15.9 20 4" /></>,
  truck: <><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7" /><circle cx="6" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>,
  notebook: <><rect x="5" y="3" width="15" height="18" rx="2" /><path d="M9 3v18M2 7h3M2 12h3M2 17h3M12 8h5M12 12h5" /></>,
  pen: <><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /><path d="m14 6 4 4" /></>,
  calculator: <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" /></>,
  bars: <path d="M3 21h18M6 17v-6M11 17V5M16 17V9M21 17v-3" />,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  coins: <><ellipse cx="9" cy="7" rx="6" ry="3" /><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" /><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3" /></>,
  repeat: <><path d="m17 2 4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  save: <><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M7 3v5h8V3M7 21v-7h10v7" /></>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" /><path d="M21 3v5h-5" /></>,
  archive: <><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></>,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  trash: <path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6" />,
  wrench: <path d="M15 4a5 5 0 0 0-4.6 6.9L3 18.3 5.7 21l7.4-7.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z" />,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l3 3M15 8l2 2" /></>,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  switch: <path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16" />,
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 9h1M9 13h6M9 17h6" /></>,
  pie: <><path d="M21 12A9 9 0 1 1 12 3v9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  wallet: <><path d="M3 7a2 2 0 0 1 2-2h13v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M16 13.5h.01" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  tick: <path d="m5 12 5 5 9-10" />,
  printer: <><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>,
  home: <><path d="m3 11 9-8 9 8" /><path d="M5 9.5V21h14V9.5M10 21v-6h4v6" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
};

export type Tone = 'blue' | 'teal' | 'violet' | 'green' | 'amber' | 'rose' | 'slate' | 'indigo';

/** Bare stroke icon. */
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name] || P.file}</svg>
  );
}
/** The app's logo (same picture as the Android launcher icon). */
export function AppLogo({ size = 32 }: { size?: number }) {
  return <img className="app-logo" src={`${import.meta.env.BASE_URL}logo.svg`} width={size} height={size} alt="Sodabook" draggable={false} />;
}
/** Icon on a tinted rounded tile (ribbon buttons). */
// 3D icons: 3dicons.co "color" renders (CC0, by realvjy), 128 px copies in public/icons3d.
// Shown District-style: the 3D object on a dark (or soft light) rounded card.
const ICONS3D = new Set('activity archive bars book building calculator calendar candle cash check cog coins contract download file hash home key landmark layers list logout monitor notebook pen percent phone pie printer receipt refresh repeat save scale scissors search shield sliders switch tag target tick trash trending truck undo user users wallet wrench'.split(' '));
export function Tile({ name, tone, size = 'lg' }: { name: string; tone: Tone; size?: 'lg' | 'sm' }) {
  return <span className={`tile tone-${tone} ${size}`}>
    {ICONS3D.has(name)
      ? <img src={`${import.meta.env.BASE_URL}icons3d/${name}.png`} alt="" draggable={false} loading="lazy" />
      : <Icon name={name} size={size === 'lg' ? 21 : 15} />}
  </span>;
}

// label → [icon, tone]; first match wins. Items shown side by side (same menu group, phone
// home screen, ribbon card) must not share an icon: run a sibling check after changing this.
const MAP: [RegExp, string, Tone][] = [
  // top-level menus
  [/^master$/i, 'layers', 'blue'], [/^transaction$/i, 'repeat', 'teal'], [/^reports$/i, 'bars', 'violet'], [/^utility$/i, 'wrench', 'amber'],
  // import: one per exchange
  [/import.*\bmcx/i, 'coins', 'teal'], [/import.*ncdex/i, 'scale', 'teal'], [/import.*nmcex/i, 'layers', 'teal'],
  [/import.*nse deriv/i, 'activity', 'teal'], [/import.*nse equit/i, 'trending', 'teal'], [/import.*bse/i, 'building', 'teal'],
  [/watch/i, 'monitor', 'green'], [/theme/i, 'moon', 'slate'],
  [/log ?out|^exit/i, 'logout', 'rose'], [/change company|switch/i, 'switch', 'slate'],
  // transaction kinds (client / exchange / opening / demat side of a trade)
  [/client trans/i, 'user', 'teal'], [/exchange trans/i, 'landmark', 'teal'], [/opening trans/i, 'calendar', 'teal'],
  [/demat trans/i, 'archive', 'teal'], [/commodity option/i, 'coins', 'teal'],
  // report groups
  [/^master report$/i, 'layers', 'violet'], [/^client reports$/i, 'users', 'violet'],
  [/current settlement rep/i, 'activity', 'violet'], [/close settlement rep/i, 'check', 'violet'],
  [/equity settlements/i, 'trending', 'amber'], [/data ?base management/i, 'save', 'amber'], [/security maint/i, 'shield', 'slate'],
  [/parameter and other/i, 'sliders', 'blue'],
  // settlement report screens
  [/clearing report exchange/i, 'landmark', 'violet'], [/ankada/i, 'hash', 'violet'],
  [/bill exchange|bill printing/i, 'printer', 'violet'], [/bill stock market/i, 'building', 'violet'], [/bill ?sum/i, 'tag', 'violet'],
  [/contract note no/i, 'hash', 'amber'], [/bulk contract/i, 'list', 'amber'], [/back dated/i, 'calendar', 'amber'],
  [/option list/i, 'list', 'violet'], [/diary/i, 'notebook', 'violet'], [/stock summary/i, 'list', 'violet'],
  [/cur ?pos$|current poss?ition$/i, 'sliders', 'violet'], [/client balance/i, 'wallet', 'violet'],
  [/datewise/i, 'calendar', 'teal'], [/commoditywise/i, 'candle', 'teal'], [/eqt ?report/i, 'hash', 'teal'],
  // accounts
  [/payment/i, 'coins', 'green'], [/reconcil/i, 'tick', 'green'], [/journal book/i, 'book', 'green'],
  [/trial balance diff|difference/i, 'calculator', 'indigo'], [/trial zoom/i, 'search', 'indigo'], [/balance zoom/i, 'layers', 'indigo'],
  [/profit|loss/i, 'wallet', 'indigo'], [/interest/i, 'percent', 'indigo'],
  // maintenance
  [/ledger reposting/i, 'refresh', 'amber'], [/renumber/i, 'hash', 'amber'], [/b\/f/i, 'repeat', 'amber'], [/recover/i, 'wrench', 'amber'],
  [/settlement param/i, 'check', 'slate'],
  // general rules
  [/client type/i, 'tag', 'blue'], [/client ?master|^client$/i, 'user', 'blue'], [/client opening/i, 'coins', 'blue'],
  [/devices/i, 'phone', 'slate'], [/user right/i, 'shield', 'slate'], [/terminal/i, 'monitor', 'slate'], [/user/i, 'users', 'slate'],
  [/password/i, 'key', 'slate'], [/exchange master/i, 'landmark', 'blue'], [/symbol|commodity master/i, 'hash', 'blue'],
  [/contract note/i, 'receipt', 'violet'], [/contract book|soda/i, 'list', 'violet'], [/contract/i, 'contract', 'blue'],
  [/scrip/i, 'trending', 'blue'], [/balance sheet group/i, 'layers', 'blue'], [/balance sheet/i, 'pie', 'indigo'],
  [/trial|tr\.bal/i, 'scale', 'indigo'], [/account opening/i, 'wallet', 'blue'], [/account master/i, 'book', 'blue'],
  [/day book/i, 'calendar', 'slate'], [/ledger param/i, 'sliders', 'slate'], [/ledger/i, 'book', 'indigo'],
  [/tax/i, 'percent', 'slate'], [/instrument/i, 'layers', 'slate'], [/software/i, 'cog', 'slate'], [/company/i, 'building', 'slate'],
  [/rate/i, 'activity', 'teal'], [/cut/i, 'scissors', 'teal'], [/delivery/i, 'truck', 'teal'], [/option|limit/i, 'target', 'teal'],
  [/cash/i, 'cash', 'green'], [/bank/i, 'landmark', 'green'], [/rojmel|roj ?mel/i, 'calendar', 'green'], [/journal/i, 'pen', 'green'],
  [/clearing|clg|valan/i, 'calculator', 'violet'], [/margin/i, 'shield', 'violet'],
  [/nop|oliya|position/i, 'activity', 'violet'], [/bill|receipt/i, 'receipt', 'violet'],
  [/brokerage/i, 'coins', 'violet'], [/turn ?over/i, 'repeat', 'violet'], [/roll ?back/i, 'undo', 'amber'],
  [/settle|posting|generation|bulk/i, 'check', 'amber'], [/backup/i, 'save', 'amber'], [/restore/i, 'refresh', 'amber'],
  [/compress/i, 'archive', 'amber'], [/import/i, 'download', 'teal'], [/calculator/i, 'calculator', 'slate'],
  [/remove|^all$/i, 'trash', 'rose'], [/missing/i, 'search', 'amber'], [/maintenance/i, 'wrench', 'amber'],
  [/final/i, 'pie', 'indigo'], [/account/i, 'wallet', 'green'],
  [/equity|eqt/i, 'trending', 'teal'], [/demat|holding/i, 'archive', 'violet'], [/tran/i, 'repeat', 'teal'],
  [/report|list|book/i, 'file', 'violet'],
];
export function iconFor(label: string): [string, Tone] {
  const m = MAP.find(([re]) => re.test(label));
  return m ? [m[1], m[2]] : ['file', 'slate'];
}
