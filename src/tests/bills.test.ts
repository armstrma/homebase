import { afterEach, describe, expect, it, vi } from 'vitest';
import { editBill, payBill, settlementOf, undoActivity } from '../lib/activity';
import { formatBillCadence } from '../lib/dates';
import { buildCalendarEntries, entryCadence } from '../lib/calendar';
import type { Bill, BillRecurrence, HouseholdSnapshot } from '../types/models';
import { legacySnapshot, memoryStore, sample } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

function changes(bill: Bill, overrides: Partial<Bill> = {}) {
  return {
    payee: bill.payee,
    amountCents: bill.amountCents,
    dueDay: bill.dueDay,
    recurrence: bill.recurrence,
    nextDueAt: bill.nextDueAt,
    autopay: bill.autopay,
    category: bill.category,
    notes: bill.notes,
    ...overrides,
  };
}

async function setup(recurrence: BillRecurrence = 'one-time') {
  const demo = sample();
  const bill: Bill = { ...demo.bills[0], recurrence, nextDueAt: '2026-12-30', dueDay: 30 };
  demo.bills = [bill];
  demo.billPayments = [];
  const { store } = await memoryStore(demo);
  return { store, bill };
}

function dueDates(data: HouseholdSnapshot): string[] {
  return buildCalendarEntries(data, { start: '2026-12-01', end: '2027-12-31' }, '2026-12-30')
    .filter((e) => e.kind === 'bill' && e.status !== 'paid')
    .map((e) => e.date);
}

describe('bill cadence', () => {
  it('formats all bill recurrences consistently', () => {
    const values: BillRecurrence[] = ['monthly', 'quarterly', 'annual', 'one-time'];
    expect(values.map(formatBillCadence)).toEqual(['Every month', 'Every 3 months', 'Every year', 'One-time']);
    const demo = sample();
    for (const recurrence of values.slice(0, 3)) {
      demo.bills = [{ ...demo.bills[0], recurrence, nextDueAt: '2026-12-30' }];
      demo.billPayments = [];
      const entry = buildCalendarEntries(demo, { start: '2026-12-30', end: '2026-12-30' }, '2026-12-30')
        .find((e) => e.kind === 'bill')!;
      expect(entryCadence(entry, demo)).toBe(formatBillCadence(recurrence));
    }
  });
});

describe('editing and migrating paid one-time bills', () => {
  it('keeps a paid one-time bill settled when its date changes and rejects another payment', async () => {
    const { store, bill } = await setup();
    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, bill, bill.amountCents, '', '2026-12-29'));
    const transactions = vi.spyOn(store, 'transact');
    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, bill.id, changes(bill, { nextDueAt: '2027-01-05', dueDay: 5 })));
    expect(transactions).toHaveBeenCalledTimes(1);
    const saved = await store.exportSnapshot();
    expect(saved.bills[0].nextDueAt).toBe('2027-01-05');
    expect(saved.billPayments).toHaveLength(1);
    expect(saved.billPayments[0].dueDate).toBe('2027-01-05');
    expect(saved.billPayments[0].paidAt).toBe('2026-12-29');
    expect(settlementOf(saved.bills[0], saved.billPayments)?.id).toBe(saved.billPayments[0].id);
    expect(dueDates(saved)).toEqual([]);
    const again = await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, saved.bills[0], bill.amountCents, '', '2026-12-30'));
    expect(again).toBeNull();
  });

  it('makes an edited one-time bill unpaid when its payment is undone', async () => {
    const { store, bill } = await setup();
    const undo = await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, bill, bill.amountCents, '', '2026-12-29'));
    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, bill.id, changes(bill, { nextDueAt: '2027-01-05' })));
    await store.transact(['bills', 'billPayments'], (tx) => undoActivity(tx, undo!, '2026-12-30'));
    const saved = await store.exportSnapshot();
    expect(settlementOf(saved.bills[0], saved.billPayments)).toBeUndefined();
    expect(saved.billPayments[0].deletedAt).not.toBeNull();
    expect(saved.bills[0].nextDueAt).toBe('2027-01-05');
    expect(dueDates(saved)).toEqual(['2027-01-05']);
    expect(await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, saved.bills[0], bill.amountCents, '', '2026-12-30'))).not.toBeNull();
  });

  it('settles a one-time bill paid in a version-1 backup', async () => {
    const { raw } = legacySnapshot(1);
    raw.bills[0] = { ...raw.bills[0], recurrence: 'one-time', nextDueAt: '2026-12-03' };
    raw.bills = [raw.bills[0]];
    const { store } = await memoryStore(raw);
    let saved = await store.exportSnapshot();
    expect(saved.billPayments[0].dueDate).toBeNull();
    expect(settlementOf(saved.bills[0], saved.billPayments)?.id).toBe(raw.bills[0].paymentHistory[0].id);
    expect(dueDates(saved)).toEqual([]);
    expect(await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, saved.bills[0], saved.bills[0].amountCents, '', '2026-12-30'))).toBeNull();

    const deleted = saved.billPayments.map((p) => ({ ...p, deletedAt: '2026-12-30T12:00:00.000Z' }));
    expect(settlementOf(saved.bills[0], deleted)).toBeUndefined();

    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, saved.bills[0].id, changes(saved.bills[0], { nextDueAt: '2026-12-04' })));
    saved = await store.exportSnapshot();
    expect(saved.billPayments[0].dueDate).toBe('2026-12-04');
    expect(saved.billPayments[0].previousNextDueAt).toBeNull();
    expect(settlementOf(saved.bills[0], saved.billPayments)).toBeDefined();
  });

  it('leaves recurring bill payments unchanged when the bill is edited', async () => {
    const { store, bill } = await setup('monthly');
    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, bill, bill.amountCents, '', '2026-12-30'));
    const before = await store.exportSnapshot();
    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, bill.id, changes(before.bills[0], { nextDueAt: '2027-02-15' })));
    const after = await store.exportSnapshot();
    expect(after.bills[0].nextDueAt).toBe('2027-02-15');
    expect(after.billPayments).toEqual(before.billPayments);
    const legacy = after.billPayments.map((p) => ({ ...p, dueDate: null }));
    expect(settlementOf(after.bills[0], legacy)).toBeUndefined();
    expect(await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, after.bills[0], bill.amountCents, '', '2027-02-15'))).not.toBeNull();

    const current = (await store.get('bills', bill.id))!;
    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, bill.id, changes(current, { nextDueAt: '2026-12-30' })));
    const duplicate = (await store.get('bills', bill.id))!;
    expect(await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, duplicate, bill.amountCents, '', '2027-02-15'))).toBeNull();
  });

  it('updates unpaid one-time bills without changing payment history', async () => {
    const { store, bill } = await setup();
    await store.transact(['bills', 'billPayments'], (tx) =>
      editBill(tx, bill.id, changes(bill, { nextDueAt: '2027-01-10' })));
    const saved = await store.exportSnapshot();
    expect(saved.bills[0].nextDueAt).toBe('2027-01-10');
    expect(saved.billPayments).toEqual([]);
    expect(settlementOf(saved.bills[0], saved.billPayments)).toBeUndefined();
  });
});
