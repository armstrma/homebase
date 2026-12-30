import { afterEach, describe, expect, it, vi } from 'vitest';
import { IndexedDbDataStore } from '../store/dataStore';
import { ENTITY_NAMES, LEGACY_ENTITIES, parseSnapshot } from '../store/migrations';
import { fallbackData, legacySnapshot, memoryStorage, memoryStore, sample } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

describe('snapshot migrations', () => {
  it('upgrades a version-1 backup into separate history and assignment records', () => {
    const { current, raw } = legacySnapshot(1);
    const before = structuredClone(raw);
    const result = parseSnapshot(raw);
    expect(raw).toEqual(before);
    expect(result.version).toBe(3);
    for (const name of LEGACY_ENTITIES) expect(result[name]).toHaveLength(current[name].length);
    expect(result.completions).toHaveLength(2);
    expect(result.billPayments).toHaveLength(1);
    expect(result.choreAssignees).toHaveLength(1);
    expect(result.completions[0]).toMatchObject({
      id: raw.upkeepTasks[0].history[0].id, sourceType: 'upkeep',
      sourceId: current.upkeepTasks[0].id, note: 'Test service', supplyDeducted: 0,
    });
    expect(result.completions[1]).toMatchObject({
      sourceType: 'chore', sourceId: current.chores[0].id, memberId: current.members[0].id,
    });
    expect(result.billPayments[0]).toMatchObject({
      billId: current.bills[0].id, dueDate: null, paidAt: '2026-12-03',
    });
    expect(result.choreAssignees[0]).toMatchObject({
      choreId: current.chores[0].id, memberId: current.members[0].id, position: 0,
    });
    for (const chore of result.chores) {
      expect(chore).toMatchObject({ supplyInventoryItemId: null, supplyQuantity: null });
      expect(chore).not.toHaveProperty('history');
      expect(chore).not.toHaveProperty('assigneeIds');
    }
    expect(result.bills[0]).not.toHaveProperty('paymentHistory');
    result.assets.forEach((asset, i) => {
      expect(asset).toMatchObject({
        placedInServiceDate: current.assets[i].purchaseDate, additionalCostCents: 0, disposedDate: null,
      });
    });
  });

  it('upgrades version 2 while preserving existing history and asset values', () => {
    const { current, raw } = legacySnapshot(2);
    raw.assets[0].placedInServiceDate = '2026-01-15';
    raw.assets[0].purchaseDate = '2026-01-01';
    raw.assets[0].additionalCostCents = 2500;
    raw.assets[0].disposedDate = '2026-06-01';
    const result = parseSnapshot(raw);
    expect(result.version).toBe(3);
    for (const name of ENTITY_NAMES) expect(result[name]).toHaveLength(current[name].length);
    expect(result.completions).toEqual(current.completions);
    expect(result.billPayments).toEqual(current.billPayments);
    expect(result.choreAssignees).toEqual(current.choreAssignees);
    expect(result.assets[0]).toMatchObject({
      placedInServiceDate: '2026-01-15', additionalCostCents: 2500, disposedDate: '2026-06-01',
    });
    expect(result.assets[1]).toMatchObject({
      placedInServiceDate: current.assets[1].purchaseDate, additionalCostCents: 0, disposedDate: null,
    });
    expect(parseSnapshot(result)).toEqual(result);
  });

  it.each([1, 2] as const)('upgrades version-%i localStorage data in place', async (version) => {
    const { raw } = legacySnapshot(version);
    const memory = memoryStorage();
    memory.storage.setItem('homebase_fallback_v1', JSON.stringify(fallbackData(raw)));
    const store = new IndexedDbDataStore();
    const exported = await store.exportSnapshot();
    expect(exported.version).toBe(3);
    expect(exported.assets[0]).toMatchObject({
      placedInServiceDate: raw.assets[0].purchaseDate, additionalCostCents: 0, disposedDate: null,
    });
    const stored = JSON.parse(memory.storage.getItem('homebase_fallback_v1')!);
    expect(stored.version).toBe(3);
    if (version === 1) {
      expect(exported.completions).toHaveLength(2);
      expect(exported.billPayments).toHaveLength(1);
    }
  });

  const invalidCases: [string, (data: any) => void][] = [
    ['unsupported version', (d) => { d.version = 99; }],
    ['missing entity list', (d) => { delete d.bills; }],
    ['duplicate ids', (d) => { d.bills.push(structuredClone(d.bills[0])); }],
    ['negative additional cost', (d) => { d.assets[0].additionalCostCents = -1; }],
    ['fractional additional cost', (d) => { d.assets[0].additionalCostCents = 1.5; }],
    ['invalid service date', (d) => { d.assets[0].placedInServiceDate = '2026-02-30'; }],
    ['disposal before service', (d) => { d.assets[0].disposedDate = '1900-01-01'; }],
    ['invalid supply quantity', (d) => { d.chores[0].supplyQuantity = 0; }],
    ['invalid legacy history', (d) => {
      d.version = 1;
      d.upkeepTasks[0].history = 'invalid';
    }],
  ];

  it.each(invalidCases)('rejects %s before writing anything', async (_name, change) => {
    const { store, memory } = await memoryStore();
    const before = await store.exportSnapshot();
    const writes = memory.writes();
    const bad: any = structuredClone(sample());
    change(bad);
    expect(() => parseSnapshot(bad)).toThrow('Invalid Homebase backup file');
    await expect(store.importSnapshot(bad)).rejects.toThrow('Invalid Homebase backup file');
    expect(memory.writes()).toBe(writes);
    const after = await store.exportSnapshot();
    expect({ ...after, exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
  });
});
