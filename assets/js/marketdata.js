/* ---------------------------------------------------------------------
 * marketdata.js — company data via Alpha Vantage's free tier
 * (alphavantage.co — free signup, no card, no billing anywhere in this
 * code). Five endpoints, all keyless-CORS-friendly once a free key is
 * supplied by the visitor and stored only in their own browser:
 *   - GLOBAL_QUOTE        current price / day change
 *   - OVERVIEW             sector, description, P/E, P/B, EV/EBITDA,
 *                           beta, market cap, margins, growth, currency
 *   - TIME_SERIES_DAILY     daily OHLCV history for volatility / drawdown
 *   - INCOME_STATEMENT      annual revenue / margins / earnings trend
 *   - BALANCE_SHEET         debt & leverage
 *
 * Every field arrives independently or falls back to null — there is no
 * all-or-nothing failure. If a ticker isn't covered, or a single
 * endpoint fails or is rate-limited, the rest of the report still
 * renders and the affected fields clearly show "data not available"
 * rather than guessing.
 *
 * Rate-limit design: Alpha Vantage's free tier is a strict ~25
 * requests/day and 5/minute. A single ticker lookup costs exactly 5
 * requests, so each key is good for ~5 lookups/day. Every ticker's
 * result is cached in localStorage for 24h (fundamentals don't move
 * intraday) and nothing fetches automatically — only on explicit
 * ticker submit.
 * ------------------------------------------------------------------- */

const MarketDataModule = (() => {
  const API_BASE = 'https://www.alphavantage.co/query';
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const LS_KEY_API = 'cdd_alphavantage_api_key';
  const LS_KEY_CACHE_PREFIX = 'cdd_av_cache_v1_';

  function getApiKey() {
    try { return localStorage.getItem(LS_KEY_API) || ''; } catch { return ''; }
  }
  function setApiKey(key) {
    try {
      if (key) localStorage.setItem(LS_KEY_API, key.trim());
      else localStorage.removeItem(LS_KEY_API);
    } catch { /* localStorage unavailable — key just won't persist */ }
  }

  function cacheKey(ticker) { return LS_KEY_CACHE_PREFIX + ticker.toUpperCase(); }

  function readCache(ticker) {
    try {
      const raw = localStorage.getItem(cacheKey(ticker));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.timestamp !== 'number') return null;
      return parsed;
    } catch { return null; }
  }

  function writeCache(ticker, data) {
    try {
      localStorage.setItem(cacheKey(ticker), JSON.stringify({ timestamp: Date.now(), data }));
    } catch { /* non-fatal — storage full or unavailable */ }
  }

  /** Alpha Vantage signals failure via a 200 OK body with one of these keys instead of data. */
  function apiLevelError(json) {
    if (!json || typeof json !== 'object') return 'Unrecognized response';
    if (json['Error Message']) return json['Error Message'];
    if (json['Note']) return 'Rate limit reached (free tier: ~25 requests/day, 5/minute)';
    if (json['Information']) return json['Information'];
    return null;
  }

  const num = (v) => {
    if (v === undefined || v === null || v === 'None' || v === '-' || v === '') return null;
    const n = parseFloat(v);
    return isFinite(n) ? n : null;
  };

  function parseOverview(json) {
    const err = apiLevelError(json);
    if (err) return { error: err };
    if (!json || Object.keys(json).length === 0 || !json.Symbol) return null;
    return {
      name: json.Name || null,
      description: json.Description || null,
      exchange: json.Exchange || null,
      currency: json.Currency || null,
      sector: json.Sector || null,
      industry: json.Industry || null,
      marketCap: num(json.MarketCapitalization),
      ebitda: num(json.EBITDA),
      peRatio: num(json.PERatio) ?? num(json.TrailingPE),
      pegRatio: num(json.PEGRatio),
      pbRatio: num(json.PriceToBookRatio),
      evToEbitda: num(json.EVToEBITDA),
      evToRevenue: num(json.EVToRevenue),
      eps: num(json.EPS),
      bookValuePerShare: num(json.BookValue),
      revenueTTM: num(json.RevenueTTM),
      grossProfitTTM: num(json.GrossProfitTTM),
      profitMargin: num(json.ProfitMargin),
      operatingMargin: num(json.OperatingMarginTTM),
      revenueGrowthYoY: num(json.QuarterlyRevenueGrowthYOY),
      earningsGrowthYoY: num(json.QuarterlyEarningsGrowthYOY),
      sharesOutstanding: num(json.SharesOutstanding),
      beta: num(json.Beta),
      dividendYield: num(json.DividendYield),
      week52High: num(json['52WeekHigh']),
      week52Low: num(json['52WeekLow']),
    };
  }

  function parseQuote(json) {
    const err = apiLevelError(json);
    if (err) return { error: err };
    const q = json && json['Global Quote'];
    if (!q || Object.keys(q).length === 0 || !q['05. price']) return null;
    return {
      price: num(q['05. price']),
      previousClose: num(q['08. previous close']),
      change: num(q['09. change']),
      changePercent: num((q['10. change percent'] || '').replace('%', '')),
      volume: num(q['06. volume']),
      latestTradingDay: q['07. latest trading day'] || null,
    };
  }

  function parseDailySeries(json) {
    const err = apiLevelError(json);
    if (err) return { error: err };
    const series = json && json['Time Series (Daily)'];
    if (!series) return null;
    const rows = Object.entries(series)
      .map(([date, v]) => ({
        date,
        open: num(v['1. open']),
        high: num(v['2. high']),
        low: num(v['3. low']),
        close: num(v['4. close']),
        volume: num(v['5. volume']),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return rows;
  }

  function parseIncomeStatement(json) {
    const err = apiLevelError(json);
    if (err) return { error: err };
    if (!json || !Array.isArray(json.annualReports)) return null;
    return json.annualReports.map((r) => ({
      fiscalDateEnding: r.fiscalDateEnding,
      currency: r.reportedCurrency,
      totalRevenue: num(r.totalRevenue),
      grossProfit: num(r.grossProfit),
      operatingIncome: num(r.operatingIncome),
      ebitda: num(r.ebitda),
      netIncome: num(r.netIncome),
    })).sort((a, b) => a.fiscalDateEnding.localeCompare(b.fiscalDateEnding));
  }

  function parseBalanceSheet(json) {
    const err = apiLevelError(json);
    if (err) return { error: err };
    if (!json || !Array.isArray(json.annualReports)) return null;
    return json.annualReports.map((r) => ({
      fiscalDateEnding: r.fiscalDateEnding,
      currency: r.reportedCurrency,
      totalAssets: num(r.totalAssets),
      totalLiabilities: num(r.totalLiabilities),
      totalShareholderEquity: num(r.totalShareholderEquity),
      shortTermDebt: num(r.shortTermDebt),
      longTermDebt: num(r.longTermDebt),
      cashAndEquivalents: num(r.cashAndCashEquivalentsAtCarryingValue),
    })).sort((a, b) => a.fiscalDateEnding.localeCompare(b.fiscalDateEnding));
  }

  async function fetchJson(params, apiKey) {
    const qs = new URLSearchParams({ ...params, apikey: apiKey }).toString();
    const res = await fetch(`${API_BASE}?${qs}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /**
   * Loads everything needed for one ticker's report.
   * Returns { state: 'ok'|'no-key'|'not-found'|'rate-limited', fromCache,
   *   quote, overview, dailySeries, incomeStatement, balanceSheet, errors: {field: message} }
   * Each of quote/overview/dailySeries/incomeStatement/balanceSheet is
   * independently null if unavailable — callers must render each field
   * defensively, never assume a complete object.
   */
  async function load(ticker, { forceRefresh = false, onProgress = null } = {}) {
    const symbol = (ticker || '').trim().toUpperCase();
    const errors = {};
    if (!symbol) return { state: 'no-key', tickerRequested: symbol, errors };

    const apiKey = getApiKey();
    if (!apiKey) return { state: 'no-key', tickerRequested: symbol, errors };

    if (!forceRefresh) {
      const cached = readCache(symbol);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return { ...cached.data, fromCache: true, tickerRequested: symbol };
      }
    }

    const queried = normalizeForAlphaVantage(symbol);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // Fetched one at a time, not in parallel — Alpha Vantage enforces a
    // short-burst concurrency cap independent of its daily/per-minute quota
    // (observed directly: overlapping in-flight requests get rejected even
    // dispatched with a delay, since a large response like the full daily
    // series can still be in flight when the next one lands). A gap after
    // each completed response, not just before each dispatch, is what
    // actually avoids it.
    async function sequentialLoad(onProgress) {
      const steps = [
        ['quote', { function: 'GLOBAL_QUOTE', symbol: queried }, parseQuote],
        ['overview', { function: 'OVERVIEW', symbol: queried }, parseOverview],
        ['dailySeries', { function: 'TIME_SERIES_DAILY', symbol: queried, outputsize: 'full' }, parseDailySeries],
        ['incomeStatement', { function: 'INCOME_STATEMENT', symbol: queried }, parseIncomeStatement],
        ['balanceSheet', { function: 'BALANCE_SHEET', symbol: queried }, parseBalanceSheet],
      ];
      const out = {};
      for (let i = 0; i < steps.length; i++) {
        const [field, params, parser] = steps[i];
        if (onProgress) onProgress(field, i, steps.length);
        try {
          const raw = await fetchJson(params, apiKey);
          const parsed = parser(raw);
          if (parsed && parsed.error) { errors[field] = parsed.error; out[field] = null; }
          else if (parsed === null) { errors[field] = 'Not covered by the free data tier for this ticker'; out[field] = null; }
          else out[field] = parsed;
        } catch (err) {
          errors[field] = err.message || 'Fetch failed';
          out[field] = null;
        }
        if (i < steps.length - 1) await sleep(600);
      }
      return out;
    }

    const fetched = await sequentialLoad(onProgress);
    const { quote, overview, dailySeries, incomeStatement, balanceSheet } = fetched;

    let state = 'ok';
    if (!quote && !overview) {
      const rateLimited = Object.values(errors).some((e) => /rate limit/i.test(e));
      state = rateLimited ? 'rate-limited' : 'not-found';
    }

    const result = { state, tickerQueried: queried, quote, overview, dailySeries, incomeStatement, balanceSheet, errors };
    if (state === 'ok') writeCache(symbol, result);
    return { ...result, fromCache: false, tickerRequested: symbol };
  }

  return { getApiKey, setApiKey, load };
})();
