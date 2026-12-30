import React from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { NavSection } from '../types/models';
import { buildCalendarEntries, sourceLabel, sourceOfEntry, type CalendarEntry } from '../lib/calendar';
import { useNavigation } from '../lib/navigation';
import {
  addDays,
  formatCompactDate,
  formatRelativeDue,
  todayIso,
} from '../lib/dates';
import { EmptyState } from '../components/EmptyState';
import { kindLabel } from '../lib/calendar';
import { formatQty } from '../lib/format';

interface TodayViewProps {
  onNavigate: (section: NavSection) => void;
}

export const TodayView: React.FC<TodayViewProps> = ({ onNavigate }) => {
  const homebase = useHomebase();
  const {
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
  } = homebase;
  const { openSource } = useNavigation();

  const today = todayIso();
  const weekOut = addDays(today, 7);

  const isEmpty =
    calendarEvents.length === 0 &&
    groceryItems.length === 0 &&
    upkeepTasks.length === 0 &&
    chores.length === 0 &&
    bills.length === 0 &&
    inventoryItems.length === 0 &&
    assets.length === 0;

  const entries = buildCalendarEntries(homebase);
  const isOnList = (invId: string) =>
    groceryItems.some((g) => !g.deletedAt && !g.checked && g.inventoryItemId === invId);
  const needsAttention = (e: CalendarEntry) => e.kind !== 'purchase' || !isOnList(e.sourceId);
  const overdue = entries.filter(
    (e) => e.kind !== 'event' && e.kind !== 'warranty' && e.date < today && needsAttention(e)
  );
  const upcoming = entries.filter(
    (e) => e.kind !== 'event' && e.date >= today && e.date <= weekOut && needsAttention(e)
  );

  // Low-stock items without a scheduled purchase in this week still need attention.
  const shownInventory = new Set(
    [...overdue, ...upcoming].filter((e) => e.kind === 'purchase').map((e) => e.sourceId)
  );
  const lowStock = inventoryItems.filter(
    (item) => item.quantity <= item.reorderThreshold && !shownInventory.has(item.id) && !isOnList(item.id)
  );
  const listedInventory = new Set(
    entries
      .filter((e) => e.kind === 'purchase' && e.date <= weekOut && isOnList(e.sourceId))
      .map((e) => e.sourceId)
  );
  for (const item of inventoryItems) {
    if (item.quantity <= item.reorderThreshold && isOnList(item.id)) listedInventory.add(item.id);
  }

  const agendaEvents = entries.filter(
    (e) => e.kind === 'event' && e.date >= today && e.date <= weekOut
  );

  const inventoryAction = (id: string) => {
    const item = inventoryItems.find((i) => i.id === id);
    if (!item) return null;
    return (
      <button type="button" className="btn btn-sm" onClick={() => void addInventoryToGrocery(item)}>
        Add to list
      </button>
    );
  };

  const renderEntry = (entry: CalendarEntry) => {
    const due = formatRelativeDue(entry.date, today);
    let action: React.ReactNode;
    const bill = entry.kind === 'bill' ? bills.find((b) => b.id === entry.sourceId) : undefined;
    const chore = entry.kind === 'chore' ? chores.find((c) => c.id === entry.sourceId) : undefined;
    const task = entry.kind === 'upkeep' ? upkeepTasks.find((t) => t.id === entry.sourceId) : undefined;

    if (bill) {
      action = (
        <button type="button" className="btn btn-sm" onClick={() => void markBillPaid(bill)}>
          Mark paid
        </button>
      );
    } else if (chore) {
      action = (
        <button type="button" className="btn btn-sm" onClick={() => void completeChore(chore)}>
          Mark done
        </button>
      );
    } else if (task) {
      action = (
        <button type="button" className="btn btn-sm" onClick={() => void completeUpkeepTask(task)}>
          Mark done
        </button>
      );
    } else if (entry.kind === 'purchase') {
      action = inventoryAction(entry.sourceId);
    }

    return (
      <div className="list-row" key={entry.id}>
        <div className="list-row-main">
          <button
            type="button"
            className="list-row-title link-title"
            title={sourceLabel(entry.kind)}
            onClick={() => openSource(sourceOfEntry(entry))}
          >
            {entry.title}
          </button>
          <div className="list-row-meta">
            <span className="entry-kind">{kindLabel(entry.kind)}</span>
            <span className={'num status-' + due.status}>{due.label}</span>
            {entry.details.map((detail, i) => <span key={i}>{detail}</span>)}
          </div>
        </div>
        {action && <div className="list-row-actions">{action}</div>}
      </div>
    );
  };

  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Today</h1>
          <p className="page-subtitle">{formattedToday}</p>
        </div>
      </div>

      {isEmpty ? (
        <EmptyState
          message="No household items added."
          actionLabel="Open upkeep library"
          onAction={() => onNavigate('upkeep')}
        />
      ) : (
        <>
          {overdue.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Overdue</h2>
              </div>
              <div className="list">{overdue.map(renderEntry)}</div>
            </section>
          )}

          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Next 7 days</h2>
            </div>
            {upcoming.length === 0 ? (
              <p className="muted">Nothing due in the next 7 days.</p>
            ) : (
              <div className="list">{upcoming.map(renderEntry)}</div>
            )}
          </section>

          {lowStock.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Low stock</h2>
              </div>
              <div className="list">
                {lowStock.map((item) => (
                  <div className="list-row" key={item.id}>
                    <div className="list-row-main">
                      <button
                        type="button"
                        className="list-row-title link-title"
                        onClick={() => openSource({ section: 'stuff', kind: 'purchase', id: item.id })}
                      >
                        {item.name}
                      </button>
                      <div className="list-row-meta">
                        <span>{item.preferredStore}</span>
                        <span className="num">
                          {formatQty(item.quantity, item.unit)} left, reorder at {item.reorderThreshold}
                        </span>
                      </div>
                    </div>
                    <div className="list-row-actions">{inventoryAction(item.id)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Events</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('calendar')}>
                Open calendar
              </button>
            </div>
            {agendaEvents.length === 0 ? (
              <p className="muted">No events in the next 7 days.</p>
            ) : (
              <div className="list">
                {agendaEvents.map((ev) => (
                  <div className="list-row" key={ev.id}>
                    <div className="list-row-main">
                      <button
                        type="button"
                        className="list-row-title link-title"
                        onClick={() => openSource(sourceOfEntry(ev))}
                      >
                        {ev.title}
                      </button>
                      <div className="list-row-meta">
                        <span className="num">{formatCompactDate(ev.date)}</span>
                        {ev.details.map((detail, i) => <span key={i}>{detail}</span>)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          {listedInventory.size > 0 && (
            <section className="section">
              <div className="section-head">
                <p className="muted" style={{ margin: 0 }}>
                  {listedInventory.size} {listedInventory.size === 1 ? 'item' : 'items'} on the grocery list
                </p>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('lists')}>
                  View grocery list
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
