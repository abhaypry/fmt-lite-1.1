# FMT Lite 1.1 — Broker Back-Office (Web Edition)

A web re-build of the offline **FMT Pro** commodity / F&O / equity broker back-office ERP.
Same functions as the desktop software, delivered as a browser application: the front-end runs on
**GitHub Pages**, the API and database run on **Supabase**. The original FMT Pro files
(`FMT Pro/*.mdb`, `*.exe`) are **never modified** — this app is a clean re-implementation of the
same domain.

---

## 1. Quick start (local)

```powershell
cd "E:\Google\FMT Lite\FMT lite 1.1"
npm run setup
npm run build
npm run local
```

Then open **http://localhost:4100**. `npm run local` starts an embedded Postgres (PGlite, data in
`dev/.pgdata`) and the same API code that runs on Supabase. `npm run dev` adds the Vite dev server
(http://localhost:5173) with hot reload.

- **Login:** user `Administrator`, password `admin` — change it at once on a deployed site
  (Utility → Change Password).
- A fresh database has no company: create one on the company screen (tick *demo data* to get
  sample masters).

---

## 2. Technology

| Layer | Choice |
|-------|--------|
| Front-end | React + Vite + TypeScript, static build deployed to GitHub Pages |
| API | Express app in one Supabase Edge Function (`supabase/functions/api`) |
| Database | Supabase Postgres; schema in `supabase/migrations` (row-level security on, no public access) |
| Auth | `USER_MAST` table; login returns a signed 12-hour token sent as `X-FMT-Token` |

**Backup** downloads a JSON file of every table; **Restore** loads such a file back (replaces all data).

### Deploying (GitHub Actions)

1. Create a Supabase project; note its *project ref* and database password.
2. Create a Supabase access token (Account → Access Tokens).
3. In the GitHub repo settings add secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and the
   variable `SUPABASE_PROJECT_REF`; set Pages → Source to *GitHub Actions*.
4. Run the **Deploy Supabase** workflow, then **Deploy frontend to GitHub Pages**. Later pushes to
   `main` redeploy whatever changed.

Optional function secrets (`supabase secrets set`): `FMT_SECRET` (token signing key) and
`FMT_ALLOWED_ORIGINS` (e.g. `https://<user>.github.io`).

The old SQLite server in `server/` and `render.yaml` are legacy and no longer used.

### How the original data was understood
FMT Pro stores data in password-protected MS-Access (Jet 3.x) `.mdb` files. The Jet password was
recovered from the header (XOR of the bytes at offset `0x42` with the fixed Jet key → `IndoFmt`)
and the schema was read read-only via 32-bit `Microsoft.Jet.OLEDB.4.0`. The 82 data tables and the
180-row `MENU_DSGN` menu tree were the blueprint for this re-build. No original file was written to.

### Importing a company from FMT Pro
```powershell
npm run import:fmtpro -- --mdb "C:\path\to\FMT Pro\data\FEX0126.mdb"
```
Copies the `.mdb` (and `CoPrm.MDB` next to it) to a temp folder, reads the copy with 32-bit
PowerShell + Jet (`dev/fmtpro/export-mdb.ps1`, Windows only) and loads the company into the database
in `FMT_DB_URL` (default: the local one of `npm run db`, which must be running). The company is
replaced as a whole, so it can be run again. Options: `--co` (target company code), `--yr` (year).

Moved over: company / year / software set-up, exchanges, instrument types, all symbols and
contracts, clients with brokerage detail, balance-sheet groups, day books, tax masters, ledger and
settlement parameters, parameter lists, rate register, every trade slip and the ledger. Trades FMT
Pro has billed stay settled and its settlement journal stays in the ledger, so balances match FMT Pro.
Note FMT Pro's contract number is the expiry date (`2026-08-05`), shared by many symbols: a contract
is always symbol + contract number, and a symbol is exchange + instrument type + code.

---

## 3. Daily workflow

```
Masters ──▶ Rate Register / Import Bhavcopy ──▶ Punch Trades ──▶ Close Settlement ──▶ Reports
   (once)        (daily close prices)            (client deals)   (bills + ledger)   (view/print)
```

1. **Set up masters** — Exchange, Commodity, Contract, Client, Account, Tax, Day Book.
2. **Enter daily rates** — type them in Rate Register, or import a bhavcopy CSV (close price
   becomes the settlement rate).
3. **Punch trades** — client buy/sell under Transaction → Futur / Equity / Option.
4. **Act on positions** — Cut / Delivery before expiry; Opening entries for carry-forward.
5. **Close Settlement** — nets positions, computes brokerage + statutory charges, generates
   bills and double-entry ledger postings.
6. **Report** — net positions, bills, client ledgers, trial balance, P&L, balance sheet.

---

## 4. Accounting model

Every money movement is **double-entry** in one combined ledger table (`LEDR_DATA`), keyed by either
an **account** (`ACCT_MAST`) or a **client/member** (`MEMB_MAST`). Balances = opening balance
(`ACCT_OPBL` / `MEMB_OPBL`) + sum of ledger debits − credits.

- `bal > 0` → **Debit** balance (asset / receivable)
- `bal < 0` → **Credit** balance (liability / payable)

Group types on `BSGR_MAST` drive the final reports: **A**sset, **L**iability, **I**ncome, **E**xpense.

### Settlement posting
For each client+contract up to the settlement date:
- **Realized P/L** on squared quantity = `min(buyQty,sellQty) × (avgSell − avgBuy)`
- **MTM** on the open leg = `|netQty| × (settlementRate − openAvg)`
- **Charges** from the tax masters:
  - Brokerage — per-lot and/or % of turnover (set at run time)
  - STT — sell-side, `0.02%` futures (`STAX_DETL` tax code 200)
  - Exchange / SEBI — both sides, `0.0035%` turnover (code 300)
  - Stamp duty — buy-side, `0.002%` (code 500)
  - GST / Service tax — `18%` of brokerage (code 100)
- **Net amount** = `profit + mtm − brokerage − stt − exch − stamp − gst`

Each settlement batch is balanced by a contra posting to **920001 Exchange Settlement A/c**, so the
trial balance always ties. Settlements are **idempotent** per (company, year, exchange, date) and can
be **rolled back** (trades reopen, bills and postings are removed).

### Margin interest (product method)
`interest = Σ(shortfall × days) × rate ÷ 36500`, where shortfall = required − collected margin for
each holding period. Can be posted to the ledger (income account **420001**).

### Option (Limit) posting
Nets option premium per client+contract+strike+type; realized premium on squared lots is posted to
the client ledger against **410002 Option Premium Income**.

---

## 5. Screen reference

Menu structure mirrors the desktop FMT. Every item below is a working screen.

### MASTER
| Screen | Purpose |
|--------|---------|
| Exchange Master | Trading exchanges / segments (MCX, NCDEX, NSEFO, NSEEQ, BSEEQ) |
| Commodity Master | Tradable commodities / symbols, lot size |
| Contract Master | Expiry-wise contracts, base price, tradable lot |
| Equity Scrip Master | Cash-segment shares / ISIN |
| Balance Sheet Group Master | Account groups (Asset/Liability/Income/Expense) |
| Account Master | Ledger accounts |
| Account / Client Opening Balance | Year-start balances (Dr/Cr) |
| Client Master | Clients / sub-brokers, interest rates |
| Day Book Master | Voucher day books |
| Ledger Parameter Master | Which ledger account each day book posts into |
| Settlement Parameter Master | Ledger accounts used when settling an exchange |
| Tax Master | STT / SEBI / stamp / GST rates |
| Client Type Master | Client categories + default brokerage |
| Terminal User Master | Exchange trading-terminal IDs (UTID) |
| Instrument Type | Instrument / product types per exchange |
| Software SetUp | Charge & tax on/off switches |
| Company SetUp | Company details |

### TRANSACTION
| Screen | Purpose |
|--------|---------|
| Rate Register | Daily open/high/low/close (settlement) + cut/delivery rates |
| Client / Exchange Transaction | Futures buy/sell trade entry |
| Cut Transaction | Square off open positions at the cut rate (type C) |
| Delivery Transaction | Mark positions for delivery (type D) |
| Opening Transaction | Brought-forward (B/F) open positions at carry rate (type O) |
| Limit / Commodity Option Entry | CALL/PUT option entry — strike & premium |
| Stock Option Transaction | Stock-option client / exchange entry |
| Equity Client / Exchange Transaction | Cash-segment trade entry |
| Equity Demat Transaction | Share receipt (credit) / delivery (debit) per client |
| Cash / Bank Book, Rojmel, Journal, Clearing | Double-entry voucher entry by day book |
| Margin Data | Margin requirement (reg/special/tender/delivery) vs collected |
| Bank Data | Settlement-bank statement lines for reconciliation |

### REPORTS
| Screen | Purpose |
|--------|---------|
| Master Reports | Commodity / Contract / Client / Account / Group listings, Brokerage Master |
| Rate Report | Datewise / commoditywise rate register |
| Contract Book | Chronological trade list with value |
| Net Open Position (Oliya) | Open lots per client + contract |
| Net Clearing (Net Valan) | Net position valued at close rate, MTM P/L |
| Current Position & Margin | Open-position value + margin status per client |
| Contract Note / Bill Summary | Settled bill lines + totals |
| Clearing Report (Ankada) | Client-wise settled totals |
| Turn Over Report | Buy / sell / total turnover per client |
| Brokerage Report | Brokerage + GST billed per client |
| Option List / Diary | Open option positions / chronological option trades |
| Equity Transaction List / Current Position | Cash-segment trades / holdings |
| Demat Holdings | Net shares per client + scrip |
| Client Ledger / Balance / Margin Balance | Per-client ledger, trial, margin |
| Day-Book Reports | Cash / Bank / Journal / Rojmel books |
| Trial Balance | Every account with Dr/Cr balance |
| Balance Sheet | Liabilities + capital vs assets (carries net P/L) |
| Profit & Loss | Expenses vs income, net profit/loss |
| Trial Balance Difference | Dr vs Cr, difference (should be 0) |
| Interest on Margin | Product-method shortfall interest, postable to ledger |

### IMPORT DATA
CSV bhavcopy import for MCX / NCDEX / NMCEX / NSE F&O / NSE Equity / BSE. Header row required
(`SYMBOL/CONTRACT, OPEN, HIGH, LOW, CLOSE/SETTLE_PR`); close price updates matching contracts'
settlement rate.

### UTILITY
| Screen | Purpose |
|--------|---------|
| Close / Roll Back / Back Dated Settlement | Run or reverse a settlement for a date |
| Brokerage / Bulk / Bill No / Contract Note No | Settlement helpers (Close Settlement screen) |
| Posting Cut-off Transaction | Cut open positions before posting |
| Option (Limit) Posting | Settle option premium to the ledger |
| Equity Settlements | Close / roll back / back-dated on equity exchanges |
| Ledger Reposting | Verify ledger postings are intact |
| Renumbering Voucher No. | Resequence vouchers in a day book by date |
| B/F Balances | Carry closing balances to next-year opening |
| Find Master Missing | Accounts without a group; trades/ledger with missing masters |
| Remove Data | Delete transaction / account / all data for the year |
| Backup / Restore / Compress / Recover | Copy file / VACUUM / integrity check |
| User Maintenance / Change Password / User Rights | Login users and passwords |
| Calculator | Simple on-screen calculator |

---

## 6. Data files & folders

```
FMT lite 1.1/
├─ server/
│  ├─ index.js        API routes (Express)
│  ├─ db.js           schema + seed (node:sqlite)
│  ├─ settlement.js   settlement + option-posting engine
│  ├─ reports.js      all report builders
│  └─ data/fmt.db     ← the whole company book (back this up)
└─ client/
   ├─ src/            React app (App, pages, masters, menu, api)
   └─ dist/           built static site (served by the server)
```

---

## 7. Deploy to the web (free)

The backend is self-contained in `server/` (Express + `node:sqlite`) and serves the built
client from `client/dist`. Any host that runs **Node 22+** works. A `render.yaml` blueprint is
included.

**Build command:** `cd client && npm install && npm run build && cd ../server && npm install`
**Start command:** `cd server && npm start`
**Node version:** 22+ (pinned in `.node-version` / `NODE_VERSION`)

### Render (blueprint included)
1. Push this repo to GitHub (done).
2. Render dashboard → **New ▸ Blueprint** → pick the repo → **Apply**. It reads `render.yaml`.
3. Wait for build; open the `*.onrender.com` URL.

> Free tier filesystem is **ephemeral** — the SQLite DB resets to the seeded demo on each
> restart. For permanent data, upgrade the service to a paid plan and uncomment the `disk` +
> `FMT_DB` blocks in `render.yaml` (puts the DB on a persistent volume).

### Other free Node hosts
| Host | Free tier | Persistent SQLite | Notes |
|------|-----------|-------------------|-------|
| **Render** | yes (sleeps when idle) | paid disk only | blueprint included |
| **Fly.io** | small always-on allowance | yes (free volume) | best for keeping data; needs a Dockerfile/`fly launch` |
| **Koyeb** | one free web service | ephemeral | simple Git deploy |
| **Railway** | trial credit, then paid | yes (volume) | easiest UX |
| **Replit** | yes | yes (on Reserved VM) | run in-browser |

---

## 8. Notes

- **Demo data** is seeded on first run (one company, 4 clients, commodities, contracts, tax masters,
  day books, equity scrips). Delete `server/data/fmt.db` and restart to reset to a clean seed.
- **Charges** are controlled by the Software SetUp switches (brokerage / STT / exchange / stamp /
  GST on or off) and the rates in Tax Master.
- **The original FMT Pro software is untouched** — this edition only *read* its schema to match
  behaviour; it writes nothing back to the `.mdb`/`.exe` files.

---

## 8. Android app (`android/`)

A native Android app (`com.fmtlite.app`, Android 8+) that opens the live website
(`https://abhaypry.github.io/fmt-lite-1.1/`) full-screen. Same screens, same server, same data as the
browser — every web deploy shows up in the app at once, with no app update. The app adds what a bare
WebView lacks:

| Site feature | In the app |
|--------------|------------|
| Backup download (`<a download>` blob) | Saved to the phone's **Downloads** folder |
| Restore / Import file inputs | Android file picker |
| Print (reports) | Android print dialog (printer or *Save as PDF*) |
| `confirm()` / `alert()` | Native dialog titled *FMT Lite* |
| Esc / Ctrl+F4 | **Back** key: closes the open pick list / dialog, then the front window; on Home, press twice to exit |
| Login (sessionStorage) | Kept if Android closes the app in the background; a fresh start asks for login, as a new tab does |
| No internet | *Cannot reach FMT Lite* page with Retry |

Pinch-zoom works on the desktop-sized screens; landscape gives more room.

### Build

Needs Android Studio (its JDK + SDK). From `android/`:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew assembleRelease     # app\build\outputs\apk\release\app-release.apk
```

Release signing reads `android/keystore.properties` (git-ignored: `storeFile`, `storePassword`,
`keyAlias`, `keyPassword`). **Keep the keystore and its password safe** — every update of the app must be
signed with the same key, or phones refuse to install it over the old one. Raise `versionCode` in
`app/build.gradle` for each release.

To try the app against the local server: `.\gradlew assembleDebug -PsiteUrl=http://10.0.2.2:4100/`
(the emulator's address for this PC; a phone on the same Wi-Fi uses the PC's LAN IP).
