import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { HomebaseProvider } from '../store/HomebaseContext';
import type { DataStore } from '../store/dataStore';
import { memoryStore, sample } from './fixtures';

const hooks = vi.hoisted(() => ({ states: [] as unknown[] }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const mock = {
    useState: (initial: unknown) => {
      const index = hooks.states.push(typeof initial === 'function' ? initial() : initial) - 1;
      return [
        hooks.states[index],
        (value: unknown) => {
          hooks.states[index] = typeof value === 'function'
            ? (value as (previous: unknown) => unknown)(hooks.states[index])
            : value;
        },
      ];
    },
    useRef: (current: unknown) => ({ current }),
    useCallback: (callback: unknown) => callback,
    useEffect: () => {},
  };
  return { ...actual, ...mock, default: { ...actual, ...mock } };
});

afterEach(() => {
  vi.unstubAllGlobals();
  hooks.states = [];
});
function render(store: DataStore) {
  hooks.states = [];
  const provider = HomebaseProvider as unknown as (props: {
    store: DataStore;
    children: null;
  }) => ReactElement<{ value: ReturnType<typeof import('../store/HomebaseContext').useHomebase> }>;
  return provider({ store, children: null }).props.value;
}

const entities = ['calendarEvents', 'inventoryItems', 'assets', 'upkeepTasks', 'bills', 'chores', 'groceryItems', 'members'] as const;

describe('editing deleted records', () => {
  it.each(entities)('creates and edits active records and rejects deleted ones (%s)', async (entity) => {
    const demo = sample();
    const { store } = await memoryStore(demo);
    const actions = render(store);
    const original = demo[entity][0];
    expect(original).toBeDefined();

    const save = (data: Record<string, unknown>) => entity === 'chores'
      ? actions.saveChore(data as unknown as Parameters<typeof actions.saveChore>[0], [])
      : actions.saveRecord(entity, data as never);

    const { id: _id, ...withoutId } = original;
    const created = await save(withoutId);
    expect(created.id).not.toBe(original.id);
    expect(await store.get(entity, created.id)).not.toBeNull();

    await save({ ...original, id: original.id });
    expect((await store.get(entity, original.id))?.deletedAt).toBeNull();

    await store.softDelete(entity, original.id);
    let before = await store.exportSnapshot();
    await expect(save({ ...original })).rejects.toThrow('was deleted.');
    expect(await store.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(String) });
    expect((await store.get(entity, original.id))?.deletedAt).not.toBeNull();

    before = await store.exportSnapshot();
    await expect(save({ ...original, id: 'missing-record' })).rejects.toThrow('was deleted.');
    expect(await store.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(String) });
  });
});

describe('inline upkeep shortage', () => {
  it.each([true, false])('resolves an inline shortage (confirm=%s)', async (confirm) => {
    const demo = sample();
    const { store } = await memoryStore(demo);
    const item = demo.inventoryItems[0];
    const task = { ...demo.upkeepTasks[0], supplyInventoryItemId: item.id, supplyQuantity: 2 };
    await store.upsert('inventoryItems', { ...item, quantity: 0 });
    await store.upsert('upkeepTasks', task);
    const actions = render(store);
    const pending = actions.completeUpkeepTask(task, 'Note', task.lastDoneAt ?? '2026-12-30', true);
    let shortage: ReturnType<typeof render>['shortage'] = null;
    await vi.waitFor(() => {
      const found = hooks.states.find((s) => Boolean(s && typeof s === 'object' && 'resolve' in s));
      expect(found).toBeDefined();
      shortage = found as typeof shortage;
    });
    expect(shortage!.inline).toBe(true);
    expect((await store.list('completions')).length).toBe(demo.completions.length);
    shortage!.resolve(confirm);
    await pending;
    expect((await store.list('completions')).length).toBe(demo.completions.length + (confirm ? 1 : 0));
  });
});
