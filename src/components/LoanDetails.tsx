import React, { useMemo } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { Asset } from '../types/models';
import { formatCurrency, formatShortDate, parseIsoDate } from '../lib/dates';
import { amortizationCsv, isLoan, loanState, summarizeLoan, type LoanBill } from '../lib/loans';
import { triggerDownload } from '../lib/ics';
import { useNavigation } from '../lib/navigation';

function monthLabel(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export const LoanDetails: React.FC<{ bill: LoanBill }> = ({ bill }) => {
  const { billPayments, assets } = useHomebase();
  const summary = useMemo(() => summarizeLoan(bill, billPayments), [bill, billPayments]);
  const loan = bill.loan;
  const asset = bill.assetId ? assets.find((a) => a.id === bill.assetId && !a.deletedAt) : undefined;
  const estimated = summary.rows.some((r) => r.status === 'estimated');

  return (
    <div className="loan-detail">
      <dl className="loan-summary">
        <div><dt>Remaining balance</dt><dd className="num loan-balance">{formatCurrency(summary.balanceCents)}</dd></div>
        <div><dt>Payoff date</dt><dd className="num">{summary.payoffDate ? formatShortDate(summary.payoffDate) : 'Not projected'}</dd></div>
        <div><dt>Principal paid to date</dt><dd className="num">{formatCurrency(summary.principalPaidCents)}</dd></div>
        <div><dt>Interest paid to date</dt><dd className="num">{formatCurrency(summary.interestPaidCents)}</dd></div>
        <div><dt>Interest paid this year</dt><dd className="num">{formatCurrency(summary.interestThisYearCents)}</dd></div>
      </dl>
      <div className="list-row-meta loan-terms">
        {loan.lender && <span>{loan.lender}</span>}
        <span className="num">{formatCurrency(loan.principalCents)} at {loan.apr}%</span>
        <span className="num">{loan.termMonths} {loan.termMonths === 1 ? 'month' : 'months'}</span>
        {loan.extraPrincipalCents > 0 && <span className="num">{formatCurrency(loan.extraPrincipalCents)} extra principal per payment</span>}
      </div>
      {asset && <p className="loan-note">Linked asset (reference only): {asset.name}</p>}
      {bill.notes && <p className="loan-note">{bill.notes}</p>}
      {estimated && loan.balanceAsOf && (
        <p className="loan-note">
          Includes estimated payments before {formatShortDate(loan.balanceAsOf)}, based on the original terms.
        </p>
      )}
      <Amortization bill={bill} rows={summary.rows} />
    </div>
  );
};

const Amortization: React.FC<{
  bill: LoanBill;
  rows: ReturnType<typeof summarizeLoan>['rows'];
}> = ({ bill, rows }) => (
  <details className="loan-disclosure">
    <summary>Amortization schedule</summary>
    <div className="loan-schedule-head">
      <button type="button" className="btn btn-sm"
        onClick={() => triggerDownload('homebase-amortization-' + bill.id + '.csv', amortizationCsv(rows), 'text/csv;charset=utf-8')}>
        Export CSV
      </button>
    </div>
    <div className="table-wrap loan-table-wrap" tabIndex={0} role="region" aria-label="Amortization schedule">
      <table className="data-table loan-table">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col" className="align-right">Payment</th>
            <th scope="col" className="align-right">Principal</th>
            <th scope="col" className="align-right">Interest</th>
            <th scope="col" className="align-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.status + '-' + row.date + '-' + i}>
              <td className="num">
                {monthLabel(row.date)}
                {row.status !== 'projected' && (
                  <span className="loan-row-status">{row.status === 'paid' ? 'Paid' : 'Estimated'}</span>
                )}
              </td>
              <td className="num align-right">{formatCurrency(row.paymentCents)}</td>
              <td className="num align-right">{formatCurrency(row.principalCents)}</td>
              <td className="num align-right">{formatCurrency(row.interestCents)}</td>
              <td className="num align-right">{formatCurrency(row.balanceCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
);

export const LinkedBills: React.FC<{ asset: Asset; bookValueCents: number }> = ({ asset, bookValueCents }) => {
  const { bills, billPayments } = useHomebase();
  const { openSource } = useNavigation();
  const linked = bills.filter((b) => !b.deletedAt && b.assetId === asset.id);
  if (linked.length === 0) return null;
  const totalLoans = linked.reduce((sum, b) => sum + (isLoan(b) ? loanState(b, billPayments).balanceCents : 0), 0);
  const loanCount = linked.filter(isLoan).length;

  return (
    <div className="linked-bills">
      <div className="linked-bills-title">Linked bills <span className="muted">(reference only)</span></div>
      {linked.map((b) => {
        if (!isLoan(b)) {
          return (
            <div key={b.id}>
              <button type="button" className="text-link"
                onClick={() => openSource({ section: 'bills', kind: 'bill', id: b.id })}>
                {b.payee} <span className="num">{formatCurrency(b.amountCents)}</span>
              </button>
            </div>
          );
        }
        const { balanceCents } = loanState(b, billPayments);
        return (
          <div key={b.id}>
            <button type="button" className="text-link"
              onClick={() => openSource({ section: 'bills', kind: 'bill', id: b.id })}>
              <span>{b.payee}</span>
              <span className="num">{balanceCents === 0 ? 'Paid off' : 'Balance ' + formatCurrency(balanceCents)}</span>
              {loanCount === 1 && <span className="num">Equity {formatCurrency(bookValueCents - balanceCents)}</span>}
            </button>
          </div>
        );
      })}
      {loanCount > 1 && (
        <div className="num">Equity {formatCurrency(bookValueCents - totalLoans)}, after all linked loans</div>
      )}
    </div>
  );
};
