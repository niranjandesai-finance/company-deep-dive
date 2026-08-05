/* ---------------------------------------------------------------------
 * main.js — orchestrates the whole report: ticker input, API-key setup,
 * fetching all data up front (Alpha Vantage's rate limit doesn't allow
 * per-section calls), then revealing the six report sections in a
 * staged, animated sequence so it reads as an analyst building the note
 * live, even though the underlying data is already in hand.
 * ------------------------------------------------------------------- */

(() => {
  let currentCurrency = 'USD';
  let dcfBaseInputs = null; // set once data loads; sliders mutate a working copy
  let lastQuotePrice = null;

  const $ = (id) => document.getElementById(id);

  function setKeyStatus() {
    const key = MarketDataModule.getApiKey();
    const el = $('key-status');
    const text = $('key-status-text');
    if (key) {
      el.classList.add('saved');
      text.textContent = `Key saved (ends …${key.slice(-4)}). You're set — just enter a ticker above.`;
      $('setup-card').style.opacity = '0.7';
    } else {
      el.classList.remove('saved');
      text.textContent = 'No key saved yet — paste one above to generate live reports.';
      $('setup-card').style.opacity = '1';
    }
  }

  function showStatus(text, kind) {
    const banner = $('status-banner');
    banner.style.display = 'block';
    banner.className = 'status-banner' + (kind === 'error' ? ' error' : '');
    $('status-dot').className = 'live-dot' + (kind ? ' ' + kind : '');
    $('status-text').textContent = text;
  }
  function hideStatus() { $('status-banner').style.display = 'none'; }

  async function revealSection(id, renderFn) {
    const tag = document.querySelector(`#${id} .building-tag`);
    if (tag) tag.style.display = 'inline-block';
    await new Promise((r) => setTimeout(r, 420));
    renderFn();
    if (tag) tag.style.display = 'none';
    const section = $(id);
    section.classList.add('revealed');
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await new Promise((r) => setTimeout(r, 380));
  }

  // ---------- Section renderers ----------

  function renderHeader(data) {
    const { overview, quote, tickerRequested } = data;
    const currency = overview?.currency || guessTickerInfo(tickerRequested).currency;
    currentCurrency = currency;

    $('co-name').textContent = overview?.name || tickerBaseSymbol(tickerRequested);
    $('co-ticker').textContent = tickerRequested;
    const info = guessTickerInfo(tickerRequested);
    $('co-exchange').textContent = overview?.exchange || info.exchange || '';

    if (quote?.price !== null && quote?.price !== undefined) {
      $('co-price').textContent = fmtCurrency(quote.price, currency);
      lastQuotePrice = quote.price;
      const chg = quote.changePercent;
      const el = $('co-change');
      if (chg !== null && chg !== undefined && isFinite(chg)) {
        el.textContent = `${chg >= 0 ? '▲' : '▼'} ${fmtCurrency(quote.change, currency)} (${chg.toFixed(2)}%)`;
        el.className = 'change ' + (chg > 0 ? 'up' : chg < 0 ? 'down' : 'flat');
      } else {
        el.textContent = 'Day change: data not available';
        el.className = 'change flat';
      }
    } else {
      $('co-price').textContent = 'Data not available';
      $('co-change').textContent = '';
    }

    $('kpi-sector').textContent = overview?.sector || 'Data not available';
    $('kpi-industry').textContent = overview?.industry || 'Data not available';
    $('kpi-mcap').textContent = overview?.marketCap ? fmtCompactCurrency(overview.marketCap, currency) : 'Data not available';
    if (overview?.week52Low && overview?.week52High) {
      $('kpi-52wk').textContent = `${fmtCurrency(overview.week52Low, currency, 0)} – ${fmtCurrency(overview.week52High, currency, 0)}`;
    } else {
      $('kpi-52wk').textContent = 'Data not available';
    }
  }

  function renderOverview(data) {
    const { overview } = data;
    $('overview-text').textContent = overview?.description || 'A business description was not available from the free data tier for this ticker.';
    $('meta-exchange').textContent = overview?.exchange || 'Data not available';
    $('meta-currency').textContent = overview?.currency || 'Data not available';
    $('meta-shares').textContent = overview?.sharesOutstanding ? Math.round(overview.sharesOutstanding).toLocaleString('en-US') : 'Data not available';
  }

  function renderFinancials(data) {
    const trend = FinancialsModule.buildTrend(data.incomeStatement);
    const wrap = $('trend-table-wrap');
    if (!trend) {
      $('trend-chart').style.display = 'none';
      wrap.innerHTML = '<p class="na-inline">Income statement data was not available from the free tier for this ticker.</p>';
      $('trend-note').textContent = '';
      return;
    }
    $('trend-chart').style.display = 'block';
    ChartsModule.renderTrendChart('trend-chart', trend, currentCurrency);

    let html = '<table class="data-table"><thead><tr><th>Fiscal Year</th><th>Revenue</th><th>Gross Margin</th><th>Operating Margin</th><th>Net Margin</th><th>Net Income</th></tr></thead><tbody>';
    trend.forEach((t) => {
      html += `<tr><td>${t.year}</td><td>${fmtCompactCurrency(t.revenue, currentCurrency)}</td><td>${fmtPct(t.grossMargin)}</td><td>${fmtPct(t.operatingMargin)}</td><td>${fmtPct(t.netMargin)}</td><td>${fmtCompactCurrency(t.netIncome, currentCurrency)}</td></tr>`;
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;
    $('trend-note').textContent = `Showing up to the last ${trend.length} fiscal years reported.`;
  }

  function renderValuationMultiples(data) {
    const { overview } = data;
    // Match against sector and industry together — AV's "Sector" bucket
    // (e.g. "TECHNOLOGY") is often the cleaner classifier, but "Industry"
    // sometimes carries the matchable keyword when Sector doesn't.
    const sectorText = [overview?.sector, overview?.industry].filter(Boolean).join(' / ');
    const bench = ValuationModule.sectorBenchmark(sectorText);

    const setMultiple = (id, subId, value, range) => {
      $(id).textContent = fmtMultiple(value);
      if (value !== null && value !== undefined && isFinite(value) && range) {
        const read = ValuationModule.multipleRead(value, range);
        const readLabel = { above: 'above', below: 'below', 'in-line': 'in line with' }[read];
        $(subId).textContent = `${readLabel} illustrative ${bench.label} range ${fmtMultiple(range[0])}–${fmtMultiple(range[1])}`;
      } else {
        $(subId).textContent = '';
      }
    };
    setMultiple('val-pe', 'val-pe-sub', overview?.peRatio, bench.pe);
    setMultiple('val-pb', 'val-pb-sub', overview?.pbRatio, bench.pb);
    setMultiple('val-evebitda', 'val-evebitda-sub', overview?.evToEbitda, bench.evEbitda);
    $('val-divyield').textContent = (overview?.dividendYield !== null && overview?.dividendYield !== undefined) ? fmtPct(overview.dividendYield) : 'Data not available';

    const reportedText = overview?.sector || overview?.industry || 'unknown';
    $('sector-bench-note').textContent = bench.matched
      ? `Sector reference: "${bench.label}" — an illustrative long-run typical range, not a live computed sector average (no free API provides one). Classified from the company's reported sector/industry: "${reportedText}".`
      : `Sector reference: broad-market illustrative range (reported sector/industry "${reportedText}" didn't match a specific sector bucket) — not a live computed average.`;

    return bench;
  }

  function computeDcfInputsFromSliders(data, sectorBench) {
    const overview = data.overview;
    const trend = FinancialsModule.buildTrend(data.incomeStatement);
    const latestRevenue = trend && trend.length ? trend[trend.length - 1].revenue : overview?.revenueTTM;
    const leverage = FinancialsModule.leverage(data.balanceSheet);
    return {
      revenue: latestRevenue,
      operatingMargin: parseFloat($('dcf-margin').value) / 100,
      taxRate: parseFloat($('dcf-tax').value) / 100,
      fcfConversion: parseFloat($('dcf-fcfconv').value) / 100,
      growthRateY1: parseFloat($('dcf-growth').value) / 100,
      terminalGrowth: parseFloat($('dcf-terminal').value) / 100,
      wacc: parseFloat($('dcf-wacc').value) / 100,
      sharesOutstanding: overview?.sharesOutstanding,
      netDebt: leverage?.netDebt ?? 0,
    };
  }

  function updateSliderLabels() {
    $('dcf-growth-val').textContent = parseFloat($('dcf-growth').value).toFixed(1) + '%';
    $('dcf-terminal-val').textContent = parseFloat($('dcf-terminal').value).toFixed(1) + '%';
    $('dcf-margin-val').textContent = parseFloat($('dcf-margin').value).toFixed(1) + '%';
    $('dcf-wacc-val').textContent = parseFloat($('dcf-wacc').value).toFixed(1) + '%';
    $('dcf-tax-val').textContent = parseFloat($('dcf-tax').value).toFixed(1) + '%';
    $('dcf-fcfconv-val').textContent = parseFloat($('dcf-fcfconv').value).toFixed(1) + '%';
  }

  let lastDcfResult = null, lastDcfInputs = null;

  function recomputeDcf() {
    updateSliderLabels();
    if (!dcfBaseInputs) return;
    const inputs = computeDcfInputsFromSliders(dcfBaseInputs.data, dcfBaseInputs.sectorBench);
    const result = DcfModule.compute(inputs);
    lastDcfResult = result;
    lastDcfInputs = inputs;

    if (!result) {
      $('dcf-intrinsic').textContent = 'Not computable';
      $('dcf-delta').textContent = '';
      $('dcf-note').textContent = !inputs.revenue || !inputs.sharesOutstanding
        ? 'Revenue and/or shares outstanding weren\'t available from the free tier, so a DCF can\'t be computed for this ticker.'
        : 'WACC must exceed terminal growth for the model to converge — adjust the sliders.';
      return;
    }
    $('dcf-intrinsic').textContent = fmtCurrency(result.intrinsicValuePerShare, currentCurrency);
    if (lastQuotePrice) {
      const delta = result.intrinsicValuePerShare / lastQuotePrice - 1;
      const el = $('dcf-delta');
      el.textContent = `${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}% ${delta >= 0 ? 'upside' : 'downside'} vs. ${fmtCurrency(lastQuotePrice, currentCurrency)}`;
      el.style.color = delta >= 0 ? 'var(--up)' : 'var(--down)';
    } else {
      $('dcf-delta').textContent = 'Current price not available for comparison';
    }
    $('dcf-note').textContent = 'A simplified two-stage DCF: 5-year explicit forecast with growth fading to terminal growth, constant operating margin, Gordon-growth terminal value. Adjust any assumption above to see the intrinsic value update.';
  }

  function renderValuationSection(data) {
    const sectorBench = renderValuationMultiples(data);
    dcfBaseInputs = { data, sectorBench };

    // Seed sliders with sensible starting values from live data where available.
    const overview = data.overview;
    if (overview?.revenueGrowthYoY !== null && overview?.revenueGrowthYoY !== undefined) {
      $('dcf-growth').value = clamp(overview.revenueGrowthYoY * 100, -20, 60).toFixed(1);
    }
    if (overview?.operatingMargin !== null && overview?.operatingMargin !== undefined) {
      $('dcf-margin').value = clamp(overview.operatingMargin * 100, 0, 60).toFixed(1);
    }
    const suggestedWacc = DcfModule.suggestWacc(overview?.beta);
    $('dcf-wacc').value = (suggestedWacc * 100).toFixed(1);

    recomputeDcf();
  }

  function renderRisk(data) {
    const vol = RiskModule.annualizedVolatility(data.dailySeries);
    const dd = RiskModule.maxDrawdown(data.dailySeries);
    const leverage = FinancialsModule.leverage(data.balanceSheet);

    const volBand = RiskModule.volatilityBand(vol);
    $('risk-vol').textContent = vol !== null ? fmtPct(vol) : 'Data not available';
    if (volBand) {
      $('risk-vol').style.color = volBand.color;
      $('risk-vol-sub').innerHTML = `<span class="badge" style="color:${volBand.color}">${volBand.label}</span>`;
    }

    $('risk-beta').textContent = (data.overview?.beta !== null && data.overview?.beta !== undefined) ? fmtNum(data.overview.beta, 2) : 'Data not available';

    const ddBand = dd ? RiskModule.drawdownBand(dd.maxDrawdown) : null;
    $('risk-dd').textContent = dd ? fmtPct(Math.abs(dd.maxDrawdown)) : 'Data not available';
    if (dd && ddBand) {
      $('risk-dd').style.color = ddBand.color;
      $('risk-dd-sub').innerHTML = `<span class="badge" style="color:${ddBand.color}">${ddBand.label}</span> ${dd.peakDate} → ${dd.troughDate}`;
    }

    const levBand = leverage ? RiskModule.leverageBand(leverage.debtToEquity) : null;
    $('risk-de').textContent = (leverage && leverage.debtToEquity !== null) ? fmtMultiple(leverage.debtToEquity) : 'Data not available';
    if (levBand) {
      $('risk-de').style.color = levBand.color;
      $('risk-de-sub').innerHTML = `<span class="badge" style="color:${levBand.color}">${levBand.label}</span>`;
    }

    if (data.dailySeries && data.dailySeries.length) {
      $('price-chart').style.display = 'block';
      ChartsModule.renderPriceChart('price-chart', data.dailySeries, currentCurrency, dd);
    } else {
      document.querySelector('#section-risk .chart-wrap').innerHTML = '<p class="na-inline">Price history was not available from the free tier for this ticker.</p>';
    }

    return { vol, volBand, dd, ddBand, leverage, levBand };
  }

  function renderNarrative(data, riskCtx, sectorBench) {
    const overview = data.overview;
    const trend = FinancialsModule.buildTrend(data.incomeStatement);
    const yoy = FinancialsModule.latestYoY(trend);
    const peRead = (overview?.peRatio !== null && overview?.peRatio !== undefined && sectorBench)
      ? ValuationModule.multipleRead(overview.peRatio, sectorBench.pe) : null;

    const ctx = {
      name: overview?.name,
      ticker: data.tickerRequested,
      currency: currentCurrency,
      quote: data.quote,
      overview,
      yoy,
      sectorBench,
      peRead,
      volatility: riskCtx.vol,
      volBand: riskCtx.volBand,
      drawdown: riskCtx.dd,
      ddBand: riskCtx.ddBand,
      leverage: riskCtx.leverage,
      levBand: riskCtx.levBand,
      dcf: lastDcfResult,
      dcfInputs: lastDcfInputs,
    };

    const { sentences, hasAnyData } = NarrativeModule.generate(ctx);
    $('narrative-text').innerHTML = hasAnyData
      ? sentences.map((s) => `<p>${s}</p>`).join('')
      : '<p class="na-inline">Not enough data was available from the free tier to generate a narrative summary for this ticker.</p>';
  }

  // ---------- Orchestration ----------

  async function generateReport(rawTicker) {
    const ticker = (rawTicker || '').trim().toUpperCase();
    if (!ticker) { showStatus('Enter a ticker to begin.', 'error'); return; }
    if (!MarketDataModule.getApiKey()) { showStatus('Add a free Alpha Vantage API key above first — see the setup card.', 'error'); return; }

    $('report').style.display = 'none';
    document.querySelectorAll('.report-section').forEach((s) => s.classList.remove('revealed'));
    showStatus(`Fetching data for ${ticker}…`, 'loading');
    $('generate-btn').disabled = true;

    const FIELD_LABEL = {
      quote: 'price quote', overview: 'company overview', dailySeries: 'price history',
      incomeStatement: 'income statement', balanceSheet: 'balance sheet',
    };
    let data;
    try {
      data = await MarketDataModule.load(ticker, {
        onProgress: (field) => showStatus(`Fetching ${FIELD_LABEL[field] || field} for ${ticker}…`, 'loading'),
      });
    } catch (err) {
      showStatus(`Something went wrong fetching data: ${err.message}`, 'error');
      $('generate-btn').disabled = false;
      return;
    }

    if (data.state === 'not-found') {
      showStatus(`"${ticker}" wasn't found, or isn't covered by the free data tier. Check the symbol (Indian tickers use ".NS", e.g. INFY.NS) and try again.`, 'error');
      $('generate-btn').disabled = false;
      return;
    }
    if (data.state === 'rate-limited') {
      showStatus('Alpha Vantage free-tier rate limit reached (~25 requests/day, 5/minute) for this key. Wait a bit, or get a second free key.', 'error');
      $('generate-btn').disabled = false;
      return;
    }

    showStatus(data.fromCache ? `Loaded ${ticker} from cache (refreshes every 24h).` : `Building report for ${ticker}…`, 'loading');
    $('report').style.display = 'block';

    await revealSection('section-header', () => renderHeader(data));
    await revealSection('section-overview', () => renderOverview(data));
    await revealSection('section-financials', () => renderFinancials(data));
    let sectorBench;
    await revealSection('section-valuation', () => { renderValuationSection(data); sectorBench = dcfBaseInputs.sectorBench; });
    let riskCtx;
    await revealSection('section-risk', () => { riskCtx = renderRisk(data); });
    await revealSection('section-narrative', () => renderNarrative(data, riskCtx, sectorBench));

    const missing = Object.keys(data.errors || {});
    if (missing.length) {
      showStatus(`Report complete for ${ticker}. Some fields weren't available from the free tier: ${missing.join(', ')} — shown as "Data not available" above.`, null);
    } else {
      showStatus(`Report complete for ${ticker}.`, null);
    }
    $('generate-btn').disabled = false;
  }

  // ---------- Wiring ----------

  document.addEventListener('DOMContentLoaded', () => {
    setKeyStatus();

    $('save-key-btn').addEventListener('click', () => {
      MarketDataModule.setApiKey($('api-key-input').value);
      $('api-key-input').value = '';
      setKeyStatus();
    });

    $('generate-btn').addEventListener('click', () => generateReport($('ticker-input').value));
    $('ticker-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') generateReport($('ticker-input').value); });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('ticker-input').value = btn.dataset.ticker;
        generateReport(btn.dataset.ticker);
      });
    });

    ['dcf-growth', 'dcf-terminal', 'dcf-margin', 'dcf-wacc', 'dcf-tax', 'dcf-fcfconv'].forEach((id) => {
      $(id).addEventListener('input', recomputeDcf);
    });
    $('dcf-suggest-wacc').addEventListener('click', () => {
      if (!dcfBaseInputs) return;
      const beta = dcfBaseInputs.data.overview?.beta;
      $('dcf-wacc').value = (DcfModule.suggestWacc(beta) * 100).toFixed(1);
      recomputeDcf();
    });
  });
})();
