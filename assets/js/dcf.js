/* ---------------------------------------------------------------------
 * dcf.js — two-stage DCF, same core model used in the companion
 * valuation-command-center project: an explicit 5-year forecast with
 * revenue growth fading linearly from the user's growth rate down to
 * terminal growth, constant operating margin, a simplified NOPAT->FCF
 * conversion (the free data tier doesn't reliably provide a full
 * capex/D&A/working-capital build), a Gordon-growth terminal value, and
 * user-adjustable growth/WACC assumptions.
 * ------------------------------------------------------------------- */

const DcfModule = (() => {
  const HORIZON_YEARS = 5;
  const DEFAULT_TAX_RATE = 0.25;
  const DEFAULT_FCF_CONVERSION = 0.80;

  /**
   * `inputs`: revenue, operatingMargin, taxRate, fcfConversion,
   * growthRateY1, terminalGrowth, wacc, sharesOutstanding, netDebt.
   * Returns null if the WACC/terminal-growth combo can't converge, or
   * required base data is missing.
   */
  function compute(inputs) {
    const { revenue, operatingMargin, taxRate, fcfConversion, growthRateY1, terminalGrowth, wacc, sharesOutstanding, netDebt } = inputs;
    if (wacc <= terminalGrowth + 0.0001) return null;
    if (!revenue || !operatingMargin || !sharesOutstanding) return null;

    const years = [];
    let rev = revenue;
    let pvFcfSum = 0;
    let lastFcf = 0;
    for (let t = 1; t <= HORIZON_YEARS; t++) {
      const growth = growthRateY1 + (terminalGrowth - growthRateY1) * (t - 1) / (HORIZON_YEARS - 1);
      rev = rev * (1 + growth);
      const nopat = rev * operatingMargin * (1 - taxRate);
      const fcf = nopat * fcfConversion;
      const pv = fcf / Math.pow(1 + wacc, t);
      pvFcfSum += pv;
      lastFcf = fcf;
      years.push({ year: t, growth, revenue: rev, nopat, fcf, pv });
    }

    const terminalValue = (lastFcf * (1 + terminalGrowth)) / (wacc - terminalGrowth);
    const pvTerminalValue = terminalValue / Math.pow(1 + wacc, HORIZON_YEARS);
    const enterpriseValue = pvFcfSum + pvTerminalValue;
    const equityValue = enterpriseValue - (netDebt || 0);
    const intrinsicValuePerShare = equityValue / sharesOutstanding;

    return {
      years, terminalValue, pvTerminalValue, enterpriseValue, equityValue,
      intrinsicValuePerShare, pvFcfSum,
      terminalValuePctOfEV: pvTerminalValue / enterpriseValue,
    };
  }

  /** Simplified cost-of-equity (CAPM) as a WACC starting suggestion. */
  function suggestWacc(beta, riskFreeRate = 0.045, equityRiskPremium = 0.05) {
    const b = beta === null || beta === undefined || !isFinite(beta) ? 1.0 : beta;
    return clamp(riskFreeRate + b * equityRiskPremium, 0.05, 0.25);
  }

  return { compute, suggestWacc, HORIZON_YEARS, DEFAULT_TAX_RATE, DEFAULT_FCF_CONVERSION };
})();
