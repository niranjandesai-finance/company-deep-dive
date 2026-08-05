# Company Deep Dive

A live equity research report generator for **any ticker** — type a symbol and watch a report build section by section, like an analyst writing the note in real time. Dark, finance-terminal aesthetic, built with vanilla HTML/CSS/JS and [Chart.js](https://www.chartjs.org/). No backend, no build step. Companion project to [risk-command-center](https://github.com/Nnd1106/risk-command-center) and [valuation-command-center](https://github.com/Nnd1106/valuation-command-center), reusing their DCF and risk-metric logic.

**Live demo:** https://nnd1106.github.io/company-deep-dive/

## What it builds, in order

1. **Header** — company name, ticker, live price, day change, sector, market cap, 52-week range.
2. **Business overview** — company description from Alpha Vantage's company-overview endpoint.
3. **Financial trends** — revenue, gross/operating/net margin, and net income across up to the last 6 fiscal years, as a combo chart + table.
4. **Valuation snapshot** — trailing P/E, P/B, EV/EBITDA, and dividend yield, read against an *illustrative* sector benchmark range (see below), plus the same two-stage DCF model from valuation-command-center with adjustable growth/margin/WACC/tax/terminal-growth sliders and a live intrinsic-value readout.
5. **Risk flags** — annualized volatility and max drawdown computed directly from up to ~2 years of daily closes (same drawdown logic as market-simulator), reported beta, and a debt/equity leverage read from the latest balance sheet.
6. **Analyst-style summary** — a rule-based paragraph, *not AI-generated*. Every sentence is a template filled from a number computed elsewhere on the page; a claim is simply omitted (never guessed) if its underlying figure wasn't available. Ends with an explicit "illustrative view, not investment advice" disclaimer.

Sections reveal with a short staged animation as their data becomes available — the pacing is presentation choreography over already-fetched real data, not simulated network delay.

## Any ticker, any currency

Nothing is hardcoded to one company. Type any ticker (`AAPL`, `MSFT`, `INFY.NS`, `TCS.NS`, `RELIANCE.NS`, `TSCO.LON`, ...) and the report renders in the right currency, guessed from the ticker's exchange suffix and confirmed by the live-fetched currency (`en-IN` groups INR as lakh/crore with Cr/L compact suffixes; other currencies group normally with K/M/B/T).

## Data source

[Alpha Vantage's free tier](https://www.alphavantage.co/support/#api-key) — free email signup, **no credit card, no billing anywhere in this flow.** Paste a key into the setup card at the top of the page; it's saved only in your browser's `localStorage` and sent nowhere except directly to Alpha Vantage.

**Why this and not a keyless source:** Yahoo Finance's fundamentals endpoint now requires session-cookie auth (returns `401` anonymously as of this build) and its keyless chart endpoint has no CORS headers, so a browser can't call it directly. Stooq now gates requests behind a JS proof-of-work challenge. Public CORS-proxy workarounds weren't dependable in testing. Alpha Vantage remains the one free, no-card option that a static page can call directly (confirmed CORS-enabled) — the tradeoff is a real free-tier API, not a zero-setup one.

**What that free tier means in practice:**
- One report costs exactly 5 requests (quote, overview, daily price history, income statement, balance sheet), fetched **sequentially with a short gap between each** — Alpha Vantage enforces a short-burst concurrency cap independent of its daily quota, and firing all 5 at once (even staggered by dispatch time) trips it, since a large response can still be in flight when the next request lands.
- The free tier allows ~25 requests/day, so one key is good for roughly **5 report generations per day**.
- Every field is independently rendered — a failed or unavailable field shows "Data not available" rather than guessing, and the rest of the report still renders normally.
- Results are cached in `localStorage` for 24h, so reloading the same ticker costs nothing.
- Indian tickers: Alpha Vantage documents NSE/BSE coverage via a `.BSE` suffix, not the more common `.NS`/`.BO`; this app auto-normalizes (`INFY.NS` → queries `INFY.BSE`).

## Sector benchmark — what it is and isn't

No free API publishes a live "sector average P/E." The valuation section instead shows a static reference table of typical long-run multiple ranges by broad sector (e.g. Technology, Financials, Healthcare) — a common equity-research rule of thumb, not a computed market statistic. It is always labeled "illustrative reference, not live data," and the analyst summary carries the same caveat whenever it references that comparison.

## Running locally

No build step — any static file server works:

```bash
npx http-server -p 8080
# then open http://localhost:8080
```

## Stack

Pure HTML/CSS/JS + Chart.js (via CDN). No frameworks, no bundler, no backend. Nothing here is investment advice.
