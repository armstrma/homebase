import { describe, expect, it } from 'vitest';
import type { Asset } from '../types/models';
import { computeReserveStudy, inflateCents, reserveCsv } from '../lib/reserve';
import { buildDemoSnapshot } from '../lib/demoData';

let n = 0;
function asset(overrides: Partial<Asset> = {}): Asset {
  n += 1;
  return {
    id: 'asset-' + n,
    householdId: 'hh',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    name: 'Asset ' + n,
    category: 'Other',
    purchaseDate: '2021-12-15',
    placedInServiceDate: '2021-12-15',
    costCents: 100000,
    additionalCostCents: 0,
    disposedDate: null,
    usefulLifeYears: 10,
    salvageValueCents: 0,
    warrantyExpiresAt: null,
    serialNumber: '',
    location: '',
    notes: '',
    replacementCostCents: null,
    excludeFromReserve: false,
    ...overrides,
  };
}

const ASOF = '2026-12-30';

describe('maintenance reserve study', () => {
  it('counts age from the in-service month and computes life used and remaining months', () => {
    // Dec 2021 through Dec 2026 is 61 months.
    const study = computeReserveStudy([asset()], { asOfIso: ASOF });
    const row = study.rows[0];
    expect(row.ageMonths).toBe(61);
    expect(row.lifeMonths).toBe(120);
    expect(row.lifeUsed).toBeCloseTo(61 / 120, 6);
    expect(row.remainingMonths).toBe(59);
    expect(row.replacementYear).toBe(2031);
    expect(row.dueNow).toBe(false);
  });

  it('uses the purchase date when no in-service date is set, and book value from depreciation', () => {
    const a = asset({ placedInServiceDate: '', purchaseDate: '2024-12-10', costCents: 120000, usefulLifeYears: 10 });
    const row = computeReserveStudy([a], { asOfIso: ASOF }).rows[0];
    expect(row.ageMonths).toBe(25);
    expect(row.bookValueCents).toBe(120000 - Math.round((120000 * 25) / 120));
  });

  it('inflates the original cost, including additional costs, to the replacement year at the chosen rate', () => {
    const a = asset({ costCents: 100000, additionalCostCents: 20000 });
    const row = computeReserveStudy([a], { asOfIso: ASOF }).rows[0];
    expect(row.inflationYears).toBe(10);
    expect(row.replacementCostCents).toBe(Math.round(120000 * Math.pow(1.03, 10)));
    const custom = computeReserveStudy([a], { asOfIso: ASOF, inflationPercent: 5 }).rows[0];
    expect(custom.replacementCostCents).toBe(Math.round(120000 * Math.pow(1.05, 10)));
    const none = computeReserveStudy([a], { asOfIso: ASOF, inflationPercent: 0 }).rows[0];
    expect(none.replacementCostCents).toBe(120000);
    expect(inflateCents(1000, 3, 0)).toBe(1000);
  });

  it('uses a per-asset replacement cost override', () => {
    const row = computeReserveStudy([asset({ replacementCostCents: 250000 })], { asOfIso: ASOF }).rows[0];
    expect(row.replacementOverridden).toBe(true);
    expect(row.replacementCostCents).toBe(250000);
  });

  it('spreads the replacement cost over the remaining months as a straight-line sinking fund', () => {
    const row = computeReserveStudy([asset({ replacementCostCents: 118000 })], { asOfIso: ASOF }).rows[0];
    expect(row.monthlyContributionCents).toBe(Math.round(118000 / 59));
  });

  it('marks assets past their useful life as due now with the full cost, inflated to this year', () => {
    const a = asset({ placedInServiceDate: '2012-06-01', purchaseDate: '2012-06-01', usefulLifeYears: 10, costCents: 100000 });
    const study = computeReserveStudy([a], { asOfIso: ASOF });
    const row = study.rows[0];
    expect(row.dueNow).toBe(true);
    expect(row.remainingMonths).toBe(0);
    expect(row.lifeUsed).toBe(1);
    expect(row.replacementYear).toBe(2026);
    expect(row.inflationYears).toBe(14);
    expect(row.replacementCostCents).toBe(Math.round(100000 * Math.pow(1.03, 14)));
    expect(row.monthlyContributionCents).toBe(0);
    expect(study.monthlyContributionCents).toBe(0);
    expect(study.annualContributionCents).toBe(0);
    expect(row.fullyFundedCents).toBe(row.replacementCostCents);
    expect(study.dueNowCents).toBe(row.replacementCostCents);
    expect(study.timeline[0].year).toBe(2026);
  });

  it('treats an asset in its final month as having zero remaining months', () => {
    // In service Jan 2017, 10-year life: Dec 2026 is month 120.
    const row = computeReserveStudy([asset({ placedInServiceDate: '2017-01-20' })], { asOfIso: ASOF }).rows[0];
    expect(row.ageMonths).toBe(120);
    expect(row.remainingMonths).toBe(0);
    expect(row.dueNow).toBe(true);
    expect(row.monthlyContributionCents).toBe(0);
  });

  it('computes funded percent and shortfall or surplus from the reserve balance', () => {
    const a = asset({ replacementCostCents: 100000 });
    const none = computeReserveStudy([a], { asOfIso: ASOF });
    expect(none.balanceCents).toBeNull();
    expect(none.fundedPercent).toBeNull();
    expect(none.gapCents).toBeNull();
    const fully = none.fullyFundedCents;
    expect(fully).toBe(Math.round(100000 * 61 / 120));

    const under = computeReserveStudy([a], { asOfIso: ASOF, balanceCents: 10000 });
    expect(under.fundedPercent).toBeCloseTo((10000 / fully) * 100, 6);
    expect(under.gapCents).toBe(fully - 10000);
    expect(under.rows[0].allocatedCents).toBe(10000);
    expect(under.rows[0].monthlyContributionCents).toBe(Math.round(90000 / 59));

    const over = computeReserveStudy([a], { asOfIso: ASOF, balanceCents: fully + 5000 });
    expect(over.gapCents).toBe(-5000);
    expect(over.fundedPercent).toBeGreaterThan(100);
  });

  it('allocates the balance in proportion to fully funded amounts without losing cents', () => {
    const old = asset({ replacementCostCents: 100000, placedInServiceDate: '2018-12-01' });
    const young = asset({ replacementCostCents: 100000, placedInServiceDate: '2025-12-01' });
    const study = computeReserveStudy([old, young], { asOfIso: ASOF, balanceCents: 10001 });
    const allocated = study.rows.reduce((s, r) => s + r.allocatedCents, 0);
    expect(allocated).toBe(10001);
    const oldRow = study.rows.find((r) => r.asset.id === old.id)!;
    const youngRow = study.rows.find((r) => r.asset.id === young.id)!;
    expect(oldRow.allocatedCents).toBeGreaterThan(youngRow.allocatedCents);
  });

  describe('due-now and future replacements', () => {
    // Future assets: 61 of 120 months used, 59 months left.
    function mixed() {
      const dueA = asset({ name: 'Due A', placedInServiceDate: '2012-06-01', usefulLifeYears: 10, replacementCostCents: 100000 });
      const dueB = asset({ name: 'Due B', placedInServiceDate: '2010-06-01', usefulLifeYears: 10, replacementCostCents: 50000 });
      const futureA = asset({ name: 'Future A', replacementCostCents: 120000 });
      const futureB = asset({ name: 'Future B', replacementCostCents: 240000 });
      const assets = [futureA, dueA, futureB, dueB];
      const run = (balanceCents?: number | null) => {
        const study = computeReserveStudy(assets, { asOfIso: ASOF, balanceCents });
        const row = (a: Asset) => study.rows.find((r) => r.asset.id === a.id)!;
        return { study, dueA: row(dueA), dueB: row(dueB), futureA: row(futureA), futureB: row(futureB) };
      };
      return { assets, run };
    }

    it('reports due-now assets as a one-time amount separate from monthly and annual set-asides', () => {
      const { study, dueA, dueB, futureA, futureB } = mixed().run();
      expect(study.dueNowCents).toBe(150000);
      expect(dueA.monthlyContributionCents).toBe(0);
      expect(dueB.monthlyContributionCents).toBe(0);
      expect(futureA.monthlyContributionCents).toBe(Math.round(120000 / 59));
      expect(futureB.monthlyContributionCents).toBe(Math.round(240000 / 59));
      expect(study.monthlyContributionCents).toBe(futureA.monthlyContributionCents + futureB.monthlyContributionCents);
      expect(study.annualContributionCents).toBe(study.monthlyContributionCents * 12);
    });

    it('moves an asset from the monthly set-aside to due now when its remaining life ends', () => {
      // In service Jan 2017, 10-year life: Nov 2026 has one month left.
      const a = asset({ placedInServiceDate: '2017-01-20', replacementCostCents: 60000 });
      const before = computeReserveStudy([a], { asOfIso: '2026-11-30' });
      expect(before.dueNowCents).toBe(0);
      expect(before.monthlyContributionCents).toBe(60000);
      expect(before.annualContributionCents).toBe(720000);
      const after = computeReserveStudy([a], { asOfIso: ASOF });
      expect(after.dueNowCents).toBe(60000);
      expect(after.monthlyContributionCents).toBe(0);
      expect(after.annualContributionCents).toBe(0);
    });

    it('allocates a partial balance only to due-now assets', () => {
      const { study, dueA, dueB, futureA, futureB } = mixed().run(60001);
      expect(dueA.allocatedCents + dueB.allocatedCents).toBe(60001);
      expect(dueA.allocatedCents).toBe(40001);
      expect(dueB.allocatedCents).toBe(20000);
      expect(futureA.allocatedCents).toBe(0);
      expect(futureB.allocatedCents).toBe(0);
      expect(study.dueNowCents).toBe(150000 - 60001);
    });

    it('covers all due-now assets when the balance equals their cost', () => {
      const { study, dueA, dueB, futureA, futureB } = mixed().run(150000);
      expect(dueA.allocatedCents).toBe(100000);
      expect(dueB.allocatedCents).toBe(50000);
      expect(study.dueNowCents).toBe(0);
      expect(futureA.allocatedCents + futureB.allocatedCents).toBe(0);
    });

    it('shares only the remainder across future assets in proportion to fully funded amounts', () => {
      const { study, dueA, dueB, futureA, futureB } = mixed().run(150000 + 59001);
      expect(dueA.allocatedCents).toBe(100000);
      expect(dueB.allocatedCents).toBe(50000);
      expect(study.dueNowCents).toBe(0);
      expect(futureA.allocatedCents + futureB.allocatedCents).toBe(59001);
      expect(Math.abs(futureA.allocatedCents - 59001 / 3)).toBeLessThanOrEqual(1);
      expect(Math.abs(futureB.allocatedCents - (59001 * 2) / 3)).toBeLessThanOrEqual(1);
      expect(futureA.monthlyContributionCents).toBe(Math.round((120000 - futureA.allocatedCents) / 59));
      expect(futureB.monthlyContributionCents).toBe(Math.round((240000 - futureB.allocatedCents) / 59));
      expect(study.monthlyContributionCents).toBe(futureA.monthlyContributionCents + futureB.monthlyContributionCents);
      expect(study.annualContributionCents).toBe(study.monthlyContributionCents * 12);
    });

    it('caps allocations at replacement cost when the balance exceeds every asset', () => {
      const { study } = mixed().run(1000000);
      for (const r of study.rows) {
        expect(r.allocatedCents).toBe(r.replacementCostCents);
        expect(r.toFundCents).toBe(0);
      }
      expect(study.dueNowCents).toBe(0);
      expect(study.monthlyContributionCents).toBe(0);
    });

    it('treats a zero balance like no recorded balance for allocation', () => {
      const none = mixed().run(null).study;
      const zero = mixed().run(0).study;
      expect(zero.dueNowCents).toBe(none.dueNowCents);
      expect(zero.monthlyContributionCents).toBe(none.monthlyContributionCents);
      expect(zero.rows.every((r) => r.allocatedCents === 0)).toBe(true);
    });

    it('exports the one-time due-now amount separately from monthly contributions', () => {
      const a = asset({ placedInServiceDate: '2012-06-01', replacementCostCents: 100000 });
      const csv = reserveCsv(computeReserveStudy([a], { asOfIso: ASOF, balanceCents: 25000 }));
      const [header, line] = csv.trim().split('\r\n').map((l) => l.split(','));
      expect(line[header.indexOf('Monthly contribution (USD)')]).toBe('0.00');
      expect(line[header.indexOf('Due now (USD)')]).toBe('750.00');
      expect(line[header.indexOf('Status')]).toBe('Due now');
    });
  });

  it('leaves excluded, disposed, and deleted assets out', () => {
    const study = computeReserveStudy([
      asset(),
      asset({ excludeFromReserve: true }),
      asset({ disposedDate: '2026-01-01' }),
      asset({ deletedAt: '2026-01-01T00:00:00.000Z' }),
    ], { asOfIso: ASOF });
    expect(study.assetCount).toBe(1);
    expect(study.excludedCount).toBe(1);
  });

  it('sorts by soonest replacement and groups the timeline by year', () => {
    const later = asset({ placedInServiceDate: '2025-01-01', usefulLifeYears: 20 });
    const soon = asset({ placedInServiceDate: '2018-01-01', usefulLifeYears: 10 });
    const study = computeReserveStudy([later, soon], { asOfIso: ASOF });
    expect(study.rows[0].asset.id).toBe(soon.id);
    expect(study.timeline.map((g) => g.year)).toEqual([2028]);
    expect(study.laterRows.map((r) => r.asset.id)).toEqual([later.id]);
  });

  it('exports the table as CSV', () => {
    const csv = reserveCsv(computeReserveStudy([asset({ name: 'Furnace, main' })], { asOfIso: ASOF }));
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toContain('Replacement cost (USD)');
    expect(lines[1]).toContain('"Furnace, main"');
  });

  it('gives the sample household a mix of ages, including one past its useful life', () => {
    const demo = buildDemoSnapshot('hh');
    const study = computeReserveStudy(demo.assets, {
      asOfIso: ASOF,
      balanceCents: demo.household.reserveBalanceCents ?? null,
      bills: demo.bills,
    });
    expect(study.assetCount).toBeGreaterThanOrEqual(6);
    expect(study.rows.some((r) => r.dueNow)).toBe(true);
    expect(study.rows.some((r) => r.lifeUsed < 0.35)).toBe(true);
    expect(study.rows.some((r) => r.replacementOverridden)).toBe(true);
    expect(study.rows.some((r) => r.loanBalanceCents !== null)).toBe(true);
    expect(study.fundedPercent).not.toBeNull();
    expect(demo.assets.every((a) => a.name.startsWith('Sample: '))).toBe(true);
  });
});
