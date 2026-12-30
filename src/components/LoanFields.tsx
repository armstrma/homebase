import React from 'react';
import type { Bill, BillPayment, LoanTerms } from '../types/models';
import { formatCurrency, todayIso } from '../lib/dates';
import {
  calculatedPayment, initialLoanDue, isLoan, loanState, monthlyInterest, summarizeLoan,
} from '../lib/loans';

export interface LoanFormState {
  lender: string;
  principal: string;
  apr: string;
  term: string;
  first: string;
  override: string | null;
  extra: string;
  balance: string;
  asOf: string;
}

const decimal = (cents: number) => (cents / 100).toFixed(2);

export function newLoanForm(): LoanFormState {
  return {
    lender: '', principal: '', apr: '', term: '', first: todayIso(),
    override: null, extra: '', balance: '', asOf: '',
  };
}

export function loanFormOf(bill: Bill): LoanFormState {
  if (!isLoan(bill)) return { ...newLoanForm(), first: bill.nextDueAt };
  const l = bill.loan;
  return {
    lender: l.lender,
    principal: decimal(l.principalCents),
    apr: String(l.apr),
    term: String(l.termMonths),
    first: l.firstPaymentDate,
    override: l.paymentOverridden ? decimal(l.monthlyPaymentCents) : null,
    extra: l.extraPrincipalCents ? decimal(l.extraPrincipalCents) : '',
    balance: l.balanceOverrideCents === null ? '' : decimal(l.balanceOverrideCents),
    asOf: l.balanceAsOf ?? '',
  };
}

const cents = (v: string) => v.trim() === '' ? NaN : Math.round(Number(v) * 100);

function formCalculated(f: LoanFormState): number {
  return calculatedPayment(cents(f.principal), f.apr.trim() === '' ? NaN : Number(f.apr), Number(f.term));
}

export type LoanResult =
  | { ok: true; loan: LoanTerms }
  | { ok: false; error: string; field: string };

export function readLoanForm(f: LoanFormState, editing: Bill | null, payments: BillPayment[]): LoanResult {
  const fail = (field: string, error: string): LoanResult => ({ ok: false, field, error });
  const principalCents = cents(f.principal);
  const apr = f.apr.trim() === '' ? NaN : Number(f.apr);
  const termMonths = Number(f.term);
  const extraPrincipalCents = f.extra.trim() === '' ? 0 : cents(f.extra);
  if (!Number.isSafeInteger(principalCents) || principalCents <= 0 || principalCents > 100_000_000_000) {
    return fail('loan-principal', 'Enter an original principal greater than zero.');
  }
  if (!Number.isFinite(apr) || apr < 0 || apr > 1000) {
    return fail('loan-apr', 'Enter an APR from 0 to 1000%.');
  }
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 1200) {
    return fail('loan-term', 'Enter a whole number of months from 1 to 1200.');
  }
  if (!f.first) return fail('loan-first', 'Enter the first payment date.');
  if (!Number.isSafeInteger(extraPrincipalCents) || extraPrincipalCents < 0 || extraPrincipalCents > 100_000_000_000) {
    return fail('loan-extra', 'Enter zero or a positive amount for extra principal.');
  }
  const paymentOverridden = f.override !== null;
  const monthlyPaymentCents = paymentOverridden ? cents(f.override!) : formCalculated(f);
  if (!Number.isSafeInteger(monthlyPaymentCents) || monthlyPaymentCents <= 0 || monthlyPaymentCents > 100_000_000_000) {
    return fail('loan-payment', 'Enter a monthly payment greater than zero.');
  }
  const hasBalance = f.balance.trim() !== '';
  const balanceOverrideCents = hasBalance ? cents(f.balance) : null;
  if (hasBalance && (!Number.isSafeInteger(balanceOverrideCents) || balanceOverrideCents! < 0 ||
      balanceOverrideCents! > 100_000_000_000)) {
    return fail('loan-balance', 'Enter zero or a positive current balance.');
  }
  if (!hasBalance && f.asOf) {
    return fail('loan-balance', 'Enter the current balance for this date, or clear the date.');
  }
  if (hasBalance && !f.asOf) {
    return fail('loan-asof', 'Enter the date of the current balance.');
  }

  const before = editing && isLoan(editing) ? editing.loan : null;
  const maxSequence = editing
    ? payments.filter((p) => p.billId === editing.id).reduce((m, p) => Math.max(m, p.sequence), 0)
    : 0;
  const sameOverride = before &&
    before.balanceOverrideCents === balanceOverrideCents &&
    before.balanceAsOf === (hasBalance ? f.asOf : null);
  const startSequence = before ? before.startSequence : maxSequence;
  const loan: LoanTerms = {
    lender: f.lender.trim(),
    principalCents,
    apr,
    termMonths,
    firstPaymentDate: f.first,
    monthlyPaymentCents,
    paymentOverridden,
    extraPrincipalCents,
    balanceOverrideCents,
    balanceAsOf: hasBalance ? f.asOf : null,
    startSequence,
    overrideSequence: sameOverride ? before.overrideSequence : hasBalance ? maxSequence : 0,
  };
  const now = new Date().toISOString();
  const candidate: Bill & { type: 'loan'; loan: LoanTerms } = {
    id: editing?.id ?? '',
    householdId: editing?.householdId ?? '',
    createdAt: now, updatedAt: now, deletedAt: null,
    payee: '', amountCents: monthlyPaymentCents + extraPrincipalCents,
    dueDay: Number(f.first.slice(8, 10)), recurrence: 'monthly',
    nextDueAt: sameOverride && editing ? editing.nextDueAt : initialLoanDue(loan),
    autopay: false, category: 'Other', notes: '', type: 'loan', loan,
  };
  const state = loanState(candidate, payments);
  if (state.balanceCents > 0) {
    const interest = monthlyInterest(state.balanceCents, apr);
    if (monthlyPaymentCents + extraPrincipalCents <= interest) {
      return fail('loan-payment', 'The monthly payment must be more than the monthly interest of ' + formatCurrency(interest) + '.');
    }
    const summary = summarizeLoan(candidate, payments);
    if (!summary.payoffDate) {
      return fail('loan-payment', 'This payment does not pay off the loan within 100 years. Increase the monthly payment.');
    }
  }
  return { ok: true, loan };
}

export const LoanFields: React.FC<{
  value: LoanFormState;
  onChange: (value: LoanFormState) => void;
  error: { field: string; error: string } | null;
}> = ({ value: f, onChange, error }) => {
  const set = (patch: Partial<LoanFormState>) => onChange({ ...f, ...patch });
  const calculated = formCalculated(f);
  const payment = f.override ?? (calculated > 0 ? decimal(calculated) : '');
  const errorFor = (...ids: string[]) => error && ids.includes(error.field)
    ? <p className="form-error" id="loan-error" role="alert">{error.error}</p>
    : null;
  const aria = (id: string) => ({
    'aria-invalid': error?.field === id ? true : undefined,
    'aria-describedby': error?.field === id ? 'loan-error' : undefined,
  });

  return (
    <div className="form-grid">
      <div className="field">
        <label htmlFor="loan-lender">Lender (optional)</label>
        <input id="loan-lender" className="input" value={f.lender}
          onChange={(e) => set({ lender: e.target.value })} />
      </div>
      <div className="form-grid form-grid-2">
        <div className="field">
          <label htmlFor="loan-principal">Original principal (USD)</label>
          <input id="loan-principal" type="number" step="0.01" min="0.01" required
            className="input num" value={f.principal} {...aria('loan-principal')}
            onChange={(e) => set({ principal: e.target.value })} />
          {errorFor('loan-principal')}
        </div>
        <div className="field">
          <label htmlFor="loan-apr">APR (%)</label>
          <input id="loan-apr" type="number" step="any" min="0" max="1000" required
            className="input num" value={f.apr} {...aria('loan-apr')}
            onChange={(e) => set({ apr: e.target.value })} />
          {errorFor('loan-apr')}
        </div>
        <div className="field">
          <label htmlFor="loan-term">Term (months)</label>
          <input id="loan-term" type="number" step="1" min="1" max="1200" required
            className="input num" value={f.term} {...aria('loan-term')}
            onChange={(e) => set({ term: e.target.value })} />
          {errorFor('loan-term')}
        </div>
        <div className="field">
          <label htmlFor="loan-first">First payment date</label>
          <input id="loan-first" type="date" required className="input"
            value={f.first} {...aria('loan-first')}
            onChange={(e) => set({ first: e.target.value })} />
          {errorFor('loan-first')}
        </div>
        <div className="field">
          <label htmlFor="loan-payment">Monthly payment (USD)</label>
          <input id="loan-payment" type="number" step="0.01" min="0.01" required
            className="input num" value={payment} {...aria('loan-payment')}
            onChange={(e) => set({ override: e.target.value })} />
          {f.override !== null && calculated > 0 && (
            <div className="loan-hint">
              <span className="num">Calculated {formatCurrency(calculated)}</span>
              <button type="button" className="text-link" onClick={() => set({ override: null })}>
                Use calculated payment
              </button>
            </div>
          )}
          {errorFor('loan-payment')}
        </div>
        <div className="field">
          <label htmlFor="loan-extra">Extra principal per payment (optional)</label>
          <input id="loan-extra" type="number" step="0.01" min="0" 
            className="input num" value={f.extra} placeholder="0.00" {...aria('loan-extra')}
            onChange={(e) => set({ extra: e.target.value })} />
          {errorFor('loan-extra')}
        </div>
      </div>
      <details className="loan-disclosure" open={Boolean(f.balance || f.asOf) || undefined}>
        <summary>Current balance for an existing loan (optional)</summary>
        <div className="form-grid form-grid-2 loan-disclosure-body">
          <div className="field">
            <label htmlFor="loan-balance">Current balance (USD)</label>
            <input id="loan-balance" type="number" step="0.01" min="0"
              className="input num" value={f.balance} {...aria('loan-balance')}
              onChange={(e) => {
                const balance = e.target.value;
                set({ balance, asOf: balance.trim() === '' ? '' : f.asOf || todayIso() });
              }} />
            {errorFor('loan-balance')}
          </div>
          <div className="field">
            <label htmlFor="loan-asof">Balance as of</label>
            <input id="loan-asof" type="date" className="input" value={f.asOf} {...aria('loan-asof')}
              onChange={(e) => set({ asOf: e.target.value })} />
            {errorFor('loan-asof')}
          </div>
          <p className="loan-note loan-span">
            Enter the principal remaining after any payment on that date. The next payment due is the following installment.
          </p>
        </div>
      </details>
      {!f.balance && f.first && f.first < todayIso() && (
        <p className="loan-note">If earlier payments were made, enter the current balance above. Otherwise this loan starts at its first payment date.</p>
      )}
    </div>
  );
};
