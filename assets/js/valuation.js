/* ---------------------------------------------------------------------
 * valuation.js — multiples snapshot + an illustrative sector benchmark.
 *
 * Free data sources don't expose a live "sector average P/E" endpoint,
 * so the benchmark here is a static reference table of typical
 * long-run multiple ranges by broad sector (a common equity-research
 * rule-of-thumb, not a computed market statistic). It is always
 * rendered with an explicit "illustrative reference, not live data"
 * label — never presented as if it were a real-time sector average —
 * and the narrative module only ever compares against it with that
 * same caveat attached.
 * ------------------------------------------------------------------- */

const ValuationModule = (() => {
  const SECTOR_BENCHMARKS = [
    { match: /tech|software|internet|semiconductor|information/i, label: 'Technology', pe: [25, 35], pb: [6, 10], evEbitda: [15, 22] },
    { match: /financ|bank|insurance/i, label: 'Financials', pe: [10, 15], pb: [1, 2], evEbitda: [8, 12] },
    { match: /health|pharma|life sciences|biotech|medical/i, label: 'Healthcare', pe: [20, 28], pb: [4, 7], evEbitda: [13, 18] },
    { match: /energy|oil|gas/i, label: 'Energy', pe: [8, 14], pb: [1.2, 2.5], evEbitda: [5, 8] },
    { match: /transportation/i, label: 'Transportation', pe: [12, 18], pb: [1.5, 3], evEbitda: [7, 10] },
    { match: /consumer|retail|trade/i, label: 'Consumer / Trade & Services', pe: [18, 25], pb: [3, 6], evEbitda: [10, 14] },
    { match: /industrial|manufactur/i, label: 'Industrials', pe: [16, 22], pb: [2.5, 4.5], evEbitda: [9, 13] },
    { match: /real estate|construction|reit/i, label: 'Real Estate', pe: [15, 22], pb: [1.5, 3], evEbitda: [12, 18] },
    { match: /utilit/i, label: 'Utilities', pe: [15, 19], pb: [1.5, 2.2], evEbitda: [9, 11] },
    { match: /material|chemical|mining/i, label: 'Materials', pe: [12, 18], pb: [1.5, 3], evEbitda: [7, 10] },
  ];
  const BROAD_MARKET = { label: 'Broad Market', pe: [16, 22], pb: [2.5, 4], evEbitda: [10, 14] };

  function sectorBenchmark(sectorOrIndustryText) {
    if (!sectorOrIndustryText) return { ...BROAD_MARKET, matched: false };
    const hit = SECTOR_BENCHMARKS.find((b) => b.match.test(sectorOrIndustryText));
    return hit ? { ...hit, matched: true } : { ...BROAD_MARKET, matched: false };
  }

  const midpoint = (range) => (range[0] + range[1]) / 2;

  /** Where the company's multiple sits vs the illustrative sector range, for badges + narrative. */
  function multipleRead(companyValue, range) {
    if (companyValue === null || companyValue === undefined || !isFinite(companyValue) || !range) return null;
    const [lo, hi] = range;
    if (companyValue < lo) return 'below';
    if (companyValue > hi) return 'above';
    return 'in-line';
  }

  return { sectorBenchmark, midpoint, multipleRead };
})();
