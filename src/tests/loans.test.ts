import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bill, LoanTerms } from '../types/models';
import { createBaseRecord, IndexedDbDataStore } from '../store/dataStore';
import { parseSnapshot } from '../store/migrations';
import {
  amortizationCsv, calculatedPayment, dueAmount, isLoan, loanState,
  scheduledInstallment, splitLoanPayment, summarizeLoan, type LoanBill,
} from '../lib/loans';
import { editBill, isClosedBill, payBill, undoActivity, type BillChanges } from '../lib/activity';
import { buildCalendarEntries } from '../lib/calendar';
import { computeDepreciation } from '../lib/depreciation';
import { deletionEntities, deleteWithHistory, restoreDeletion } from '../lib/restock';
import { fallbackData, memoryStore, memoryStorage, sample } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

function terms(overrides: Partial<LoanTerms> = {}): LoanTerms {
  const base: LoanTerms = {
    lender: '',
    principalCents: 1_000_000,
    apr: 6,
    termMonths: 12,
    firstPaymentDate: '2027-01-31',
    monthlyPaymentCents: 0,
    paymentOverridden: false,
    extraPrincipalCents: 0,
    balanceOverrideCents: null,
    balanceAsOf: null,
    startSequence: 0,
    overrideSequence: 0,
    ...overrides,
  };
  if (!overrides.monthlyPaymentCents) {
    base.monthlyPaymentCents = calculatedPayment(base.principalCents, base.apr, base.termMonths);
  }
  return base;
}

function makeLoan(overrides: Partial<LoanTerms> = {}, householdId: string = crypto.randomUUID()): LoanBill {
  const loan = terms(overrides);
  return {
    ...createBaseRecord(householdId),
    payee: 'Test loan',
    amountCents: loan.monthlyPaymentCents + loan.extraPrincipalCents,
    dueDay: Number(loan.firstPaymentDate.slice(8, 10)),
    recurrence: 'monthly',
    nextDueAt: loan.firstPaymentDate,
    autopay: false,
    category: 'Other',
    notes: '',
    type: 'loan',
    loan,
    assetId: null,
  };
}

async function setup(overrides: Partial<LoanTerms> = {}, link = false) {
  const demo = sample();
  const loan = makeLoan(overrides, demo.household.id);
  const car = demo.assets.find((a) => a.category === 'Vehicles')!;
  if (link) loan.assetId = car.id;
  demo.bills = [loan];
  demo.billPayments = [];
  const { store } = await memoryStore(demo);
  return { store, loan, car, demo };
}

function changes(bill: Bill, patch: Partial<Bill> = {}): BillChanges {
  const { id: _id, householdId: _h, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = bill;
  return { ...rest, ...patch };
}

describe('loan amortization', () => {
  it('calculates standard fixed-rate monthly payments', () => {
    // $10,000 at 6% for 12 months.
    expect(calculatedPayment(1_000_000, 6, 12)).toBe(86066);
    expect(calculatedPayment(30_000_000, 6, 360)).toBe(179865);
    const loan = makeLoan();
    const s = summarizeLoan(loan, [], '2027-01-01');
    expect(s.rows).toHaveLength(12);
    expect(s.rows[0]).toMatchObject({
      date: '2027-01-31', paymentCents: 86066, interestCents: 5000,
      principalCents: 81066, balanceCents: 918934,
    });
    expect(s.rows[1].date).toBe('2027-02-28');
    expect(s.rows[2].date).toBe('2027-03-31');
    expect(s.payoffDate).toBe('2027-12-31');
    expect(s.rows.reduce((sum, r) => sum + r.principalCents, 0)).toBe(1_000_000);
    expect(s.rows[11].balanceCents).toBe(0);
    for (const r of s.rows) {
      expect(r.principalCents + r.interestCents).toBe(r.paymentCents);
      expect(Number.isInteger(r.paymentCents)).toBe(true);
    }
  });

  it('handles 0% APR and rounds the final payment to cents', () => {
    const loan = makeLoan({ principalCents: 10000, apr: 0, termMonths: 3 });
    expect(loan.loan.monthlyPaymentCents).toBe(3333);
    const s = summarizeLoan(loan);
    expect(s.rows.map((r) => r.paymentCents)).toEqual([3333, 3333, 3334]);
    expect(s.rows.every((r) => r.interestCents === 0)).toBe(true);
    expect(s.rows[2].balanceCents).toBe(0);

    const roundedUp = makeLoan({ principalCents: 10001, apr: 0, termMonths: 6 });
    const up = summarizeLoan(roundedUp);
    expect(up.rows.reduce((sum, r) => sum + r.paymentCents, 0)).toBe(10001);
    expect(up.rows.at(-1)!.balanceCents).toBe(0);
  });

  it('adds extra principal and shortens the loan', () => {
    const standard = summarizeLoan(makeLoan());
    const extra = summarizeLoan(makeLoan({ extraPrincipalCents: 100000 }));
    expect(extra.rows[0].paymentCents).toBe(186066);
    expect(extra.rows[0].principalCents).toBe(181066);
    expect(extra.rows.length).toBeLessThan(standard.rows.length);
    expect(extra.rows.reduce((a, r) => a + r.interestCents, 0))
      .toBeLessThan(standard.rows.reduce((a, r) => a + r.interestCents, 0));
    expect(extra.rows.at(-1)!.balanceCents).toBe(0);
  });

  it('uses an overridden monthly payment', () => {
    const loan = makeLoan({ monthlyPaymentCents: 90000, paymentOverridden: true });
    const s = summarizeLoan(loan);
    expect(s.rows[0].paymentCents).toBe(90000);
    expect(s.rows.at(-1)!.balanceCents).toBe(0);
  });

  it('starts from a balance override after its as-of date', () => {
    const loan = makeLoan({ balanceOverrideCents: 500000, balanceAsOf: '2027-03-31' });
    loan.nextDueAt = '2027-04-30';
    const s = summarizeLoan(loan, [], '2027-04-01');
    expect(s.balanceCents).toBe(500000);
    expect(s.remaining[0]).toMatchObject({ date: '2027-04-30', interestCents: 2500 });
    expect(s.rows.filter((r) => r.status === 'estimated')).toHaveLength(3);
    expect(s.interestThisYearCents).toBe(s.rows.filter((r) => r.status === 'estimated')
      .reduce((a, r) => a + r.interestCents, 0));
    expect(s.remaining.at(-1)!.balanceCents).toBe(0);
  });

  it('applies payment differences to principal and rejects amounts above payoff', () => {
    const loan = terms();
    expect(splitLoanPayment(loan, 1_000_000, loan.firstPaymentDate, 96066))
      .toEqual({ interestCents: 5000, principalCents: 91066, balanceCents: 908934 });
    expect(splitLoanPayment(loan, 1_000_000, loan.firstPaymentDate, 76066))
      .toEqual({ interestCents: 5000, principalCents: 71066, balanceCents: 928934 });
    expect(() => splitLoanPayment(loan, 1000, loan.firstPaymentDate, 2000)).toThrow();
    expect(() => splitLoanPayment(loan, 1000, loan.firstPaymentDate, 0)).toThrow();
  });

  it('exports the amortization schedule as CSV', () => {
    const csv = amortizationCsv(summarizeLoan(makeLoan()).rows);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]).toBe('Month,Due date,Payment (USD),Principal (USD),Interest (USD),Balance (USD),Status');
    expect(lines[1]).toBe('2027-01,2027-01-31,860.66,810.66,50.00,9189.34,Projected');
  });
});

describe('recording and editing loans', () => {
  it('records a split, shows the loan on the calendar, and restores it on undo', async () => {
    const { store, loan } = await setup();
    const undo = await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, loan, 96066, '', '2027-01-31'));
    let state = await store.exportSnapshot();
    expect(state.billPayments[0].loanSplit).toEqual({
      interestCents: 5000, principalCents: 91066, balanceCents: 908934,
    });
    const saved = state.bills[0] as LoanBill;
    expect(saved.nextDueAt).toBe('2027-02-28');
    expect(summarizeLoan(saved, state.billPayments, '2027-02-01')).toMatchObject({
      balanceCents: 908934, principalPaidCents: 91066,
      interestPaidCents: 5000, interestThisYearCents: 5000,
    });
    expect(summarizeLoan(saved, state.billPayments, '2028-01-01').interestThisYearCents).toBe(0);
    expect(buildCalendarEntries(state, undefined, '2027-02-01')
      .filter((e) => e.kind === 'bill').map((e) => e.date)).toEqual(['2027-02-28']);

    await store.transact(['bills', 'billPayments'], (tx) => undoActivity(tx, undo!, '2027-02-01'));
    state = await store.exportSnapshot();
    expect(state.bills[0].nextDueAt).toBe(loan.loan.firstPaymentDate);
    expect(loanState(state.bills[0] as LoanBill, state.billPayments).balanceCents).toBe(1_000_000);
    expect(state.billPayments[0].deletedAt).not.toBeNull();
  });

  it('pays off with the exact final amount and stops all future due dates', async () => {
    const { store, loan } = await setup({ principalCents: 10000, apr: 0, termMonths: 2 });
    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, loan, 6000, '', '2027-01-31'));
    const second = (await store.get('bills', loan.id))!;
    let state = await store.exportSnapshot();
    expect(dueAmount(second, state.billPayments)).toBe(4000);
    // One installment remains, so the calendar must not project later months.
    const projected = buildCalendarEntries(state, { start: '2027-01-01', end: '2027-12-31' }, '2027-02-01')
      .filter((e) => e.kind === 'bill' && e.status !== 'paid');
    expect(projected.map((e) => e.date)).toEqual(['2027-02-28']);

    const undo = await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, second, undefined, '', '2027-02-28'));
    state = await store.exportSnapshot();
    expect(isClosedBill(state.bills[0], state.billPayments)).toBe(true);
    expect(buildCalendarEntries(state, { start: '2027-01-01', end: '2027-12-31' }, '2027-02-28')
      .filter((e) => e.kind === 'bill' && e.status !== 'paid')).toEqual([]);
    const closed = state.bills[0];
    expect(await store.transact(['bills', 'billPayments'], (tx) =>
      payBill(tx, closed, undefined, '', '2027-03-01'))).toBeNull();

    await store.transact(['bills', 'billPayments'], (tx) => undoActivity(tx, undo!, '2027-02-28'));
    state = await store.exportSnapshot();
    expect(isClosedBill(state.bills[0], state.billPayments)).toBe(false);
    expect(state.bills[0].nextDueAt).toBe('2027-02-28');
  });

  it('sets and applies a starting balance when an existing loan is added or corrected', async () => {
    const { store, loan } = await setup();
    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, loan, undefined, '', '2027-01-31'));
    const updated = await store.transact(['bills', 'billPayments', 'assets'], (tx) =>
      editBill(tx, loan.id, changes(loan, {
        loan: { ...loan.loan, balanceOverrideCents: 400000, balanceAsOf: '2027-02-28' },
      })));
    let state = await store.exportSnapshot();
    expect(updated.nextDueAt).toBe('2027-03-31');
    expect(loanState(updated as LoanBill, state.billPayments).balanceCents).toBe(400000);

    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, updated, undefined, '', '2027-03-31'));
    state = await store.exportSnapshot();
    const current = state.bills[0] as LoanBill;
    expect(loanState(current, state.billPayments).balanceCents)
      .toBe(400000 - (loan.loan.monthlyPaymentCents - 2000));

    // Editing an unrelated field keeps the recorded progress.
    const renamed = await store.transact(['bills', 'billPayments', 'assets'], (tx) =>
      editBill(tx, loan.id, changes(current, { notes: 'Keep this' })));
    state = await store.exportSnapshot();
    expect(renamed.nextDueAt).toBe('2027-04-30');
    expect(loanState(renamed as LoanBill, state.billPayments).balanceCents)
      .toBe(loanState(current, state.billPayments).balanceCents);
    expect(parseSnapshot(state)).toEqual(state);
  });

  it('converts a regular bill without counting its previous regular payments as loan payments', async () => {
    const demo = sample();
    const regular = demo.bills[0];
    demo.bills = [regular];
    const { store } = await memoryStore(demo);
    const before = await store.exportSnapshot();
    const loan = makeLoan({ firstPaymentDate: '2028-01-15' }).loan;
    const converted = await store.transact(['bills', 'billPayments', 'assets'], (tx) =>
      editBill(tx, regular.id, changes(regular, { type: 'loan', loan })));
    const state = await store.exportSnapshot();
    expect(isLoan(converted)).toBe(true);
    expect(converted.nextDueAt).toBe('2028-01-15');
    expect(loanState(converted as LoanBill, state.billPayments).balanceCents).toBe(1_000_000);
    expect(state.billPayments).toEqual(before.billPayments);
  });

  it('treats a zero starting balance as paid off', () => {
    const loan = makeLoan({ balanceOverrideCents: 0, balanceAsOf: '2027-03-31' });
    expect(isClosedBill(loan, [])).toBe(true);
    expect(summarizeLoan(loan).remaining).toEqual([]);
  });
});

describe('loan migrations and asset references', () => {
  it.each([1, 2, 3] as const)('imports version-%i bills as regular bills', async (version) => {
    const demo = sample();
    const raw: any = structuredClone(demo);
    raw.version = version;
    if (version === 1) {
      delete raw.completions;
      delete raw.billPayments;
      delete raw.choreAssignees;
    }
    for (const bill of raw.bills) {
      delete bill.type;
      delete bill.loan;
      delete bill.assetId;
    }
    const result = parseSnapshot(raw);
    expect(result.version).toBe(5);
    expect(result.bills).toHaveLength(demo.bills.length);
    for (const bill of result.bills) {
      expect(bill).toMatchObject({ type: 'regular', loan: null, assetId: null });
    }
    const memory = memoryStorage();
    memory.storage.setItem('homebase_fallback_v1', JSON.stringify(fallbackData(raw)));
    const exported = await new IndexedDbDataStore().exportSnapshot();
    expect(exported.version).toBe(5);
    expect(exported.bills.every((b) => b.type === 'regular' && b.loan === null)).toBe(true);
  });

  it('preserves a new loan through backup export and import', async () => {
    const { store, loan, car } = await setup({}, true);
    const exported = await store.exportSnapshot();
    await store.importSnapshot(exported);
    const restored = await store.get('bills', loan.id);
    expect(restored).toMatchObject({ type: 'loan', assetId: car.id, loan: loan.loan });
    const bad: any = structuredClone(exported);
    bad.bills[0].loan.termMonths = 0;
    expect(() => parseSnapshot(bad)).toThrow('Invalid Homebase backup file');
  });

  it('keeps asset accounting unchanged and clears links when the asset is deleted', async () => {
    const { store, loan, car } = await setup({}, true);
    const before = await store.get('assets', car.id);
    await store.transact(['bills', 'billPayments'], (tx) => payBill(tx, loan, undefined, '', '2027-01-31'));
    expect(await store.get('assets', car.id)).toEqual(before);
    expect(computeDepreciation((await store.get('assets', car.id))!, '2027-01-31'))
      .toEqual(computeDepreciation(car, '2027-01-31'));

    const entities = deletionEntities('assets');
    const deletion = await store.transact(entities, (tx) => deleteWithHistory(tx, 'assets', car.id));
    expect(await store.get('bills', loan.id)).toMatchObject({ assetId: null, deletedAt: null });

    await store.transact(['assets', 'bills'], (tx) => restoreDeletion(tx, deletion!, '2027-02-01'));
    expect((await store.get('bills', loan.id))!.assetId).toBe(car.id);

    await store.softDelete('assets', car.id);
    expect(await store.get('bills', loan.id)).toMatchObject({ assetId: null, deletedAt: null });

    // A stale edit form cannot restore a link to a deleted asset.
    const current = (await store.get('bills', loan.id))!;
    const edited = await store.transact(['bills', 'billPayments', 'assets'], (tx) =>
      editBill(tx, loan.id, changes(current, { assetId: car.id, notes: 'Edited' })));
    expect(edited.assetId).toBeNull();
  });

  it('adds a labeled sample auto loan linked to the sample car', () => {
    const demo = sample();
    const bill = demo.bills.find((b) => b.payee === 'Sample: SUV auto loan')!;
    expect(isLoan(bill)).toBe(true);
    expect(demo.assets.find((a) => a.id === bill.assetId)?.name).toBe('Sample: Family SUV');
    expect(isLoan(bill) && summarizeLoan(bill).balanceCents).toBeGreaterThan(0);
    expect(scheduledInstallment((bill as LoanBill).loan, 100, bill.nextDueAt).balanceCents).toBe(0);
  });
});
