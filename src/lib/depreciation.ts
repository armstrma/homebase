import type { Asset } from '../types/models';
import { todayIso } from './dates';

export interface DepreciationYearRow {
  yearNumber: number;
  calendarYear: number;
  months: number;
  annualExpenseCents: number;
  accumulatedCents: number;
  endingBookValueCents: number;
}

export interface DepreciationSummary {
  basisCents: number;
  depreciableBaseCents: number;
  annualDepreciationCents: number;
  monthlyDepreciationCents: number;
  elapsedMonths: number;
  disposed: boolean;
  accumulatedDepreciationCents: number;
  currentBookValueCents: number;
  percentDepreciated: number;
  fullyDepreciated: boolean;
  schedule: DepreciationYearRow[];
}

const money = (n: number) => Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

/** The placed-in-service month and the disposal month each count as full months. */
export function computeDepreciation(asset: Asset, asOfIso = todayIso()): DepreciationSummary {
  const cost = money(asset.costCents) + money(asset.additionalCostCents ?? 0);
  const salvage = Math.min(cost, money(asset.salvageValueCents));
  const life = Math.max(1, asset.usefulLifeYears);
  const totalMonths = Math.max(1, Math.round(life * 12));
  const depreciableBaseCents = Math.max(0, cost - salvage);
  const annualDepreciationCents = Math.round(depreciableBaseCents / life);
  const monthlyDepreciationCents = Math.round(depreciableBaseCents / totalMonths);

  const start = monthIndex(asset.placedInServiceDate || asset.purchaseDate);
  const disposalMonths = asset.disposedDate
    ? Math.max(0, monthIndex(asset.disposedDate) - start + 1)
    : totalMonths;
  const scheduledMonths = Math.min(totalMonths, disposalMonths);
  const disposed = Boolean(asset.disposedDate && asset.disposedDate <= asOfIso);
  const elapsedMonths = Math.max(0, Math.min(scheduledMonths, monthIndex(asOfIso) - start + 1));
  const accumulatedAt = (months: number) =>
    months >= totalMonths
      ? depreciableBaseCents
      : Math.round((depreciableBaseCents * months) / totalMonths);

  const schedule: DepreciationYearRow[] = [];
  let previous = 0;
  for (let offset = 0; offset < scheduledMonths;) {
    const current = start + offset;
    const year = Math.floor(current / 12);
    const months = Math.min(12 - (((current % 12) + 12) % 12), scheduledMonths - offset);
    offset += months;
    const accumulated = accumulatedAt(offset);
    schedule.push({
      yearNumber: schedule.length + 1,
      calendarYear: year,
      months,
      annualExpenseCents: accumulated - previous,
      accumulatedCents: accumulated,
      endingBookValueCents: cost - accumulated,
    });
    previous = accumulated;
  }

  const accumulatedDepreciationCents = accumulatedAt(elapsedMonths);
  return {
    basisCents: cost,
    depreciableBaseCents,
    annualDepreciationCents,
    monthlyDepreciationCents,
    elapsedMonths,
    disposed,
    accumulatedDepreciationCents,
    currentBookValueCents: cost - accumulatedDepreciationCents,
    percentDepreciated: depreciableBaseCents > 0
      ? Math.min(100, Math.round((accumulatedDepreciationCents / depreciableBaseCents) * 100))
      : 100,
    fullyDepreciated: elapsedMonths >= totalMonths || depreciableBaseCents === 0,
    schedule,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function depreciationYearLabel(row: DepreciationYearRow, startIso: string): string {
  if (row.months === 12) return String(row.calendarYear);
  const startMonth = row.yearNumber === 1 ? Number(startIso.slice(5, 7)) - 1 : 0;
  const endMonth = startMonth + row.months - 1;
  if (startMonth === endMonth) return row.calendarYear + ' (' + MONTHS[startMonth] + ')';
  if (endMonth === 11) return row.calendarYear + ' (from ' + MONTHS[startMonth] + ')';
  if (startMonth === 0) return row.calendarYear + ' (through ' + MONTHS[endMonth] + ')';
  return row.calendarYear + ' (' + MONTHS[startMonth] + '–' + MONTHS[endMonth] + ')';
}

export function depreciationCsv(summary: DepreciationSummary): string {
  const dollars = (cents: number) => (cents / 100).toFixed(2);
  return [
    'Year,Months,Depreciation (USD),Accumulated depreciation (USD),Ending book value (USD)',
    ...summary.schedule.map((row) => [
      row.calendarYear,
      row.months,
      dollars(row.annualExpenseCents),
      dollars(row.accumulatedCents),
      dollars(row.endingBookValueCents),
    ].join(',')),
  ].join('\r\n') + '\r\n';
}
