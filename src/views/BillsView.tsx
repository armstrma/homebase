import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { useFocusedRecord } from '../lib/navigation';
import { BILL_CATEGORIES, type Bill, type BillRecurrence } from '../types/models';
import {
  computeInitialBillDueDate,
  formatBillCadence,
  formatCurrency,
  formatWholeCurrency,
  formatRelativeDue,
  formatShortDate,
  parseDollarsToCents,
  todayIso,
} from '../lib/dates';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { isClosedBill, paymentsOf, settlementOf } from '../lib/activity';
import { dueAmount, initialLoanDue, isLoan, loanState, scheduledInstallment, splitLoanPayment } from '../lib/loans';
import { LoanFields, loanFormOf, newLoanForm, readLoanForm, type LoanFormState } from '../components/LoanFields';
import { LoanDetails } from '../components/LoanDetails';
import type { LoanTerms } from '../types/models';

export const BillsView: React.FC = () => {
  const { bills, billPayments, assets, saveRecord, updateBill, deleteRecord, markBillPaid } = useHomebase();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [payee, setPayee] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dueDay, setDueDay] = useState(1);
  const [recurrence, setRecurrence] = useState<BillRecurrence>('monthly');
  const [nextDueAt, setNextDueAt] = useState(todayIso());
  const [autopay, setAutopay] = useState(false);
  const [category, setCategory] = useState<string>(BILL_CATEGORIES[0]);
  const [notes, setNotes] = useState('');
  const [billType, setBillType] = useState<'regular' | 'loan'>('regular');
  const [loanForm, setLoanForm] = useState<LoanFormState>(newLoanForm);
  const [assetId, setAssetId] = useState('');
  const [loanError, setLoanError] = useState<{ field: string; error: string } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [payModalBill, setPayModalBill] = useState<Bill | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payNote, setPayNote] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...bills].sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)),
    [bills]
  );

  const activeBills = useMemo(
    () => sorted.filter((b) => !isClosedBill(b, billPayments)),
    [sorted, billPayments]
  );
  const paidBills = useMemo(
    () => sorted.filter((b) => isClosedBill(b, billPayments)),
    [sorted, billPayments]
  );

  const monthlyNormalizedCents = useMemo(
    () =>
      activeBills.reduce((sum, b) => {
        if (b.recurrence === 'monthly') return sum + b.amountCents;
        if (b.recurrence === 'quarterly') return sum + Math.round(b.amountCents / 3);
        if (b.recurrence === 'annual') return sum + Math.round(b.amountCents / 12);
        return sum;
      }, 0),
    [activeBills]
  );

  const annualRunRateCents = monthlyNormalizedCents * 12;
  const autopayCount = activeBills.filter((b) => b.autopay).length;

  const openNew = () => {
    setEditing(null);
    setPayee('');
    setAmountInput('');
    setDueDay(1);
    setRecurrence('monthly');
    setNextDueAt(computeInitialBillDueDate(1));
    setAutopay(false);
    setCategory(BILL_CATEGORIES[1]);
    setNotes('');
    setBillType('regular');
    setLoanForm(newLoanForm());
    setAssetId('');
    setLoanError(null);
    setModalOpen(true);
  };

  const openEdit = (bill: Bill) => {
    setEditing(bill);
    setPayee(bill.payee);
    setAmountInput((bill.amountCents / 100).toFixed(2));
    setDueDay(bill.dueDay);
    setRecurrence(bill.recurrence);
    setNextDueAt(bill.nextDueAt);
    setAutopay(bill.autopay);
    setCategory(bill.category);
    setNotes(bill.notes);
    setBillType(isLoan(bill) ? 'loan' : 'regular');
    setLoanForm(loanFormOf(bill));
    setAssetId(bill.assetId ?? '');
    setLoanError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payee.trim()) return;
    const clampedDay = Math.min(31, Math.max(1, Number(dueDay) || 1));
    let loan: LoanTerms | null = null;
    if (billType === 'loan') {
      const result = readLoanForm(loanForm, editing, billPayments);
      if (!result.ok) {
        setLoanError({ field: result.field, error: result.error });
        window.setTimeout(() => document.getElementById(result.field)?.focus(), 0);
        return;
      }
      loan = result.loan;
    }
    const data = {
      payee: payee.trim(),
      amountCents: loan ? loan.monthlyPaymentCents + loan.extraPrincipalCents : parseDollarsToCents(amountInput),
      dueDay: loan ? Number(loan.firstPaymentDate.slice(8, 10)) : clampedDay,
      recurrence: loan ? 'monthly' as const : recurrence,
      nextDueAt: loan ? initialLoanDue(loan) : nextDueAt,
      autopay,
      category,
      notes: notes.trim(),
      type: billType,
      loan,
      assetId: assetId || null,
    };
    try {
      if (editing) await updateBill(editing.id, data);
      else await saveRecord('bills', data);
    } catch {
      return;
    }
    setModalOpen(false);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBill) return;
    if (isLoan(payModalBill) && paymentError) return;
    await markBillPaid(payModalBill, parseDollarsToCents(payAmountInput), payNote, payDate);
    setPayModalBill(null);
  };

  useFocusedRecord(['bill'], bills, (bill) => {
    if (!isLoan(bill)) {
      openEdit(bill);
      return;
    }
    setDetailId(bill.id);
    window.setTimeout(() => {
      const el = document.getElementById('bill-' + bill.id);
      const parent = el?.closest('details');
      if (parent) parent.open = true;
      el?.scrollIntoView({ block: 'start' });
    }, 0);
  });

  const currentPayBill = payModalBill ? bills.find((b) => b.id === payModalBill.id) ?? payModalBill : null;
  let paymentSplit: ReturnType<typeof splitLoanPayment> | null = null;
  let paymentError = '';
  let paymentPayoff = 0;
  if (currentPayBill && isLoan(currentPayBill)) {
    const { balanceCents } = loanState(currentPayBill, billPayments);
    try {
      paymentPayoff = balanceCents + scheduledInstallment(currentPayBill.loan, balanceCents, currentPayBill.nextDueAt).interestCents;
      paymentSplit = splitLoanPayment(
        currentPayBill.loan, balanceCents, currentPayBill.nextDueAt,
        payAmountInput.trim() === '' ? NaN : Math.round(Number(payAmountInput) * 100)
      );
    } catch (error) {
      paymentError = error instanceof Error ? error.message : 'Enter a valid payment.';
      if (Number(payAmountInput) * 100 > paymentPayoff + 0.5) {
        paymentError = 'Enter no more than ' + formatCurrency(paymentPayoff) + ', the remaining balance plus interest.';
      }
    }
  }

  const renderBill = (bill: Bill) => {
    const due = formatRelativeDue(bill.nextDueAt);
    const settled = settlementOf(bill, billPayments);
    const closed = isClosedBill(bill, billPayments);
    const loan = isLoan(bill) ? bill : null;
    const linkedAsset = bill.assetId ? assets.find((a) => a.id === bill.assetId && !a.deletedAt) : undefined;
    const expanded = expandedId === bill.id;
    const payments = paymentsOf(bill.id, billPayments);
    return (
      <div className="list-row" id={'bill-' + bill.id} key={bill.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div className="split-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
          <div className="list-row-main">
            <div className="list-row-title">{bill.payee}</div>
            <div className="list-row-meta">
              <span className="num" style={{ color: 'var(--text)', fontWeight: 600 }}>
                {formatCurrency(closed ? bill.amountCents : dueAmount(bill, billPayments))}
              </span>
              <span>{loan ? 'Loan, every month' : formatBillCadence(bill.recurrence)}</span>
              {closed
                ? <span className="num">{loan ? 'Paid off' : 'Paid'}{settled ? ' ' + formatShortDate(settled.paidAt) : ''}</span>
                : <span className={`num status-${due.status}`}>{due.label}</span>}
              {linkedAsset && !loan && <span>{linkedAsset.name}</span>}
              {bill.autopay && <span>Autopay</span>}
            </div>
          </div>
          <div className="list-row-actions">
            {closed ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void deleteRecord('bills', bill.id)}
              >
                Delete
              </button>
            ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setPayModalBill(bill);
                setPayAmountInput((dueAmount(bill, billPayments) / 100).toFixed(2));
                setPayDate(todayIso());
                setPayNote(bill.autopay ? 'Autopay' : '');
              }}
            >
              Mark paid
            </button>
            )}
            {loan && (
              <button
                type="button"
                className="btn btn-sm"
                aria-expanded={detailId === bill.id}
                aria-controls={detailId === bill.id ? 'loan-detail-' + bill.id : undefined}
                onClick={() => setDetailId(detailId === bill.id ? null : bill.id)}
              >
                {detailId === bill.id ? 'Hide details' : 'Details'}
              </button>
            )}
            {payments.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                aria-expanded={expanded}
                onClick={() => setExpandedId(expanded ? null : bill.id)}
              >
                {expanded ? 'Hide history' : 'History'}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(bill)}>
              Edit
            </button>
          </div>
        </div>

        {expanded && payments.length > 0 && (
          <div className="detail-box">
            <div className="list-row-meta" style={{ marginBottom: 8 }}>
              <span>Category: {bill.category}</span>
              {bill.notes && <span>Notes: {bill.notes}</span>}
            </div>
            <div className="section-title" style={{ marginBottom: 6 }}>
              Payment history
            </div>
            {payments.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No payments logged yet.
              </p>
            ) : (
              <div className="list">
                {payments.map((p) => (
                  <div className="list-row" key={p.id} style={{ padding: '4px 0' }}>
                    <span className="num">{formatShortDate(p.paidAt)}</span>
                    <span className="num">{formatCurrency(p.amountCents)}</span>
                    {p.loanSplit && (
                    <span className="muted num">
                      Principal {formatCurrency(p.loanSplit.principalCents)}, interest {formatCurrency(p.loanSplit.interestCents)}
                    </span>
                  )}
                  <span className="muted">{p.note || (p.loanSplit ? '' : 'Paid')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {loan && detailId === bill.id && (
          <div className="detail-box" id={'loan-detail-' + bill.id}>
            <LoanDetails bill={loan} />
          </div>
        )}
      </div>
    );

  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Bills</h1>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={openNew}>
            Add bill
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          message="No bills added."
          actionLabel="Add bill"
          onAction={openNew}
        />
      ) : activeBills.length > 0 ? (
        <div className="list">{activeBills.map(renderBill)}</div>
      ) : (
        <p className="muted">No unpaid bills.</p>
      )}

      {paidBills.length > 0 && (
        <details className="paid-bills" open={paidBills.some((bill) => bill.id === detailId) || undefined}>
          <summary>Paid ({paidBills.length})</summary>
          <div className="list">{paidBills.map(renderBill)}</div>
        </details>
      )}

      {activeBills.length > 0 && (
        <p className="asset-total num">
          About {formatWholeCurrency(monthlyNormalizedCents)} a month, {formatWholeCurrency(annualRunRateCents)} a year.{' '}
          {activeBills.length === 1
            ? autopayCount === 1 ? 'The only bill is on autopay.' : 'The only bill is not on autopay.'
            : <>{autopayCount} of {activeBills.length} on autopay.</>}
        </p>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit bill' : 'Add bill'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="form-grid">
          <fieldset className="bill-type">
            <legend>Bill type</legend>
            {(['regular', 'loan'] as const).map((type) => (
              <label key={type} className="checkbox-row">
                <input type="radio" name="bill-type" value={type} checked={billType === type}
                  onChange={() => {
                    setBillType(type);
                    setLoanError(null);
                    if (type === 'regular' && editing && isLoan(editing) && !amountInput) {
                      setAmountInput((editing.amountCents / 100).toFixed(2));
                    }
                  }} />
                <span>{type === 'regular' ? 'Regular' : 'Loan'}</span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="bill-payee">Payee</label>
            <input
              id="bill-payee"
              className="input"
              required
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              placeholder="e.g. Southern California Edison"
            />
          </div>
          {billType === 'loan' && (
            <>
              <LoanFields value={loanForm} onChange={(value) => { setLoanForm(value); setLoanError(null); }} error={loanError} />
              <div className="field">
                <label htmlFor="loan-cat">Category</label>
                <select id="loan-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {BILL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </>
          )}
          {billType === 'regular' && (
            <>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="bill-amt">Amount (USD)</label>
              <input
                id="bill-amt"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="field">
              <label htmlFor="bill-cat">Category</label>
              <select
                id="bill-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {BILL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="bill-rec">Recurrence</label>
              <select
                id="bill-rec"
                className="select"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as BillRecurrence)}
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
                <option value="one-time">One-time</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="bill-day">Due day of month (1–31)</label>
              <input
                id="bill-day"
                type="number"
                min={1}
                max={31}
                className="input num"
                required
                value={dueDay}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDueDay(v);
                  if (!editing && v >= 1 && v <= 31) {
                    setNextDueAt(computeInitialBillDueDate(v));
                  }
                }}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="bill-next">Next due date</label>
            <input
              id="bill-next"
              type="date"
              className="input"
              required
              value={nextDueAt}
              onChange={(e) => setNextDueAt(e.target.value)}
            />
          </div>
            </>
          )}
          <div className="field">
            <label htmlFor="bill-asset">Linked asset (optional)</label>
            <select id="bill-asset" className="select" value={assets.some((a) => a.id === assetId && !a.deletedAt) ? assetId : ''}
              onChange={(e) => setAssetId(e.target.value)} aria-describedby="bill-asset-note">
              <option value="">None</option>
              {assets.filter((a) => !a.deletedAt).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}{a.disposedDate && a.disposedDate <= todayIso() ? ' (disposed)' : ''}
                </option>
              ))}
            </select>
            {assetId && <p className="loan-note" id="bill-asset-note">For reference only. The asset's cost and depreciation do not change.</p>}
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              className="checkbox-input"
              checked={autopay}
              onChange={(e) => setAutopay(e.target.checked)}
            />
            <span>Autopay enabled</span>
          </label>
          <div className="field">
            <label htmlFor="bill-notes">Notes</label>
            <textarea
              id="bill-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            {editing && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  await deleteRecord('bills', editing.id);
                  setModalOpen(false);
                }}
              >
                Delete
              </button>
            )}
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Save changes' : 'Add bill'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payModalBill)}
        title={payModalBill ? `Log payment: ${payModalBill.payee}` : 'Log payment'}
        onClose={() => setPayModalBill(null)}
      >
        <form onSubmit={(e) => void handlePaySubmit(e)} className="form-grid">
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="pay-amt">Amount paid (USD)</label>
              <input
                id="pay-amt"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                required
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pay-date">Date paid</label>
              <input
                id="pay-date"
                type="date"
                className="input"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
              />
            </div>
          </div>
          {currentPayBill && isLoan(currentPayBill) && (
            paymentError
              ? <p className="form-error" role="alert">{paymentError}</p>
              : paymentSplit && (
                <div className="list-row-meta num">
                  <span>Principal {formatCurrency(paymentSplit.principalCents)}</span>
                  <span>Interest {formatCurrency(paymentSplit.interestCents)}</span>
                  <span>Balance after payment {formatCurrency(paymentSplit.balanceCents)}</span>
                </div>
              )
          )}
          <div className="field">
            <label htmlFor="pay-note">Note (optional)</label>
            <input
              id="pay-note"
              className="input"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Confirmation # or note"
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={() => setPayModalBill(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Record payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
