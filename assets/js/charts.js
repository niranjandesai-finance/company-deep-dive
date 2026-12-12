/* ---------------------------------------------------------------------
 * charts.js — Chart.js configs for the financial-trend combo chart and
 * the price-history line used in the risk section. Same dark-terminal
 * chart styling (colors, tooltip theme) as the sibling dashboards.
 * ------------------------------------------------------------------- */

const ChartsModule = (() => {
  const charts = {};

  const TOOLTIP_THEME = {
    backgroundColor: '#ffffff', borderColor: '#1f2937', borderWidth: 1,
    titleColor: '#192e30', bodyColor: '#425557',
  };
  const AXIS_TICK = { color: '#556568', font: { size: 12 } };
  const AXIS_GRID = { color: 'rgba(39,64,59,0.06)' };

  function destroy(id) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  }

  /** Revenue bars (left axis) + net margin line (right axis, %) across fiscal years. */
  function renderTrendChart(canvasId, trend, currency) {
    destroy(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return;
    const ctx = el.getContext('2d');
    const labels = trend.map((t) => t.year);

    charts[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Revenue',
            data: trend.map((t) => t.revenue),
            backgroundColor: 'rgba(57, 135, 229, 0.55)',
            borderColor: '#225db4',
            borderWidth: 1,
            borderRadius: 3,
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: 'Net margin',
            data: trend.map((t) => t.netMargin === null ? null : t.netMargin * 100),
            borderColor: '#874900',
            backgroundColor: '#874900',
            borderWidth: 2,
            pointRadius: 3,
            tension: 0.25,
            spanGaps: true,
            yAxisID: 'y1',
            order: 1,
          },
          {
            type: 'line',
            label: 'Net income',
            data: trend.map((t) => t.netIncome),
            borderColor: '#884634',
            backgroundColor: '#884634',
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 3,
            tension: 0.25,
            spanGaps: true,
            yAxisID: 'y',
            order: 1,
          },
        ],
      },
      options: {
        animation: { duration: 400 },
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: '#425557', font: { size: 12 }, usePointStyle: true } },
          tooltip: {
            ...TOOLTIP_THEME,
            callbacks: {
              label: (item) => {
                if (item.dataset.label === 'Net margin') return `Net margin: ${item.raw === null ? 'Data not available' : item.raw.toFixed(1) + '%'}`;
                return `${item.dataset.label}: ${item.raw === null ? 'Data not available' : fmtCompactCurrency(item.raw, currency)}`;
              },
            },
          },
        },
        scales: {
          x: { ticks: AXIS_TICK, grid: { display: false } },
          y: {
            ticks: { ...AXIS_TICK, callback: (v) => fmtCompactCurrency(v, currency) },
            grid: AXIS_GRID,
            title: { display: true, text: `Revenue / net income (${currency})`, color: '#556568', font: { size: 12 } },
          },
          y1: {
            position: 'right',
            ticks: { ...AXIS_TICK, callback: (v) => v + '%' },
            grid: { display: false },
            title: { display: true, text: 'Net margin', color: '#556568', font: { size: 12 } },
          },
        },
      },
    });
  }

  /** Closing-price line over the lookback window used for volatility/drawdown. */
  function renderPriceChart(canvasId, dailySeries, currency, drawdown) {
    destroy(canvasId);
    const el = document.getElementById(canvasId);
    if (!el) return;
    const ctx = el.getContext('2d');
    const window = dailySeries.slice(-RiskModule.LOOKBACK_DAYS);
    const labels = window.map((d) => d.date);
    const closes = window.map((d) => d.close);

    const pointColors = labels.map((d) => {
      if (drawdown && (d === drawdown.peakDate || d === drawdown.troughDate)) return '#884634';
      return 'transparent';
    });
    const pointRadii = labels.map((d) => (drawdown && (d === drawdown.peakDate || d === drawdown.troughDate)) ? 5 : 0);

    charts[canvasId] = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Close',
          data: closes,
          borderColor: '#225db4',
          backgroundColor: 'rgba(34,93,180, 0.08)',
          fill: true,
          borderWidth: 1.5,
          pointRadius: pointRadii,
          pointBackgroundColor: pointColors,
          pointBorderColor: pointColors,
          tension: 0.1,
        }],
      },
      options: {
        animation: { duration: 400 },
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...TOOLTIP_THEME,
            callbacks: { label: (item) => fmtCurrency(item.raw, currency) },
          },
        },
        scales: {
          x: { ticks: { ...AXIS_TICK, maxTicksLimit: 8 }, grid: { display: false } },
          y: { ticks: { ...AXIS_TICK, callback: (v) => fmtCurrency(v, currency, 0) }, grid: AXIS_GRID },
        },
      },
    });
  }

  return { renderTrendChart, renderPriceChart };
})();
