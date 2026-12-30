import type { Bill, BillPayment, LoanSplit, LoanTerms } from '../types/models';
import { addMonthsClamped, todayIso } from './dates';

export interface AmortizationRow extends LoanSplit {
  date: string;
  paymentCents: number;
  status: 'estimated' | 'paid' | 'projected';
}

export type LoanBill = Bill & { type: 'loan'; loan: LoanTerms };

export function isLoan(bill: Bill): bill is LoanBill {
  return bill.type === 'loan' && Boolean(bill.loan);
}

const MAX_MONTHS = 1200;
const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

export function calculatedPayment(principalCents: number, apr: number, termMonths: number): number {
  if (!(principalCents > 0) || !(termMonths > 0) || !Number.isFinite(apr) || apr < 0) return 0;
  if (apr === 0) return Math.round(principalCents / termMonths);
  const rate = apr / 1200;
  return Math.round((principalCents * rate) / -Math.expm1(-termMonths * Math.log1p(rate)));
}

export function loanDate(loan: Pick<LoanTerms, 'firstPaymentDate'>, index: number): string {
  return addMonthsClamped(loan.firstPaymentDate, index, Number(loan.firstPaymentDate.slice(8, 10)));
}

/** First monthly installment on or after the given date. */
export function loanDateFrom(loan: Pick<LoanTerms, 'firstPaymentDate'>, date: string): string {
  let index = Math.max(0, monthIndex(date) - monthIndex(loan.firstPaymentDate));
  let candidate = loanDate(loan, index);
  if (candidate < date) candidate = loanDate(loan, ++index);
  return candidate;
}

export function nextLoanDate(loan: Pick<LoanTerms, 'firstPaymentDate'>, date: string): string {
  let index = Math.max(0, monthIndex(date) - monthIndex(loan.firstPaymentDate));
  let candidate = loanDate(loan, index);
  if (candidate <= date) candidate = loanDate(loan, ++index);
  return candidate;
}

export function initialLoanDue(loan: LoanTerms): string {
  if (loan.balanceOverrideCents !== null && loan.balanceAsOf) {
    return nextLoanDate(loan, loan.balanceAsOf);
  }
  return loan.firstPaymentDate;
}

export function monthlyInterest(balanceCents: number, apr: number): number {
  return balanceCents <= 0 ? 0 : Math.round((balanceCents * apr) / 1200);
}

function sortedPayments(bill: Bill, payments: BillPayment[]): BillPayment[] {
  return payments
    .filter((p) => p.billId === bill.id && !p.deletedAt)
    .sort((a, b) => a.sequence - b.sequence);
}

export function loanPayments(bill: LoanBill, payments: BillPayment[]): BillPayment[] {
  return sortedPayments(bill, payments).filter((p) => p.loanSplit && p.sequence > bill.loan.startSequence);
}

export function loanState(bill: LoanBill, payments: BillPayment[] = []): {
  balanceCents: number;
  lastPayment: BillPayment | undefined;
} {
  const loan = bill.loan;
  const overridden = loan.balanceOverrideCents !== null && loan.balanceAsOf !== null;
  let balanceCents = overridden ? loan.balanceOverrideCents! : loan.principalCents;
  const threshold = overridden ? Math.max(loan.startSequence, loan.overrideSequence) : loan.startSequence;
  let lastPayment: BillPayment | undefined;
  for (const p of loanPayments(bill, payments)) {
    if (p.sequence <= threshold) continue;
    balanceCents = Math.max(0, balanceCents - p.loanSplit!.principalCents);
    lastPayment = p;
  }
  return { balanceCents, lastPayment };
}

export function scheduledInstallment(
  loan: LoanTerms,
  balanceCents: number,
  date: string
): Omit<AmortizationRow, 'status'> {
  const interestCents = monthlyInterest(balanceCents, loan.apr);
  const payoff = balanceCents + interestCents;
  let paymentCents = loan.monthlyPaymentCents + loan.extraPrincipalCents;
  const index = monthIndex(date) - monthIndex(loan.firstPaymentDate);

  // Settle a small rounding remainder on the last month of the original term.
  if (!loan.paymentOverridden && index === loan.termMonths - 1) {
    const remainder = payoff - paymentCents;
    if (remainder > 0 && remainder <= Math.max(2, loan.termMonths)) paymentCents = payoff;
  }
  paymentCents = Math.min(paymentCents, payoff);
  const principalCents = paymentCents - interestCents;
  return {
    date,
    paymentCents,
    principalCents,
    interestCents,
    balanceCents: balanceCents - principalCents,
  };
}

/** The interest stays as scheduled; any difference in the amount paid changes principal. */
export function splitLoanPayment(
  loan: LoanTerms,
  balanceCents: number,
  date: string,
  amountCents: number
): LoanSplit {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('Enter a payment greater than zero.');
  }
  const scheduled = scheduledInstallment(loan, balanceCents, date);
  const payoff = balanceCents + scheduled.interestCents;
  if (amountCents > payoff) {
    throw new Error('The payment is more than the remaining balance plus interest.');
  }
  const principalCents = amountCents - scheduled.interestCents;
  return {
    interestCents: scheduled.interestCents,
    principalCents,
    balanceCents: balanceCents - principalCents,
  };
}

export interface LoanSummary {
  balanceCents: number;
  payoffDate: string | null;
  interestPaidCents: number;
  interestThisYearCents: number;
  principalPaidCents: number;
  rows: AmortizationRow[];
  remaining: AmortizationRow[];
}

export function summarizeLoan(
  bill: LoanBill,
  payments: BillPayment[] = [],
  today = todayIso()
): LoanSummary {
  const loan = bill.loan;
  const recorded = loanPayments(bill, payments);
  const rows: AmortizationRow[] = [];
  let interestPaidCents = 0;
  let interestThisYearCents = 0;
  let principalPaidCents = 0;
  const year = today.slice(0, 4);

  const addPaid = (row: AmortizationRow, paidAt: string) => {
    rows.push(row);
    interestPaidCents += row.interestCents;
    principalPaidCents += row.principalCents;
    if (paidAt.slice(0, 4) === year) interestThisYearCents += row.interestCents;
  };

  // Earlier installments on a loan already in progress are estimated from its original terms.
  if (loan.balanceOverrideCents !== null && loan.balanceAsOf) {
    const firstRecordedDue = recorded.find((p) => p.dueDate)?.dueDate ?? null;
    let balance = loan.principalCents;
    for (let i = 0; i < MAX_MONTHS && balance > 0; i++) {
      const date = loanDate(loan, i);
      if (date > loan.balanceAsOf) break;
      if (firstRecordedDue && date >= firstRecordedDue) break;
      const r = scheduledInstallment(loan, balance, date);
      if (r.principalCents <= 0 && r.balanceCents > 0) break;
      addPaid({ ...r, status: 'estimated' }, date);
      balance = r.balanceCents;
    }
  }

  for (const p of recorded) {
    addPaid({
      date: p.dueDate ?? p.paidAt,
      paymentCents: p.amountCents,
      status: 'paid',
      ...p.loanSplit!,
    }, p.paidAt);
  }

  let { balanceCents } = loanState(bill, payments);
  const remaining: AmortizationRow[] = [];
  let date = bill.nextDueAt;
  for (let i = 0; i < MAX_MONTHS && balanceCents > 0; i++) {
    const r = scheduledInstallment(loan, balanceCents, date);
    if (r.principalCents <= 0 && r.balanceCents > 0) break;
    remaining.push({ ...r, status: 'projected' });
    balanceCents = r.balanceCents;
    date = nextLoanDate(loan, date);
  }

  const paidOff = loanState(bill, payments);
  let payoffDate: string | null = null;
  if (paidOff.balanceCents === 0) {
    payoffDate = paidOff.lastPayment?.paidAt ?? loan.balanceAsOf ?? loan.firstPaymentDate;
  } else if (balanceCents === 0 && remaining.length > 0) {
    payoffDate = remaining[remaining.length - 1].date;
  }

  return {
    balanceCents: paidOff.balanceCents,
    payoffDate,
    interestPaidCents,
    interestThisYearCents,
    principalPaidCents,
    rows: [...rows, ...remaining],
    remaining,
  };
}

export function dueAmount(bill: Bill, payments: BillPayment[] = []): number {
  if (!isLoan(bill)) return bill.amountCents;
  const { balanceCents } = loanState(bill, payments);
  if (balanceCents === 0) return 0;
  return scheduledInstallment(bill.loan, balanceCents, bill.nextDueAt).paymentCents;
}

export function amortizationCsv(rows: AmortizationRow[]): string {
  const dollars = (cents: number) => (cents / 100).toFixed(2);
  const status = { estimated: 'Estimated', paid: 'Paid', projected: 'Projected' };
  return [
    'Month,Due date,Payment (USD),Principal (USD),Interest (USD),Balance (USD),Status',
    ...rows.map((r) => [
      r.date.slice(0, 7),
      r.date,
      dollars(r.paymentCents),
      dollars(r.principalCents),
      dollars(r.interestCents),
      dollars(r.balanceCents),
      status[r.status],
    ].join(',')),
  ].join('\r\n') + '\r\n';
}
