/* ---------------------------------------------------------------------
 * risk.js — volatility and max drawdown computed directly from daily
 * closing prices (last ~2 years of the fetched series), plus a
 * severity read used for the risk-flag badges. Beta is reported as
 * given by Alpha Vantage's OVERVIEW (computing an independent beta
 * would require a benchmark-index price series — a 6th API call the
 * free tier's rate limit doesn't afford), and is clearly labeled as such.
 * ------------------------------------------------------------------- */

const RiskModule = (() => {
  const TRADING_DAYS_YEAR = 252;
  const LOOKBACK_DAYS = 504; // ~2 trading years

  function dailyReturns(closes) {
    const rets = [];
    for (let i = 1; i < closes.length; i++) {
      if (closes[i - 1] > 0) rets.push(closes[i] / closes[i - 1] - 1);
    }
    return rets;
  }

  /** Annualized volatility (stdev of daily returns × √252) over the last ~2 years available. */
  function annualizedVolatility(dailySeries) {
    if (!dailySeries || dailySeries.length < 20) return null;
    const window = dailySeries.slice(-LOOKBACK_DAYS);
    const closes = window.map((d) => d.close).filter((c) => c !== null && isFinite(c));
    if (closes.length < 20) return null;
    const rets = dailyReturns(closes);
    const sd = stdDev(rets);
    return sd === null ? null : sd * Math.sqrt(TRADING_DAYS_YEAR);
  }

  /** Max peak-to-trough decline over the last ~2 years available. */
  function maxDrawdown(dailySeries) {
    if (!dailySeries || dailySeries.length < 20) return null;
    const window = dailySeries.slice(-LOOKBACK_DAYS);
    const closes = window.map((d) => d.close).filter((c) => c !== null && isFinite(c));
    if (closes.length < 20) return null;
    let peak = closes[0], worst = 0, peakIdx = 0, worstPeakIdx = 0, worstTroughIdx = 0;
    for (let i = 0; i < closes.length; i++) {
      if (closes[i] > peak) { peak = closes[i]; peakIdx = i; }
      const dd = peak > 0 ? closes[i] / peak - 1 : 0;
      if (dd < worst) { worst = dd; worstPeakIdx = peakIdx; worstTroughIdx = i; }
    }
    const dates = window.map((d) => d.date);
    return { maxDrawdown: worst, peakDate: dates[worstPeakIdx], troughDate: dates[worstTroughIdx] };
  }

  const VOL_BANDS = [
    { max: 0.20, label: 'Low', color: 'var(--up)' },
    { max: 0.35, label: 'Moderate', color: 'var(--accent-amber)' },
    { max: 0.55, label: 'High', color: 'var(--down)' },
    { max: Infinity, label: 'Very High', color: 'var(--down)' },
  ];
  function volatilityBand(vol) {
    if (vol === null || vol === undefined || !isFinite(vol)) return null;
    return VOL_BANDS.find((b) => vol <= b.max);
  }

  const DD_BANDS = [
    { max: 0.15, label: 'Shallow', color: 'var(--up)' },
    { max: 0.30, label: 'Moderate', color: 'var(--accent-amber)' },
    { max: 0.50, label: 'Deep', color: 'var(--down)' },
    { max: Infinity, label: 'Severe', color: 'var(--down)' },
  ];
  function drawdownBand(dd) {
    if (dd === null || dd === undefined || !isFinite(dd)) return null;
    const abs = Math.abs(dd);
    return DD_BANDS.find((b) => abs <= b.max);
  }

  const LEV_BANDS = [
    { max: 0.5, label: 'Conservative', color: 'var(--up)' },
    { max: 1.5, label: 'Moderate', color: 'var(--accent-amber)' },
    { max: Infinity, label: 'Elevated', color: 'var(--down)' },
  ];
  function leverageBand(de) {
    if (de === null || de === undefined || !isFinite(de)) return null;
    return LEV_BANDS.find((b) => de <= b.max);
  }

  return { annualizedVolatility, maxDrawdown, volatilityBand, drawdownBand, leverageBand, dailyReturns, LOOKBACK_DAYS };
})();
