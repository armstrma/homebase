import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, addMonthsClamped, formatCadence, formatInterval, nextBillDueDate } from '../lib/dates';
import { buildCalendarEntries, dedupeAgendaEntries, PROJECTION_DAYS, type CalendarData } from '../lib/calendar';
import { computeDepreciation, depreciationYearLabel } from '../lib/depreciation';
import { ACTIVITY_ENTITIES, completeRoutine, payBill, settlementOf, undoActivity } from '../lib/activity';
import {
  RESTOCK_ENTITIES, addInventoryLine, clearCheckedGroceryLines, reconcileRestocks,
  restoreDeletion, setGroceryChecked,
} from '../lib/restock';
import type { Asset } from '../types/models';
import { memoryStore, sample } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

function empty(): CalendarData {
  return {
    members: [], calendarEvents: [], bills: [], upkeepTasks: [], chores: [],
    choreAssignees: [], inventoryItems: [], assets: [], completions: [], billPayments: [],
  };
}

describe('dates and billing', () => {
  it.each([
    ['2027-01-31', '2027-02-28', '2027-03-31'],
    ['2028-01-31', '2028-02-29', '2028-03-31'],
  ])('keeps a month-end bill anchored after %s', (jan, feb, mar) => {
    expect(nextBillDueDate(jan, 'monthly', 31)).toBe(feb);
    expect(nextBillDueDate(feb, 'monthly', 31)).toBe(mar);
  });

  it('advances quarterly and annual bills and leaves one-time dates unchanged', () => {
    expect(nextBillDueDate('2027-11-30', 'quarterly', 31)).toBe('2028-02-29');
    expect(nextBillDueDate('2028-02-29', 'annual', 29)).toBe('2029-02-28');
    expect(nextBillDueDate('2027-01-31', 'one-time', 31)).toBe('2027-01-31');
  });

  it('uses natural cadence wording', () => {
    expect([1, 7, 14, 10, 30, 90, 360].map(formatCadence)).toEqual([
      'Every day', 'Every week', 'Every 2 weeks', 'Every 10 days',
      'Every month', 'Every 3 months', 'Every year',
    ]);
    expect(formatInterval(1, 'months')).toBe('Every month');
    expect(formatInterval(3, 'months')).toBe('Every 3 months');
    expect(formatInterval(12, 'months')).toBe('Every year');
  });
});

describe('calendar projections', () => {
  it('projects a monthly bill across 12 months without changing data', () => {
    const data = empty();
    data.bills = [{ ...sample().bills[0], nextDueAt: '2027-01-31', dueDay: 31, recurrence: 'monthly' }];
    const before = structuredClone(data);
    const entries = buildCalendarEntries(data, { start: '2027-01-01', end: '2027-12-31' }, '2027-01-01');
    expect(entries.map((e) => e.date)).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30',
      '2027-07-31', '2027-08-31', '2027-09-30', '2027-10-31', '2027-11-30', '2027-12-31',
    ]);
    expect(entries[0].status).toBeUndefined();
    expect(entries.slice(1).every((e) => e.status === 'projected')).toBe(true);
    expect(data).toEqual(before);
  });

  it('stops projections 400 days after today', () => {
    const data = empty();
    const today = '2027-01-01';
    data.chores = [{ ...sample().chores[0], nextDueAt: today, recurrence: 'daily' }];
    const projected = buildCalendarEntries(data, { start: today, end: '2029-01-01' }, today)
      .filter((e) => e.status === 'projected');
    expect(projected).toHaveLength(PROJECTION_DAYS);
    expect(projected.at(-1)?.date).toBe(addDays(today, 400));
    expect(new Set(projected.map((e) => e.id)).size).toBe(projected.length);
    expect(buildCalendarEntries(data, { start: '2029-01-01', end: '2029-01-31' }, today)
      .filter((e) => e.status === 'projected')).toEqual([]);
  });

  it('projects upkeep and recurring purchases and handles leap days', () => {
    const demo = sample();
    const data = empty();
    data.upkeepTasks = [{ ...demo.upkeepTasks[0], nextDueAt: '2028-01-31', intervalValue: 1, intervalUnit: 'months' }];
    data.inventoryItems = [{ ...demo.inventoryItems[0], nextRestockAt: '2028-02-25', cadenceDays: 4 }];
    const entries = buildCalendarEntries(data, { start: '2028-02-01', end: '2028-03-31' }, '2028-02-01');
    expect(entries.filter((e) => e.kind === 'upkeep' && e.date >= '2028-02-01').map((e) => e.date))
      .toEqual(['2028-02-29', '2028-03-31']);
    expect(entries.filter((e) => e.kind === 'purchase').map((e) => e.date))
      .toEqual(['2028-02-25', '2028-02-29', '2028-03-04', '2028-03-08', '2028-03-12', '2028-03-16', '2028-03-20', '2028-03-24', '2028-03-28']);
  });

  it('collapses agenda repeats while retaining events and recorded history', () => {
    const demo = sample();
    const data = empty();
    data.chores = [{ ...demo.chores[0], nextDueAt: '2027-01-01', recurrence: 'daily' }];
    data.calendarEvents = demo.calendarEvents.slice(0, 2).map((e) => ({ ...e, date: '2027-01-02' }));
    data.completions = [{
      id: crypto.randomUUID(), householdId: demo.household.id,
      createdAt: demo.household.createdAt, updatedAt: demo.household.updatedAt, deletedAt: null,
      sourceType: 'chore', sourceId: data.chores[0].id, doneAt: '2027-01-01',
      memberId: null, note: '', previousNextDueAt: null, previousLastDoneAt: null,
      previousAssigneeIndex: null, supplyInventoryItemId: null, supplyDeducted: 0, sequence: 1,
    }];
    const entries = buildCalendarEntries(data, { start: '2027-01-01', end: '2027-01-10' }, '2027-01-01');
    const agenda = dedupeAgendaEntries(entries);
    expect(agenda.filter((e) => e.kind === 'chore' && !e.status).map((e) => e.date)).toEqual(['2027-01-01']);
    expect(agenda.filter((e) => e.status === 'projected')).toEqual([]);
    expect(agenda.filter((e) => e.status === 'done')).toHaveLength(1);
    expect(agenda.filter((e) => e.kind === 'event')).toHaveLength(2);
  });
});

describe('depreciation', () => {
  function asset(): Asset {
    return {
      ...sample().assets[0], purchaseDate: '2026-10-01', placedInServiceDate: '2026-11-15',
      costCents: 110000, additionalCostCents: 10000, salvageValueCents: 0,
      usefulLifeYears: 5, disposedDate: null,
    };
  }

  it('starts in the placed-in-service month and ends at salvage value', () => {
    const a = asset();
    expect(computeDepreciation(a, '2026-10-31').accumulatedDepreciationCents).toBe(0);
    const dep = computeDepreciation(a, '2026-12-30');
    expect(dep.basisCents).toBe(120000);
    expect(dep.schedule[0]).toMatchObject({ calendarYear: 2026, months: 2, annualExpenseCents: 4000 });
    expect(dep.currentBookValueCents).toBe(116000);
    expect(dep.schedule.at(-1)).toMatchObject({ calendarYear: 2031, months: 10, endingBookValueCents: 0 });
    expect(dep.schedule.map((row) => depreciationYearLabel(row, a.placedInServiceDate)))
      .toEqual(['2026 (from Nov)', '2027', '2028', '2029', '2030', '2031 (through Oct)']);
  });

  it.each([[101, 3, 3], [100001, 1234, 7], [0, 0, 1], [500, 900, 2], [1234567, 2345, 15]])(
    'rounds consistently for cost %i, salvage %i, life %i',
    (costCents, salvageValueCents, usefulLifeYears) => {
      const a = { ...asset(), costCents, additionalCostCents: 0, salvageValueCents, usefulLifeYears };
      const dep = computeDepreciation(a, '2045-01-01');
      expect(dep.currentBookValueCents).toBe(Math.min(costCents, salvageValueCents));
      expect(dep.schedule.at(-1)?.endingBookValueCents).toBe(Math.min(costCents, salvageValueCents));
      let previous = 0;
      for (let m = 0; m < usefulLifeYears * 12; m++) {
        const date = addMonthsClamped('2026-11-01', m);
        const current = computeDepreciation(a, date);
        expect(current.accumulatedDepreciationCents).toBeGreaterThanOrEqual(previous);
        previous = current.accumulatedDepreciationCents;
        if (date.endsWith('-12-01')) {
          const year = Number(date.slice(0, 4));
          expect(current.currentBookValueCents).toBe(dep.schedule.find((r) => r.calendarYear === year)?.endingBookValueCents);
        }
      }
    }
  );

  it('stops depreciation and linked upkeep when an asset is disposed of', () => {
    const demo = sample();
    const a = { ...asset(), disposedDate: '2027-01-10' };
    const dep = computeDepreciation(a, '2029-01-01');
    expect(dep).toMatchObject({ disposed: true, elapsedMonths: 3, accumulatedDepreciationCents: 6000 });
    expect(dep.schedule.at(-1)).toMatchObject({ calendarYear: 2027, months: 1 });
    const data = empty();
    data.assets = [a];
    data.upkeepTasks = [{ ...demo.upkeepTasks[0], assetId: a.id, nextDueAt: '2027-01-05', intervalValue: 1, intervalUnit: 'weeks' }];
    const early = buildCalendarEntries(data, { start: '2027-01-01', end: '2027-02-01' }, '2027-01-01');
    expect(early.filter((e) => e.kind === 'upkeep').map((e) => e.date)).toEqual(['2027-01-05']);
    expect(buildCalendarEntries(data, undefined, '2027-01-10').filter((e) => e.kind === 'upkeep')).toEqual([]);
  });
});

describe('bill payments', () => {
  it('settles a one-time bill, rejects duplicate payment, and restores it on undo', async () => {
    const demo = sample();
    const bill = { ...demo.bills[0], recurrence: 'one-time' as const, nextDueAt: '2026-12-30' };
    demo.bills = [bill];
    demo.billPayments = [];
    const { store } = await memoryStore(demo);
    const undo = await store.transact(ACTIVITY_ENTITIES, (tx) => payBill(tx, bill, bill.amountCents, '', '2026-12-29'));
    expect(undo).not.toBeNull();
    let saved = await store.exportSnapshot();
    expect(settlementOf(saved.bills[0], saved.billPayments)?.paidAt).toBe('2026-12-29');
    expect(buildCalendarEntries(saved, undefined, '2027-01-05').filter((e) => e.kind === 'bill')).toEqual([]);
    const calendar = buildCalendarEntries(saved, { start: '2026-12-01', end: '2027-12-31' }, '2026-12-30')
      .filter((e) => e.kind === 'bill');
    expect(calendar).toHaveLength(1);
    expect(calendar[0].status).toBe('paid');
    expect(await store.transact(ACTIVITY_ENTITIES, (tx) => payBill(tx, bill, bill.amountCents, '', '2026-12-30'))).toBeNull();

    await store.transact(ACTIVITY_ENTITIES, (tx) => undoActivity(tx, undo!, '2026-12-30'));
    saved = await store.exportSnapshot();
    expect(settlementOf(saved.bills[0], saved.billPayments)).toBeUndefined();
    expect(saved.billPayments[0].deletedAt).not.toBeNull();
    expect(buildCalendarEntries(saved, undefined, '2026-12-30').filter((e) => e.kind === 'bill').map((e) => e.date))
      .toEqual(['2026-12-30']);
    expect(await store.transact(ACTIVITY_ENTITIES, (tx) => payBill(tx, bill, bill.amountCents, '', '2026-12-30'))).not.toBeNull();
  });

  it('advances a recurring bill and does not settle it permanently', async () => {
    const demo = sample();
    const bill = { ...demo.bills[0], recurrence: 'monthly' as const, nextDueAt: '2028-01-31', dueDay: 31 };
    demo.bills = [bill];
    demo.billPayments = [];
    const { store } = await memoryStore(demo);
    const undo = await store.transact(ACTIVITY_ENTITIES, (tx) => payBill(tx, bill, bill.amountCents, '', '2028-01-31'));
    const paid = await store.exportSnapshot();
    expect(paid.bills[0].nextDueAt).toBe('2028-02-29');
    expect(settlementOf(paid.bills[0], paid.billPayments)).toBeUndefined();
    expect(await store.transact(ACTIVITY_ENTITIES, (tx) => payBill(tx, bill, bill.amountCents, '', '2028-01-31'))).toBeNull();
    await store.transact(ACTIVITY_ENTITIES, (tx) => undoActivity(tx, undo!, '2028-01-31'));
    expect((await store.get('bills', bill.id))?.nextDueAt).toBe('2028-01-31');
  });
});

describe('supplies and groceries', () => {
  async function setup(quantity: number) {
    const demo = sample();
    const item = {
      ...demo.inventoryItems[0], quantity, reorderThreshold: 2, cadenceDays: 30,
      nextRestockAt: '2027-01-20', reorderQuantity: 5,
      restockCycle: { lowHandled: false, recurringHandled: null },
    };
    const chore = {
      ...demo.chores[0], nextDueAt: '2027-01-01', recurrence: 'weekly' as const,
      supplyInventoryItemId: item.id, supplyQuantity: 2,
    };
    demo.inventoryItems = [item];
    demo.groceryItems = [];
    demo.chores = [chore];
    demo.completions = [];
    demo.upkeepTasks = [];
    const { store } = await memoryStore(demo);
    return { store, item, chore };
  }

  it('deducts supplies, creates a restock line, and undoes both', async () => {
    const { store, item, chore } = await setup(4);
    const result = await store.transact(ACTIVITY_ENTITIES, (tx) => completeRoutine(tx, 'chore', chore, '2027-01-01', '', '2027-01-01'));
    expect(result.status).toBe('done');
    if (result.status !== 'done') throw new Error('Completion did not succeed');
    expect((await store.get('inventoryItems', item.id))?.quantity).toBe(2);
    expect((await store.get('chores', chore.id))?.nextDueAt).toBe('2027-01-08');
    expect((await store.list('groceryItems')).map((g) => g.inventoryItemId)).toEqual([item.id]);
    expect(await store.transact(ACTIVITY_ENTITIES, (tx) => completeRoutine(tx, 'chore', chore, '2027-01-01', '', '2027-01-01')))
      .toEqual({ status: 'skipped' });

    await store.transact(ACTIVITY_ENTITIES, (tx) => undoActivity(tx, result.undo, '2027-01-01'));
    expect((await store.get('inventoryItems', item.id))?.quantity).toBe(4);
    expect((await store.get('chores', chore.id))?.nextDueAt).toBe('2027-01-01');
    expect(await store.list('groceryItems')).toEqual([]);
    expect(await store.list('completions')).toEqual([]);
  });

  it('leaves stock unchanged on a shortage until confirmed', async () => {
    const { store, item, chore } = await setup(1);
    const result = await store.transact(ACTIVITY_ENTITIES, (tx) => completeRoutine(tx, 'chore', chore, '2027-01-01', '', '2027-01-01'));
    expect(result.status).toBe('shortage');
    expect((await store.get('inventoryItems', item.id))?.quantity).toBe(1);
    expect(await store.list('completions')).toEqual([]);
    await store.transact(ACTIVITY_ENTITIES, (tx) => completeRoutine(tx, 'chore', chore, '2027-01-01', '', '2027-01-01', true));
    expect((await store.get('inventoryItems', item.id))?.quantity).toBe(0);
  });

  it('restocks once and restores cleared checked groceries without restocking again', async () => {
    const { store, item } = await setup(1);
    await store.transact(RESTOCK_ENTITIES, (tx) => addInventoryLine(tx, item.id, '2027-01-01'));
    const [line] = await store.list('groceryItems');
    await store.transact(RESTOCK_ENTITIES, (tx) => {
      setGroceryChecked(tx, line.id, true, '2027-01-01');
      setGroceryChecked(tx, line.id, true, '2027-01-01');
    });
    const checked = await store.get('groceryItems', line.id);
    const inventory = await store.get('inventoryItems', item.id);
    expect(inventory).toMatchObject({ quantity: 6, lastPurchasedAt: '2027-01-01', nextRestockAt: '2027-01-31' });

    const deletion = await store.transact(['groceryItems'], clearCheckedGroceryLines);
    expect(deletion?.records.map((r) => r.id)).toEqual([line.id]);
    expect(await store.list('groceryItems')).toEqual([]);
    expect(await store.transact(['groceryItems'], clearCheckedGroceryLines)).toBeNull();

    await store.transact(RESTOCK_ENTITIES, (tx) => restoreDeletion(tx, deletion!, '2027-01-01'));
    await store.transact(RESTOCK_ENTITIES, (tx) => reconcileRestocks(tx, '2027-01-01'));
    const restored = await store.list('groceryItems');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({
      id: line.id, checked: true, restocked: checked!.restocked, inventoryItemId: item.id, deletedAt: null,
    });
    expect(await store.get('inventoryItems', item.id)).toEqual(inventory);
  });
});
