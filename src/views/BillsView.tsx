import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { useFocusedRecord } from '../lib/navigation';
import { BILL_CATEGORIES, type Bill, type BillRecurrence } from '../types/models';
import {
  computeInitialBillDueDate,
  formatCurrency,
  formatRelativeDue,
  formatShortDate,
  parseDollarsToCents,
  todayIso,
} from '../lib/dates';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { paymentsOf, settlementOf } from '../lib/activity';

export const BillsView: React.FC = () => {
  const { bills, billPayments, saveRecord, deleteRecord, markBillPaid } = useHomebase();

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
    () => sorted.filter((b) => !settlementOf(b, billPayments)),
    [sorted, billPayments]
  );
  const paidBills = useMemo(
    () => sorted.filter((b) => Boolean(settlementOf(b, billPayments))),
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
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payee.trim()) return;
    const clampedDay = Math.min(31, Math.max(1, Number(dueDay) || 1));
    await saveRecord('bills', {
      id: editing?.id,
      payee: payee.trim(),
      amountCents: parseDollarsToCents(amountInput),
      dueDay: clampedDay,
      recurrence,
      nextDueAt,
      autopay,
      category,
      notes: notes.trim(),
    });
    setModalOpen(false);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBill) return;
    await markBillPaid(payModalBill, parseDollarsToCents(payAmountInput), payNote, payDate);
    setPayModalBill(null);
  };

  useFocusedRecord(['bill'], bills, openEdit);

  const renderBill = (bill: Bill) => {
    const due = formatRelativeDue(bill.nextDueAt);
    const settled = settlementOf(bill, billPayments);
    const expanded = expandedId === bill.id;
    const payments = paymentsOf(bill.id, billPayments);
    return (
      <div className="list-row" key={bill.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div className="split-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
          <div className="list-row-main">
            <div className="list-row-title">{bill.payee}</div>
            <div className="list-row-meta">
              <span className="num" style={{ color: 'var(--text)', fontWeight: 600 }}>
                {formatCurrency(bill.amountCents)}
              </span>
              <span>{bill.recurrence === 'one-time' ? 'One-time' : bill.recurrence}</span>
              {bill.recurrence !== 'one-time' && <span className="num">Day {bill.dueDay}</span>}
              {settled ? <span className="num">Paid {formatShortDate(settled.paidAt)}</span> : <span className={`num status-${due.status}`}>{due.label}</span>}
              <span>{bill.autopay ? 'Autopay' : 'Manual'}</span>
            </div>
          </div>
          <div className="list-row-actions">
            {settled ? (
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
                setPayAmountInput((bill.amountCents / 100).toFixed(2));
                setPayDate(todayIso());
                setPayNote(bill.autopay ? 'Autopay' : '');
              }}
            >
              Mark paid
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
                    <span className="muted">{p.note || 'Paid'}</span>
                  </div>
                ))}
              </div>
            )}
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

      {activeBills.length > 0 && (
        <div className="summary-strip">
          <div className="summary-cell">
            <span className="summary-label">Monthly normalized</span>
            <span className="summary-value num">{formatCurrency(monthlyNormalizedCents)}</span>
          </div>
          <div className="summary-cell">
            <span className="summary-label">Annualized</span>
            <span className="summary-value num">{formatCurrency(annualRunRateCents)}</span>
          </div>
          <div className="summary-cell">
            <span className="summary-label">Autopay</span>
            <span className="summary-value num">
              {autopayCount} / {activeBills.length}
            </span>
          </div>
        </div>
      )}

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
        <details className="paid-bills">
          <summary>Paid ({paidBills.length})</summary>
          <div className="list">{paidBills.map(renderBill)}</div>
        </details>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit bill' : 'Add bill'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="form-grid">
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
