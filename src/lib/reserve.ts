import type { Asset, Bill, BillPayment } from '../types/models';
import { addMonthsClamped, todayIso } from './dates';
import { computeDepreciation } from './depreciation';
import { isLoan, loanState } from './loans';

export const DEFAULT_INFLATION_PERCENT = 3;
export const TIMELINE_YEARS = 10;

export interface ReserveOptions {
  /** Annual replacement-cost inflation, in percent. */
  inflationPercent?: number;
  /** Household reserve balance, or null when none is recorded. */
  balanceCents?: number | null;
  asOfIso?: string;
  bills?: Bill[];
  billPayments?: BillPayment[];
}

export interface ReserveAssetRow {
  asset: Asset;
  startIso: string;
  ageMonths: number;
  lifeMonths: number;
  /** Share of useful life used, 0 to 1 (can exceed 1 only before capping; capped at 1). */
  lifeUsed: number;
  remainingMonths: number;
  dueNow: boolean;
  originalCostCents: number;
  bookValueCents: number;
  replacementDate: string;
  replacementYear: number;
  /** Years of inflation applied to the original cost. */
  inflationYears: number;
  replacementCostCents: number;
  replacementOverridden: boolean;
  fullyFundedCents: number;
  allocatedCents: number;
  /** Replacement cost still to fund after the allocated reserve. */
  toFundCents: number;
  monthlyContributionCents: number;
  /** Linked loan balances, for reference only. Not used in the reserve math. */
  loanBalanceCents: number | null;
  equityCents: number | null;
}

export interface ReserveTimelineYear {
  year: number;
  rows: ReserveAssetRow[];
  totalCents: number;
}

export interface ReserveStudy {
  asOfIso: string;
  inflationPercent: number;
  rows: ReserveAssetRow[];
  excludedCount: number;
  assetCount: number;
  averageLifeUsed: number;
  totalReplacementCents: number;
  fullyFundedCents: number;
  monthlyContributionCents: number;
  annualContributionCents: number;
  /** One-time replacement cost of due-now assets, less the reserve allocated to them. */
  dueNowCents: number;
  balanceCents: number | null;
  fundedPercent: number | null;
  /** Positive is a shortfall, negative is a surplus. Null when no balance is recorded. */
  gapCents: number | null;
  timeline: ReserveTimelineYear[];
  laterRows: ReserveAssetRow[];
  laterTotalCents: number;
}

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const money = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);

export function inflateCents(costCents: number, annualPercent: number, years: number): number {
  const rate = Number.isFinite(annualPercent) ? annualPercent / 100 : DEFAULT_INFLATION_PERCENT / 100;
  return Math.round(costCents * Math.pow(1 + rate, Math.max(0, years)));
}

export function formatAge(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(years + (years === 1 ? ' yr' : ' yrs'));
  if (rest > 0 || years === 0) parts.push(rest + ' mo');
  return parts.join(' ');
}

// Spread a balance across assets in proportion to each fully funded amount.
// Returns the amount allocated; any excess stays unallocated once every asset is covered.
function allocateReserve(rows: ReserveAssetRow[], balanceCents: number): number {
  if (balanceCents <= 0 || rows.length === 0) return 0;
  const fullyFunded = rows.reduce((sum, r) => sum + r.fullyFundedCents, 0);
  const weights = fullyFunded > 0
    ? rows.map((r) => r.fullyFundedCents)
    : rows.map((r) => r.replacementCostCents);
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  let assigned = 0;
  rows.forEach((r, i) => {
    const share = weightTotal > 0
      ? Math.floor((balanceCents * weights[i]) / weightTotal)
      : Math.floor(balanceCents / rows.length);
    r.allocatedCents = Math.min(r.replacementCostCents, share);
    assigned += r.allocatedCents;
  });
  // Hand out rounding remainders and anything capped, one cent at a time.
  let leftover = balanceCents - assigned;
  for (let pass = 0; pass < 2 && leftover > 0; pass++) {
    for (const r of rows) {
      if (leftover <= 0) break;
      const room = r.replacementCostCents - r.allocatedCents;
      if (room <= 0) continue;
      const add = pass === 0 ? Math.min(room, 1) : Math.min(room, leftover);
      r.allocatedCents += add;
      leftover -= add;
    }
  }
  return rows.reduce((sum, r) => sum + r.allocatedCents, 0);
}

export function computeReserveStudy(assets: Asset[], options: ReserveOptions = {}): ReserveStudy {
  const asOfIso = options.asOfIso ?? todayIso();
  const inflationPercent = options.inflationPercent ?? DEFAULT_INFLATION_PERCENT;
  const asOfMonth = monthIndex(asOfIso);
  const currentYear = Number(asOfIso.slice(0, 4));
  const bills = (options.bills ?? []).filter((b) => !b.deletedAt && isLoan(b));

  let excludedCount = 0;
  const rows: ReserveAssetRow[] = [];
  for (const asset of assets) {
    if (asset.deletedAt) continue;
    const dep = computeDepreciation(asset, asOfIso);
    if (dep.disposed) continue;
    if (asset.excludeFromReserve) {
      excludedCount += 1;
      continue;
    }
    const startIso = asset.placedInServiceDate || asset.purchaseDate;
    const lifeMonths = Math.max(1, Math.round(Math.max(1, asset.usefulLifeYears) * 12));
    const ageMonths = Math.max(0, asOfMonth - monthIndex(startIso) + 1);
    const lifeUsed = Math.min(1, ageMonths / lifeMonths);
    const remainingMonths = Math.max(0, lifeMonths - ageMonths);
    const dueNow = remainingMonths === 0;
    const originalCostCents = dep.basisCents;
    const scheduledDate = addMonthsClamped(startIso, lifeMonths);
    const replacementDate = dueNow && scheduledDate < asOfIso ? asOfIso : scheduledDate;
    const replacementYear = Number(replacementDate.slice(0, 4));
    const inflationYears = Math.max(0, replacementYear - Number(startIso.slice(0, 4)));
    const override = asset.replacementCostCents;
    const replacementOverridden = typeof override === 'number' && Number.isFinite(override) && override >= 0;
    const replacementCostCents = replacementOverridden
      ? Math.round(override as number)
      : inflateCents(originalCostCents, inflationPercent, inflationYears);

    const linked = bills.filter((b) => b.assetId === asset.id);
    const loanBalanceCents = linked.length
      ? linked.reduce((sum, b) => sum + (isLoan(b) ? loanState(b, options.billPayments ?? []).balanceCents : 0), 0)
      : null;

    rows.push({
      asset,
      startIso,
      ageMonths,
      lifeMonths,
      lifeUsed,
      remainingMonths,
      dueNow,
      originalCostCents,
      bookValueCents: dep.currentBookValueCents,
      replacementDate,
      replacementYear,
      inflationYears,
      replacementCostCents,
      replacementOverridden,
      fullyFundedCents: Math.round(replacementCostCents * lifeUsed),
      allocatedCents: 0,
      toFundCents: replacementCostCents,
      monthlyContributionCents: 0,
      loanBalanceCents,
      equityCents: loanBalanceCents === null ? null : dep.currentBookValueCents - loanBalanceCents,
    });
  }

  const fullyFundedCents = rows.reduce((sum, r) => sum + r.fullyFundedCents, 0);
  const balanceCents = options.balanceCents === null || options.balanceCents === undefined
    ? null
    : money(options.balanceCents);

  // Fund due-now assets first, then share the remaining balance across future replacements.
  if (balanceCents !== null && balanceCents > 0) {
    const dueAllocated = allocateReserve(rows.filter((r) => r.dueNow), balanceCents);
    allocateReserve(rows.filter((r) => !r.dueNow), balanceCents - dueAllocated);
  }

  for (const r of rows) {
    r.toFundCents = Math.max(0, r.replacementCostCents - r.allocatedCents);
    r.monthlyContributionCents = r.dueNow ? 0 : Math.round(r.toFundCents / r.remainingMonths);
  }

  rows.sort((a, b) =>
    Number(b.dueNow) - Number(a.dueNow) ||
    a.replacementDate.localeCompare(b.replacementDate) ||
    a.asset.name.localeCompare(b.asset.name)
  );

  const monthlyContributionCents = rows.reduce((sum, r) => sum + r.monthlyContributionCents, 0);
  const timeline: ReserveTimelineYear[] = [];
  for (let year = currentYear; year < currentYear + TIMELINE_YEARS; year++) {
    const yearRows = rows.filter((r) => (r.dueNow ? currentYear : r.replacementYear) === year);
    if (yearRows.length === 0) continue;
    timeline.push({ year, rows: yearRows, totalCents: yearRows.reduce((s, r) => s + r.replacementCostCents, 0) });
  }
  const laterRows = rows.filter((r) => !r.dueNow && r.replacementYear >= currentYear + TIMELINE_YEARS);

  return {
    asOfIso,
    inflationPercent,
    rows,
    excludedCount,
    assetCount: rows.length,
    averageLifeUsed: rows.length ? rows.reduce((s, r) => s + r.lifeUsed, 0) / rows.length : 0,
    totalReplacementCents: rows.reduce((s, r) => s + r.replacementCostCents, 0),
    fullyFundedCents,
    monthlyContributionCents,
    annualContributionCents: monthlyContributionCents * 12,
    dueNowCents: rows.filter((r) => r.dueNow).reduce((s, r) => s + r.toFundCents, 0),
    balanceCents,
    fundedPercent: balanceCents === null || fullyFundedCents === 0 ? null : (balanceCents / fullyFundedCents) * 100,
    gapCents: balanceCents === null ? null : fullyFundedCents - balanceCents,
    timeline,
    laterRows,
    laterTotalCents: laterRows.reduce((s, r) => s + r.replacementCostCents, 0),
  };
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
};

export function reserveCsv(study: ReserveStudy): string {
  const dollars = (cents: number) => (cents / 100).toFixed(2);
  const header = [
    'Asset', 'In service', 'Age (months)', 'Useful life (years)', 'Life used (%)', 'Remaining months',
    'Original cost (USD)', 'Book value (USD)', 'Replacement year', 'Replacement cost (USD)', 'Replacement cost source',
    'Fully funded amount (USD)', 'Allocated reserve (USD)', 'Monthly contribution (USD)', 'Due now (USD)', 'Status',
    'Linked loan balance (USD)', 'Equity (USD)',
  ];
  const lines = study.rows.map((r) => [
    r.asset.name,
    r.startIso,
    r.ageMonths,
    r.asset.usefulLifeYears,
    (r.lifeUsed * 100).toFixed(1),
    r.remainingMonths,
    dollars(r.originalCostCents),
    dollars(r.bookValueCents),
    r.replacementYear,
    dollars(r.replacementCostCents),
    r.replacementOverridden ? 'Entered' : 'Inflated estimate',
    dollars(r.fullyFundedCents),
    dollars(r.allocatedCents),
    dollars(r.monthlyContributionCents),
    dollars(r.dueNow ? r.toFundCents : 0),
    r.dueNow ? 'Due now' : 'Scheduled',
    r.loanBalanceCents === null ? '' : dollars(r.loanBalanceCents),
    r.equityCents === null ? '' : dollars(r.equityCents),
  ].map(csvCell).join(','));
  return [header.join(','), ...lines].join('\r\n') + '\r\n';
}
