import { describe, expect, it } from 'vitest';
import { parseSnapshot, SCHEMA_VERSION } from '../store/migrations';
import { buildDemoSnapshot } from '../lib/demoData';

describe('schema version 5 reserve fields', () => {
  it('adds reserve defaults to a version-4 backup', () => {
    const raw: any = structuredClone(buildDemoSnapshot('hh'));
    raw.version = 4;
    delete raw.household.reserveBalanceCents;
    delete raw.household.reserveBalanceAsOf;
    delete raw.household.reserveInflationPercent;
    for (const a of raw.assets) {
      delete a.replacementCostCents;
      delete a.excludeFromReserve;
    }
    const result = parseSnapshot(raw);
    expect(SCHEMA_VERSION).toBe(5);
    expect(result.version).toBe(5);
    expect(result.household).toMatchObject({ reserveBalanceCents: null, reserveBalanceAsOf: null, reserveInflationPercent: null });
    for (const a of result.assets) expect(a).toMatchObject({ replacementCostCents: null, excludeFromReserve: false });
  });

  it('keeps reserve settings and asset overrides through export and import', () => {
    const demo = buildDemoSnapshot('hh');
    const result = parseSnapshot(structuredClone(demo));
    expect(result.household.reserveBalanceCents).toBe(900000);
    expect(result.assets.some((a) => a.replacementCostCents === 400000)).toBe(true);
  });

  it('rejects an invalid replacement cost or a balance without a date', () => {
    const bad: any = structuredClone(buildDemoSnapshot('hh'));
    bad.assets[0].replacementCostCents = -5;
    expect(() => parseSnapshot(bad)).toThrow(/replacement cost/);
    const badBalance: any = structuredClone(buildDemoSnapshot('hh'));
    badBalance.household.reserveBalanceAsOf = null;
    expect(() => parseSnapshot(badBalance)).toThrow(/reserve balance/);
  });
});
