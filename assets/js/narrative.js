/* ---------------------------------------------------------------------
 * narrative.js — rule-based (not AI-generated) analyst summary. Every
 * sentence is an independent, template-filled clause gated on a real
 * computed number from marketdata/financials/risk/valuation; a clause
 * is simply omitted (never guessed or left half-written) if its
 * underlying figure is unavailable. Nothing here is free text — it is
 * string interpolation over numbers computed elsewhere on the page.
 * ------------------------------------------------------------------- */

const NarrativeModule = (() => {
  const has = (v) => v !== null && v !== undefined && isFinite(v);

  /**
   * `ctx`: { name, ticker, currency, quote, overview, yoy, sectorBench,
   *   peRead, volatility, volBand, drawdown, ddBand, leverage, levBand,
   *   dcf, dcfInputs }
   * Returns { sentences: string[], hasAnyData: boolean }.
   */
  function generate(ctx) {
    const { name, ticker, currency, quote, overview, yoy, sectorBench, peRead, volatility, volBand, drawdown, ddBand, leverage, levBand, dcf, dcfInputs } = ctx;
    const sentences = [];
    const displayName = name || tickerBaseSymbol(ticker);

    // Price + market cap
    if (quote && has(quote.price)) {
      const dir = has(quote.changePercent) ? (quote.changePercent >= 0 ? 'up' : 'down') : null;
      let s = `${displayName} (${ticker}) is trading at ${fmtCurrency(quote.price, currency)} per share`;
      if (dir) s += `, ${dir} ${fmtPct(Math.abs(quote.changePercent) / 100, 2)} on the day`;
      if (overview && has(overview.marketCap)) s += `, with a market capitalization of ${fmtCompactCurrency(overview.marketCap, currency)}`;
      sentences.push(s + '.');
    }

    // Revenue growth
    if (yoy && has(yoy.revenueGrowth) && yoy.latest) {
      const verb = yoy.revenueGrowth >= 0 ? 'grew' : 'declined';
      sentences.push(`Revenue ${verb} ${fmtPct(Math.abs(yoy.revenueGrowth))} year-over-year to ${fmtCompactCurrency(yoy.latest.revenue, currency)} in FY${yoy.latest.year}.`);
    }

    // Margin trend
    if (yoy && has(yoy.marginChange) && yoy.latest && has(yoy.latest.netMargin)) {
      const verb = yoy.marginChange >= 0 ? 'expanded' : 'contracted';
      sentences.push(`Net margin ${verb} by ${Math.abs(yoy.marginChange * 100).toFixed(1)} points to ${fmtPct(yoy.latest.netMargin)} over the same period.`);
    }

    // P/E vs sector
    if (overview && has(overview.peRatio) && sectorBench && peRead) {
      const readText = { above: 'above', below: 'below', 'in-line': 'in line with' }[peRead];
      sentences.push(`The stock trades at ${fmtMultiple(overview.peRatio)} trailing earnings, ${readText} the illustrative ${sectorBench.label} sector reference range of ${fmtMultiple(sectorBench.pe[0])}–${fmtMultiple(sectorBench.pe[1])} (a long-run approximation, not a live figure).`);
    }

    // P/B and EV/EBITDA
    if (overview && (has(overview.pbRatio) || has(overview.evToEbitda))) {
      const parts = [];
      if (has(overview.pbRatio)) parts.push(`${fmtMultiple(overview.pbRatio)} price-to-book`);
      if (has(overview.evToEbitda)) parts.push(`${fmtMultiple(overview.evToEbitda)} EV/EBITDA`);
      if (parts.length) sentences.push(`It also trades at ${parts.join(' and ')}.`);
    }

    // DCF intrinsic value vs current price
    if (dcf && has(dcf.intrinsicValuePerShare) && quote && has(quote.price) && dcfInputs) {
      const upside = dcf.intrinsicValuePerShare / quote.price - 1;
      const dir = upside >= 0 ? 'upside' : 'downside';
      sentences.push(`Under the current DCF assumptions (${fmtPct(dcfInputs.growthRateY1)} near-term growth fading to ${fmtPct(dcfInputs.terminalGrowth)}, ${fmtPct(dcfInputs.wacc)} WACC), the model implies an intrinsic value of ${fmtCurrency(dcf.intrinsicValuePerShare, currency)} per share — ${fmtPct(Math.abs(upside))} ${dir} versus the current price.`);
    }

    // Volatility
    if (has(volatility) && volBand) {
      sentences.push(`Annualized price volatility over the available trading history has run at ${fmtPct(volatility)}, a "${volBand.label}" level for a single stock.`);
    }

    // Max drawdown
    if (drawdown && has(drawdown.maxDrawdown) && ddBand) {
      sentences.push(`The stock's maximum drawdown over that window was ${fmtPct(Math.abs(drawdown.maxDrawdown))} (${drawdown.peakDate} to ${drawdown.troughDate}), a "${ddBand.label}" decline.`);
    }

    // Leverage
    if (leverage && has(leverage.debtToEquity) && levBand) {
      sentences.push(`Leverage is "${levBand.label}," with a debt-to-equity ratio of ${fmtMultiple(leverage.debtToEquity)}.`);
    } else if (leverage && leverage.totalDebt === 0) {
      sentences.push(`The company reports no meaningful debt on its latest balance sheet.`);
    }

    return { sentences, hasAnyData: sentences.length > 0 };
  }

  return { generate };
})();
