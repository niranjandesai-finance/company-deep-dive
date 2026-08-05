/* ---------------------------------------------------------------------
 * financials.js — turns raw annual income-statement / balance-sheet
 * arrays into the trend series and single-number summaries the
 * "Financial Trends" and "Risk Flags" (leverage) sections render, plus
 * the YoY figures the analyst narrative quotes.
 * ------------------------------------------------------------------- */

const FinancialsModule = (() => {
  const MAX_YEARS = 6;

  /** Last `MAX_YEARS` fiscal years with revenue, margins, and net income, oldest first. */
  function buildTrend(incomeStatement) {
    if (!incomeStatement || !incomeStatement.length) return null;
    const rows = incomeStatement.slice(-MAX_YEARS);
    return rows.map((r) => ({
      year: r.fiscalDateEnding ? r.fiscalDateEnding.slice(0, 4) : '—',
      revenue: r.totalRevenue,
      grossProfit: r.grossProfit,
      operatingIncome: r.operatingIncome,
      netIncome: r.netIncome,
      grossMargin: (r.grossProfit !== null && r.totalRevenue) ? r.grossProfit / r.totalRevenue : null,
      operatingMargin: (r.operatingIncome !== null && r.totalRevenue) ? r.operatingIncome / r.totalRevenue : null,
      netMargin: (r.netIncome !== null && r.totalRevenue) ? r.netIncome / r.totalRevenue : null,
    }));
  }

  /** YoY growth between the two most recent fiscal years in the trend, for the narrative. */
  function latestYoY(trend) {
    if (!trend || trend.length < 2) return { revenueGrowth: null, netIncomeGrowth: null, marginChange: null, latest: trend?.[trend.length - 1] || null, prior: null };
    const latest = trend[trend.length - 1];
    const prior = trend[trend.length - 2];
    const revenueGrowth = (latest.revenue && prior.revenue) ? latest.revenue / prior.revenue - 1 : null;
    const netIncomeGrowth = (latest.netIncome !== null && prior.netIncome) ? latest.netIncome / prior.netIncome - 1 : null;
    const marginChange = (latest.netMargin !== null && prior.netMargin !== null) ? latest.netMargin - prior.netMargin : null;
    return { revenueGrowth, netIncomeGrowth, marginChange, latest, prior };
  }

  /** Debt & leverage ratios from the most recent balance sheet. */
  function leverage(balanceSheet) {
    if (!balanceSheet || !balanceSheet.length) return null;
    const latest = balanceSheet[balanceSheet.length - 1];
    const totalDebt = (latest.shortTermDebt || 0) + (latest.longTermDebt || 0);
    const hasDebtData = latest.shortTermDebt !== null || latest.longTermDebt !== null;
    return {
      fiscalDateEnding: latest.fiscalDateEnding,
      totalDebt: hasDebtData ? totalDebt : null,
      totalEquity: latest.totalShareholderEquity,
      totalAssets: latest.totalAssets,
      cashAndEquivalents: latest.cashAndEquivalents,
      debtToEquity: (hasDebtData && latest.totalShareholderEquity) ? totalDebt / latest.totalShareholderEquity : null,
      netDebt: (hasDebtData && latest.cashAndEquivalents !== null) ? totalDebt - latest.cashAndEquivalents : null,
    };
  }

  return { buildTrend, latestYoY, leverage };
})();
