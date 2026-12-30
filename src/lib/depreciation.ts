import type { Asset } from '../types/models';
import { diffDays, parseIsoDate, todayIso } from './dates';

export interface DepreciationYearRow {
  yearNumber: number;
  calendarYear: number;
  annualExpenseCents: number;
  accumulatedCents: number;
  endingBookValueCents: number;
}

export interface DepreciationSummary {
  depreciableBaseCents: number;
  annualDepreciationCents: number;
  monthlyDepreciationCents: number;
  elapsedYears: number;
  remainingYears: number;
  accumulatedDepreciationCents: number;
  currentBookValueCents: number;
  percentDepreciated: number;
  fullyDepreciated: boolean;
  schedule: DepreciationYearRow[];
}

export function computeDepreciation(asset: Asset, asOfIso = todayIso()): DepreciationSummary {
  const cost = Math.max(0, Math.round(asset.costCents));
  const salvage = Math.min(cost, Math.max(0, Math.round(asset.salvageValueCents)));
  const life = Math.max(1, asset.usefulLifeYears);
  const depreciableBaseCents = Math.max(0, cost - salvage);
  const annualDepreciationCents = Math.round(depreciableBaseCents / life);
  const monthlyDepreciationCents = Math.round(depreciableBaseCents / (life * 12));

  const daysElapsed = Math.max(0, diffDays(asset.purchaseDate, asOfIso));
  const elapsedYears = Math.min(life, daysElapsed / 365.25);
  const remainingYears = Math.max(0, life - elapsedYears);

  const rawAccumulated = Math.round((depreciableBaseCents * elapsedYears) / life);
  const accumulatedDepreciationCents = Math.min(depreciableBaseCents, rawAccumulated);
  const currentBookValueCents = Math.max(salvage, cost - accumulatedDepreciationCents);
  const percentDepreciated = depreciableBaseCents > 0
    ? Math.min(100, Math.round((accumulatedDepreciationCents / depreciableBaseCents) * 100))
    : 100;

  const purchaseYear = parseIsoDate(asset.purchaseDate).getFullYear();
  const schedule: DepreciationYearRow[] = [];
  let runningAccum = 0;

  for (let i = 1; i <= life; i++) {
    const isLast = i === life;
    const annual = isLast ? depreciableBaseCents - runningAccum : annualDepreciationCents;
    runningAccum += annual;
    schedule.push({
      yearNumber: i,
      calendarYear: purchaseYear + i - 1,
      annualExpenseCents: annual,
      accumulatedCents: runningAccum,
      endingBookValueCents: cost - runningAccum,
    });
  }

  return {
    depreciableBaseCents,
    annualDepreciationCents,
    monthlyDepreciationCents,
    elapsedYears,
    remainingYears,
    accumulatedDepreciationCents,
    currentBookValueCents,
    percentDepreciated,
    fullyDepreciated: elapsedYears >= life || depreciableBaseCents === 0,
    schedule,
  };
}
