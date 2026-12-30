import { buildDemoSnapshot } from '../lib/demoData';
import { ENTITY_NAMES, IndexedDbDataStore } from '../store/dataStore';
import type { HouseholdSnapshot } from '../types/models';
import { vi } from 'vitest';

export function sample(): HouseholdSnapshot {
  return buildDemoSnapshot(crypto.randomUUID());
}

export function memoryStorage() {
  const values = new Map<string, string>();
  let writes = 0;
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes++;
      values.set(key, value);
    },
    removeItem: (key: string) => {
      writes++;
      values.delete(key);
    },
    clear: () => values.clear(),
  };
  vi.stubGlobal('localStorage', storage);
  return { storage, writes: () => writes };
}

export async function memoryStore(snapshot = sample()) {
  const memory = memoryStorage();
  const store = new IndexedDbDataStore();
  await store.importSnapshot(snapshot);
  return { store, memory };
}

export function legacySnapshot(version: 1 | 2) {
  const current = sample();
  const raw: any = structuredClone(current);
  raw.version = version;
  for (const asset of raw.assets) {
    delete asset.placedInServiceDate;
    delete asset.additionalCostCents;
    delete asset.disposedDate;
  }
  if (version === 1) {
    const member = current.members[0];
    raw.chores = raw.chores.map((chore: any, i: number) => ({
      ...chore,
      assigneeIds: i === 0 ? [member.id] : [],
      history: i === 0
        ? [{ id: crypto.randomUUID(), doneAt: '2026-12-01', memberId: member.id }]
        : [],
    }));
    raw.upkeepTasks = raw.upkeepTasks.map((task: any, i: number) => ({
      ...task,
      history: i === 0
        ? [{ id: crypto.randomUUID(), doneAt: '2026-12-02', note: 'Test service' }]
        : [],
    }));
    for (const item of [...raw.chores, ...raw.upkeepTasks]) {
      delete item.supplyInventoryItemId;
      delete item.supplyQuantity;
    }
    raw.bills = raw.bills.map((bill: any, i: number) => ({
      ...bill,
      paymentHistory: i === 0
        ? [{ id: crypto.randomUUID(), paidAt: '2026-12-03', amountCents: bill.amountCents, note: 'Test payment' }]
        : [],
    }));
    delete raw.completions;
    delete raw.billPayments;
    delete raw.choreAssignees;
  }
  return { current, raw };
}

export function fallbackData(raw: any) {
  return {
    ...(raw.version === 1 ? {} : { version: raw.version }),
    household: raw.household,
    theme: 'system',
    entities: Object.fromEntries(
      ENTITY_NAMES.map((name) => [
        name,
        Object.fromEntries((raw[name] ?? []).map((row: { id: string }) => [row.id, row])),
      ])
    ),
  };
}
