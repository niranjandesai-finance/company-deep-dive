/* ---------------------------------------------------------------------
 * utils.js — formatting + small math helpers shared across modules.
 * Currency handling is ticker-driven (not hardcoded to one market) so the
 * same code path renders correctly for a US, UK, or Indian company.
 * ------------------------------------------------------------------- */

const CURRENCY_LOCALE = {
  INR: 'en-IN', USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', JPY: 'ja-JP',
  CAD: 'en-CA', AUD: 'en-AU', HKD: 'en-HK', CNY: 'zh-CN', SGD: 'en-SG',
  CHF: 'de-CH', ZAR: 'en-ZA', BRL: 'pt-BR',
};

const CURRENCY_SYMBOL = {
  INR: '₹', USD: '$', GBP: '£', EUR: '€', JPY: '¥', CAD: 'C$', AUD: 'A$',
  HKD: 'HK$', CNY: '¥', SGD: 'S$', CHF: 'CHF ', ZAR: 'R', BRL: 'R$',
};

function currencySymbol(code) {
  return CURRENCY_SYMBOL[code] || (code ? code + ' ' : '$');
}

/** Formats a value in the given ISO currency code with regionally-correct digit grouping. */
function fmtCurrency(value, currencyCode, decimals = 2) {
  if (value === null || value === undefined || !isFinite(value)) return 'Data not available';
  const locale = CURRENCY_LOCALE[currencyCode] || 'en-US';
  const symbol = currencySymbol(currencyCode);
  return symbol + value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Compact large-number suffixes, regionally aware: Lakh/Crore for INR, K/M/B/T otherwise. */
function fmtCompactCurrency(value, currencyCode) {
  if (value === null || value === undefined || !isFinite(value)) return 'Data not available';
  const symbol = currencySymbol(currencyCode);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (currencyCode === 'INR') {
    if (abs >= 1e7) return sign + symbol + (abs / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Cr';
    if (abs >= 1e5) return sign + symbol + (abs / 1e5).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' L';
    if (abs >= 1e3) return sign + symbol + (abs / 1e3).toFixed(1) + 'K';
    return sign + symbol + abs.toFixed(0);
  }
  if (abs >= 1e12) return sign + symbol + (abs / 1e12).toFixed(2) + 'T';
  if (abs >= 1e9) return sign + symbol + (abs / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return sign + symbol + (abs / 1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return sign + symbol + (abs / 1e3).toFixed(1) + 'K';
  return sign + symbol + abs.toFixed(0);
}

const fmtPct = (v, decimals = 1) => {
  if (v === null || v === undefined || !isFinite(v)) return 'Data not available';
  return (v * 100).toFixed(decimals) + '%';
};

const fmtNum = (v, decimals = 2) => (v === null || v === undefined || !isFinite(v)) ? 'Data not available' : v.toFixed(decimals);

const fmtMultiple = (v, decimals = 1) => (v === null || v === undefined || !isFinite(v)) ? 'n/a' : v.toFixed(decimals) + '×';

const mean = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

const stdDev = (arr) => {
  if (!arr || arr.length < 2) return null;
  const m = mean(arr);
  const variance = arr.reduce((a, b) => a + (b - m) * (b - m), 0) / (arr.length - 1);
  return Math.sqrt(variance);
};

const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Linear-interpolated percentile (p in [0,100]) of a numeric array. */
function percentile(arr, p) {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Ticker → likely currency + exchange label, used for immediate display
 * before any live data resolves, and as a fallback if the fetch omits
 * currency. Convention matches the widely-used Yahoo-style exchange
 * suffix scheme (e.g. INFY.NS, RELIANCE.BO, VOD.L).
 */
const TICKER_SUFFIX_INFO = {
  NS: { currency: 'INR', exchange: 'NSE' }, BO: { currency: 'INR', exchange: 'BSE' }, BSE: { currency: 'INR', exchange: 'BSE' },
  L: { currency: 'GBP', exchange: 'LSE' },
  TO: { currency: 'CAD', exchange: 'TSX' }, V: { currency: 'CAD', exchange: 'TSXV' },
  AX: { currency: 'AUD', exchange: 'ASX' },
  DE: { currency: 'EUR', exchange: 'XETRA' }, PA: { currency: 'EUR', exchange: 'Euronext Paris' },
  AS: { currency: 'EUR', exchange: 'Euronext Amsterdam' }, MI: { currency: 'EUR', exchange: 'Borsa Italiana' },
  T: { currency: 'JPY', exchange: 'TSE' },
  HK: { currency: 'HKD', exchange: 'HKEX' },
  SS: { currency: 'CNY', exchange: 'SSE' }, SZ: { currency: 'CNY', exchange: 'SZSE' },
  SI: { currency: 'SGD', exchange: 'SGX' },
};

function guessTickerInfo(ticker) {
  const parts = (ticker || '').trim().toUpperCase().split('.');
  if (parts.length > 1) {
    const suffix = parts[parts.length - 1];
    if (TICKER_SUFFIX_INFO[suffix]) return TICKER_SUFFIX_INFO[suffix];
  }
  return { currency: 'USD', exchange: null };
}

/** Strips a suffix like ".NS"/".BO" for display purposes, keeps the base symbol. */
function tickerBaseSymbol(ticker) {
  return (ticker || '').trim().toUpperCase().split('.')[0];
}

/** Alpha Vantage's documented Indian-exchange convention is ".BSE"; the widely-typed
 * Yahoo-style ".NS"/".BO" suffixes aren't in their symbol format, so normalize. */
function normalizeForAlphaVantage(symbol) {
  const m = symbol.match(/^(.+)\.(NS|BO)$/i);
  return m ? `${m[1]}.BSE` : symbol;
}
