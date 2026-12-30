import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { HomebaseProvider } from '../store/HomebaseContext';
import type { DataStore, StoreTransaction } from '../store/dataStore';
import { editBill } from '../lib/activity';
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

async function setup() {
  const demo = sample();
  const { store: backing } = await memoryStore(demo);
  const failure = new Error('Storage write failed');
  const stub: DataStore = Object.create(backing);
  stub.transact = vi.fn(async () => { throw failure; });
  stub.upsert = vi.fn(async () => { throw failure; });
  hooks.states = [];
  const render = HomebaseProvider as unknown as (props: {
    store: DataStore;
    children: null;
  }) => ReactElement<{ value: ReturnType<typeof import('../store/HomebaseContext').useHomebase> }>;
  const element = render({ store: stub, children: null });
  return { backing, stub, demo, failure, actions: element.props.value };
}

function billChanges(bill: ReturnType<typeof sample>['bills'][number]) {
  return {
    payee: bill.payee,
    amountCents: bill.amountCents,
    dueDay: bill.dueDay,
    recurrence: bill.recurrence,
    nextDueAt: bill.nextDueAt,
    autopay: bill.autopay,
    category: bill.category,
    notes: 'Unsaved change',
  };
}

async function stored(store: DataStore) {
  const data: Partial<Awaited<ReturnType<DataStore['exportSnapshot']>>> = { ...(await store.exportSnapshot()) };
  delete data.exportedAt;
  return data;
}

describe('failed form saves', () => {
  it('reports a rejected bill update and leaves stored data unchanged', async () => {
    const { backing, stub, demo, failure, actions } = await setup();
    const before = await stored(backing);
    const bill = demo.bills[0];
    await expect(actions.updateBill(bill.id, billChanges(bill))).rejects.toBe(failure);
    expect(stub.transact).toHaveBeenCalledTimes(1);
    expect(hooks.states).toContain('Could not save the bill. Your changes are still in the form. Try again.');
    expect(await stored(backing)).toEqual(before);
  });

  it.each(['create', 'edit', 'upkeep'] as const)(
    'reports a rejected record save (%s) and leaves stored data unchanged',
    async (mode) => {
      const { backing, stub, demo, failure, actions } = await setup();
      const before = await stored(backing);
      const bill = demo.bills[0];
      const task = demo.upkeepTasks[0];
      const promise = mode === 'upkeep'
        ? actions.saveRecord('upkeepTasks', { ...task, title: 'Unsaved task' })
        : actions.saveRecord('bills', mode === 'edit'
          ? { id: bill.id, ...billChanges(bill) }
          : billChanges(bill));
      await expect(promise).rejects.toBe(failure);
      expect(stub.transact).toHaveBeenCalledTimes(1);
      expect(stub.upsert).not.toHaveBeenCalled();
      const label = mode === 'upkeep' ? 'upkeep task' : 'bill';
      expect(hooks.states).toContain('Could not save the ' + label + '. Your changes are still in the form. Try again.');
      expect(await stored(backing)).toEqual(before);
    }
  );

  it('reports a rejected chore save and leaves stored data unchanged', async () => {
    const { backing, demo, failure, actions } = await setup();
    const before = await stored(backing);
    await expect(actions.saveChore({ ...demo.chores[0], title: 'Unsaved chore' }, [])).rejects.toBe(failure);
    expect(hooks.states).toContain('Could not save the chore. Your changes are still in the form. Try again.');
    expect(await stored(backing)).toEqual(before);
  });

  it.each(['soft-deleted', 'missing'] as const)('rejects editing a deleted bill (%s) without writing', async (mode) => {
    const demo = sample();
    const bill = { ...demo.bills[0], deletedAt: '2026-12-30T00:00:00Z' };
    const put = vi.fn();
    const tx = {
      household: demo.household,
      get: vi.fn(() => mode === 'missing' ? null : bill),
      list: vi.fn(() => []),
      put,
    } as unknown as StoreTransaction;
    expect(() => editBill(tx, bill.id, billChanges(bill))).toThrow('The bill was deleted.');
    expect(put).not.toHaveBeenCalled();

    const { store } = await memoryStore(demo);
    await store.softDelete('bills', demo.bills[0].id);
    const id = mode === 'missing' ? 'missing-bill' : demo.bills[0].id;
    const before = await stored(store);
    await expect(store.transact(['bills', 'billPayments'], (transaction) =>
      editBill(transaction, id, billChanges(demo.bills[0])))).rejects.toThrow('The bill was deleted.');
    expect(await stored(store)).toEqual(before);
  });
});
