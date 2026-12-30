import React from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { NavSection } from '../types/models';
import {
  addDays,
  diffDays,
  formatCompactDate,
  formatCurrency,
  formatRelativeDue,
  todayIso,
} from '../lib/dates';
import { EmptyState } from '../components/EmptyState';

interface TodayViewProps {
  onNavigate: (section: NavSection) => void;
}

export const TodayView: React.FC<TodayViewProps> = ({ onNavigate }) => {
  const {
    household,
    members,
    calendarEvents,
    groceryItems,
    upkeepTasks,
    chores,
    bills,
    inventoryItems,
    assets,
    completeUpkeepTask,
    completeChore,
    markBillPaid,
    addInventoryToGrocery,
    loadDemoHousehold,
  } = useHomebase();

  const today = todayIso();
  const weekOut = addDays(today, 7);

  const memberName = (id: string | null) =>
    id ? members.find((m) => m.id === id)?.name ?? 'Unassigned' : 'Unassigned';

  const isEmpty =
    calendarEvents.length === 0 &&
    groceryItems.length === 0 &&
    upkeepTasks.length === 0 &&
    chores.length === 0 &&
    bills.length === 0 &&
    inventoryItems.length === 0 &&
    assets.length === 0;

  const dueUpkeep = upkeepTasks
    .filter((t) => t.nextDueAt <= weekOut)
    .sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));

  const dueChores = chores
    .filter((c) => c.nextDueAt <= weekOut)
    .sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));

  const dueBills = bills
    .filter((b) => b.nextDueAt <= weekOut)
    .sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));

  const restockItems = inventoryItems.filter((item) => {
    const lowStock = item.quantity <= item.reorderThreshold;
    const dueSoon = item.nextRestockAt !== null && item.nextRestockAt <= weekOut;
    return lowStock || dueSoon;
  });

  const agendaEvents = calendarEvents
    .filter((e) => e.date >= today && e.date <= weekOut)
    .sort((a, b) => `${a.date} ${a.startTime ?? ''}`.localeCompare(`${b.date} ${b.startTime ?? ''}`));

  const overdueCount =
    upkeepTasks.filter((t) => t.nextDueAt < today).length +
    chores.filter((c) => c.nextDueAt < today).length +
    bills.filter((b) => b.nextDueAt < today).length;

  const dueWeekCount = dueUpkeep.length + dueChores.length + dueBills.length + restockItems.length;
  const openGroceryCount = groceryItems.filter((g) => !g.checked).length;

  const monthlyBillsCents = bills.reduce((sum, b) => {
    if (b.recurrence === 'monthly') return sum + b.amountCents;
    if (b.recurrence === 'quarterly') return sum + Math.round(b.amountCents / 3);
    if (b.recurrence === 'annual') return sum + Math.round(b.amountCents / 12);
    return sum;
  }, 0);

  const alreadyOnList = (invId: string, name: string) =>
    groceryItems.some(
      (g) => !g.checked && (g.inventoryItemId === invId || g.name.toLowerCase() === name.toLowerCase())
    );

  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Today</h1>
          <p className="page-subtitle">
            {formattedToday} · {household?.name ?? 'My Household'}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('lists')}>
            Add grocery
          </button>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('calendar')}>
            Add event
          </button>
        </div>
      </div>

      {isEmpty ? (
        <EmptyState
          message="Your household ledger is empty. Add your first grocery item, upkeep routine, or load a demo household to explore."
          actionLabel="Start with Upkeep library"
          onAction={() => onNavigate('upkeep')}
          secondaryLabel="Load demo household"
          onSecondary={() => void loadDemoHousehold()}
        />
      ) : (
        <>
          <div className="summary-strip">
            <div className="summary-cell">
              <span className="summary-label">Overdue</span>
              <span className={`summary-value num ${overdueCount > 0 ? 'status-overdue' : ''}`}>
                {overdueCount}
              </span>
            </div>
            <div className="summary-cell">
              <span className="summary-label">Due this week</span>
              <span className="summary-value num">{dueWeekCount}</span>
            </div>
            <div className="summary-cell">
              <span className="summary-label">Grocery items</span>
              <span className="summary-value num">{openGroceryCount}</span>
            </div>
            <div className="summary-cell">
              <span className="summary-label">Monthly bills</span>
              <span className="summary-value num">{formatCurrency(monthlyBillsCents)}</span>
            </div>
          </div>

          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Due now &amp; next 7 days</h2>
            </div>

            {dueUpkeep.length === 0 &&
            dueChores.length === 0 &&
            dueBills.length === 0 &&
            restockItems.length === 0 ? (
              <p className="muted">Nothing due in the next 7 days.</p>
            ) : (
              <div className="list">
                {dueChores.map((chore) => {
                  const due = formatRelativeDue(chore.nextDueAt, today);
                  const currentAssignee =
                    chore.assigneeIds.length > 0
                      ? memberName(chore.assigneeIds[chore.currentAssigneeIndex % chore.assigneeIds.length])
                      : 'Unassigned';
                  return (
                    <div className="list-row" key={`chore-${chore.id}`}>
                      <div className="list-row-main">
                        <div className="list-row-title">{chore.title}</div>
                        <div className="list-row-meta">
                          <span>Chore</span>
                          <span>{currentAssignee}</span>
                          <span className={`num status-${due.status}`}>{due.label}</span>
                        </div>
                      </div>
                      <div className="list-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void completeChore(chore)}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  );
                })}

                {dueUpkeep.map((task) => {
                  const due = formatRelativeDue(task.nextDueAt, today);
                  return (
                    <div className="list-row" key={`upkeep-${task.id}`}>
                      <div className="list-row-main">
                        <div className="list-row-title">{task.title}</div>
                        <div className="list-row-meta">
                          <span>Upkeep · {task.category}</span>
                          <span className={`num status-${due.status}`}>{due.label}</span>
                        </div>
                      </div>
                      <div className="list-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void completeUpkeepTask(task)}
                        >
                          Mark done
                        </button>
                      </div>
                    </div>
                  );
                })}

                {dueBills.map((bill) => {
                  const due = formatRelativeDue(bill.nextDueAt, today);
                  return (
                    <div className="list-row" key={`bill-${bill.id}`}>
                      <div className="list-row-main">
                        <div className="list-row-title">{bill.payee}</div>
                        <div className="list-row-meta">
                          <span>Bill{bill.autopay ? ' · Autopay' : ''}</span>
                          <span className="num">{formatCurrency(bill.amountCents)}</span>
                          <span className={`num status-${due.status}`}>{due.label}</span>
                        </div>
                      </div>
                      <div className="list-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void markBillPaid(bill)}
                        >
                          Mark paid
                        </button>
                      </div>
                    </div>
                  );
                })}

                {restockItems.map((item) => {
                  const onList = alreadyOnList(item.id, item.name);
                  const low = item.quantity <= item.reorderThreshold;
                  const daysToRestock = item.nextRestockAt ? diffDays(today, item.nextRestockAt) : null;
                  return (
                    <div className="list-row" key={`inv-${item.id}`}>
                      <div className="list-row-main">
                        <div className="list-row-title">{item.name}</div>
                        <div className="list-row-meta">
                          <span>Restock · {item.preferredStore}</span>
                          <span className={`num ${low ? 'status-soon' : ''}`}>
                            {item.quantity} {item.unit || 'left'} (min {item.reorderThreshold})
                          </span>
                          {daysToRestock !== null && daysToRestock <= 7 && (
                            <span className="num">
                              {daysToRestock < 0 ? 'Cadence overdue' : `Restock ${formatCompactDate(item.nextRestockAt!)}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="list-row-actions">
                        {onList ? (
                          <span className="text-sm status-ok">On list</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void addInventoryToGrocery(item)}
                          >
                            Add to list
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Calendar agenda · Next 7 days</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('calendar')}>
                Open calendar
              </button>
            </div>
            {agendaEvents.length === 0 ? (
              <p className="muted">No family events scheduled in the next 7 days.</p>
            ) : (
              <div className="list">
                {agendaEvents.map((ev) => (
                  <div className="list-row" key={ev.id}>
                    <div className="list-row-main">
                      <div className="list-row-title">{ev.title}</div>
                      <div className="list-row-meta">
                        <span className="num">{formatCompactDate(ev.date)}</span>
                        <span>{ev.allDay || !ev.startTime ? 'All day' : `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`}</span>
                        {ev.memberId && <span>{memberName(ev.memberId)}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
