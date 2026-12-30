import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { CalendarEvent } from '../types/models';
import {
  formatCompactDate,
  addDays,
  formatMonthYear,
  getMonthGrid,
  todayIso,
} from '../lib/dates';
import { buildIcsExport, triggerDownload } from '../lib/ics';
import { dueAmount, isLoan } from '../lib/loans';
import {
  CALENDAR_KINDS,
  PROJECTION_DAYS,
  buildCalendarEntries,
  dedupeAgendaEntries,
  entryCadence,
  filterCalendarEntries,
  kindLabel,
  sourceOfEntry,
  type CalItemKind,
  type CalendarEntry,
} from '../lib/calendar';
import { useFocusedRecord, useNavigation } from '../lib/navigation';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC = () => {
  const {
    household,
    members,
    calendarEvents,
    bills,
    upkeepTasks,
    chores,
    choreAssignees,
    inventoryItems,
    assets,
    completions,
    billPayments,
    saveRecord,
    deleteRecord,
  } = useHomebase();
  const { openSource } = useNavigation();
  const [memberFilter, setMemberFilter] = useState('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showLater, setShowLater] = useState(false);

  const today = todayIso();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [mode, setMode] = useState<'month' | 'agenda'>(() =>
    window.matchMedia('(min-width: 768px)').matches ? 'month' : 'agenda'
  );
  const [showKinds, setShowKinds] = useState<Record<CalItemKind, boolean>>({
    event: true,
    bill: true,
    upkeep: true,
    chore: true,
    purchase: true,
    warranty: true,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [memberId, setMemberId] = useState('');
  const [notes, setNotes] = useState('');

  const activeMemberFilter =
    memberFilter === 'ALL' || memberFilter === 'SHARED' || members.some((m) => m.id === memberFilter)
      ? memberFilter
      : 'ALL';

  const cells = useMemo(() => getMonthGrid(year, month), [year, month]);
  const rangeStart = mode === 'month' ? cells[0].date : today;
  const rangeEnd = mode === 'month'
    ? cells[cells.length - 1].date
    : showLater ? '9999-12-31' : addDays(today, 59);

  const calendarData = useMemo(
    () => ({ members, calendarEvents, bills, upkeepTasks, chores, choreAssignees, inventoryItems, assets, completions, billPayments }),
    [members, calendarEvents, bills, upkeepTasks, chores, choreAssignees, inventoryItems, assets, completions, billPayments]
  );
  const baseEntries = useMemo(() => buildCalendarEntries(calendarData, undefined, today), [calendarData, today]);
  const allEntries = useMemo(
    () => filterCalendarEntries(
      buildCalendarEntries(calendarData, { start: rangeStart, end: rangeEnd }, today),
      showKinds,
      activeMemberFilter
    ),
    [calendarData, rangeStart, rangeEnd, today, showKinds, activeMemberFilter]
  );
  const filterCount =
    Object.values(showKinds).filter((shown) => !shown).length + (activeMemberFilter !== 'ALL' ? 1 : 0);
  const isFiltered = filterCount > 0;

  const clearFilters = () => {
    setMemberFilter('ALL');
    setShowKinds({ event: true, bill: true, upkeep: true, chore: true, purchase: true, warranty: true });
  };

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of allEntries) {
      const bucket = map.get(entry.date);
      if (bucket) bucket.push(entry);
      else map.set(entry.date, [entry]);
    }
    return map;
  }, [allEntries]);

  const openNewEvent = (presetDate = selectedDate) => {
    setEditing(null);
    setTitle('');
    setDate(presetDate);
    setAllDay(true);
    setStartTime('09:00');
    setEndTime('10:00');
    setMemberId('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setDate(ev.date);
    setAllDay(ev.allDay);
    setStartTime(ev.startTime ?? '09:00');
    setEndTime(ev.endTime ?? '10:00');
    setMemberId(ev.memberId ?? '');
    setNotes(ev.notes);
    setModalOpen(true);
  };

  useFocusedRecord(['event'], calendarEvents, openEditEvent);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await saveRecord('calendarEvents', {
        id: editing?.id,
        title: title.trim(),
        date,
        allDay,
        startTime: allDay ? null : startTime,
        endTime: allDay ? null : endTime || null,
        memberId: memberId || null,
        notes: notes.trim(),
      });
    } catch {
      return;
    }
    setModalOpen(false);
  };

  const handleExportIcs = () => {
    const visibleIds = new Set(filterCalendarEntries(baseEntries, showKinds, activeMemberFilter).map((e) => e.id));
    const visible = (kind: CalItemKind, id: string) => visibleIds.has(kind + '-' + id);
    const ics = buildIcsExport({
      householdName: household?.name ?? 'Homebase',
      events: calendarEvents.filter((e) => visible('event', e.id)),
      bills: bills.filter((b) => visible('bill', b.id))
        .map((b) => isLoan(b) ? { ...b, amountCents: dueAmount(b, billPayments) } : b),
      upkeepTasks: upkeepTasks.filter((t) => visible('upkeep', t.id)),
      chores: chores.filter((c) => visible('chore', c.id)),
      inventoryItems: inventoryItems.filter((i) => visible('purchase', i.id)),
      assets: assets.filter((a) => visible('warranty', a.id)),
    });
    triggerDownload(`homebase-calendar-${today}.ics`, ics, 'text/calendar;charset=utf-8');
  };

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const selectedEntries = byDate.get(selectedDate) ?? [];
  const pending = (e: CalendarEntry) => e.status !== 'paid' && e.status !== 'done';
  const upcomingEntries = allEntries.filter(
    (e) => e.date >= today && e.date <= rangeEnd && pending(e)
  );
  const overdueEntries = allEntries.filter(
    (e) => e.date < today && pending(e) && e.status !== 'projected' && e.kind !== 'event' && e.kind !== 'warranty'
  );
  // Future-dated payments or completions are uncommon, but should remain visible if recorded.
  const recordedEntries = allEntries.filter(
    (e) => !pending(e) && e.date >= today && e.date <= rangeEnd
  );
  const combinedAgenda = recordedEntries.length > 0
    ? [...upcomingEntries, ...recordedEntries].sort((a, b) => a.date.localeCompare(b.date))
    : upcomingEntries;

  const agendaEntries = mode === 'agenda' ? dedupeAgendaEntries(combinedAgenda) : combinedAgenda;

  const hasLater = useMemo(() => {
    if (mode !== 'agenda' || showLater) return false;
    const after = addDays(today, 60);
    const cap = addDays(today, PROJECTION_DAYS);
    const later = filterCalendarEntries(
      buildCalendarEntries(calendarData, { start: after, end: cap }, today),
      showKinds,
      activeMemberFilter
    );
    const shown = new Set(upcomingEntries.map((e) => e.kind + '-' + e.sourceId));
    return later.some((e) =>
      e.date >= after &&
      (e.kind === 'event' || e.status === 'paid' || e.status === 'done' || !shown.has(e.kind + '-' + e.sourceId))
    );
  }, [mode, showLater, today, calendarData, showKinds, activeMemberFilter, upcomingEntries]);

  const renderEntry = (entry: CalendarEntry, showDate = false) => {
    const status = entry.status === 'paid' ? 'Paid' : entry.status === 'done' ? 'Done' : '';
    const cadence = mode === 'agenda' ? entryCadence(entry, calendarData) : '';
    const extra = [
      ...(cadence ? [cadence] : []),
      ...entry.details.filter((detail) => detail !== cadence),
    ];
    const details = [kindLabel(entry.kind), status, showDate ? formatCompactDate(entry.date) : '', ...extra, entry.rawEvent?.notes ?? ''].filter(Boolean);
    return (
      <button
        type="button"
        className={'list-row list-row-link' + (entry.status === 'projected' ? ' projected' : '')}
        key={entry.id}
        aria-label={'Open ' + entry.title + ', ' + details.join(', ')}
        onClick={() => {
          if (entry.rawEvent) openEditEvent(entry.rawEvent);
          else openSource(sourceOfEntry(entry));
        }}
      >
        <span className="list-row-main">
          <span className="list-row-title">{entry.title}</span>
          <span className="list-row-meta">
            <span className="entry-kind">{kindLabel(entry.kind)}</span>
            {status && <span>{status}</span>}
            {showDate && <span className="num">{formatCompactDate(entry.date)}</span>}
            {extra.map((detail, i) => <span key={i}>{detail}</span>)}
            {entry.rawEvent?.notes && <span>{entry.rawEvent.notes}</span>}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar</h1>
        </div>
        <div className="page-actions">
          <div className="tabs" role="tablist" aria-label="Calendar view">
            <button
              type="button"
              className={`tab-btn ${mode === 'month' ? 'active' : ''}`}
              onClick={() => setMode('month')}
            >
              Month
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'agenda' ? 'active' : ''}`}
              onClick={() => setMode('agenda')}
            >
              Agenda
            </button>
          </div>
          <button type="button" className="btn" onClick={handleExportIcs}>
            Export .ics
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openNewEvent()}>
            Add event
          </button>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-sm calendar-filter-toggle"
        aria-expanded={filtersOpen}
        aria-controls="calendar-filters"
        onClick={() => setFiltersOpen((open) => !open)}
      >
        {filterCount > 0 ? `Filters (${filterCount})` : 'Filters'}
      </button>
      <div id="calendar-filters" className={'calendar-filters' + (filtersOpen ? ' open' : '')}>
        <div className="page-actions" role="group" aria-label="Filter by type">
          {CALENDAR_KINDS.map((k) => (
            <label key={k.id} className="checkbox-row">
              <input
                type="checkbox"
                className="checkbox-input"
                checked={showKinds[k.id]}
                onChange={(e) => setShowKinds((prev) => ({ ...prev, [k.id]: e.target.checked }))}
              />
              <span>{k.label}</span>
            </label>
          ))}
        </div>
        <div className="calendar-member-filter">
          <select
            className="select"
            aria-label="Filter by household member"
            value={activeMemberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
          >
            <option value="ALL">Everyone</option>
            <option value="SHARED">Shared household only</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          {activeMemberFilter !== 'ALL' && activeMemberFilter !== 'SHARED' && (
            <span className="muted">Includes shared household items</span>
          )}
        </div>
      </div>

      {mode === 'month' ? (
        <>
          <div className="cal-toolbar">
            <div className="cal-month-label">{formatMonthYear(year, month)}</div>
            <div className="page-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setYear(now.getFullYear());
                  setMonth(now.getMonth());
                  setSelectedDate(today);
                }}
              >
                Today
              </button>
              <button type="button" className="btn btn-sm" onClick={prevMonth} aria-label="Previous month">
                Prev
              </button>
              <button type="button" className="btn btn-sm" onClick={nextMonth} aria-label="Next month">
                Next
              </button>
            </div>
          </div>

          <div className="cal-grid">
            {DOW.map((d) => (
              <div className="cal-dow" key={d}>
                {d}
              </div>
            ))}
            {cells.map((cell) => {
              const items = byDate.get(cell.date) ?? [];
              const dayNum = Number(cell.date.slice(8, 10));
              return (
                <button
                  type="button"
                  key={cell.date}
                  className={`cal-cell ${cell.inMonth ? '' : 'outside'} ${
                    selectedDate === cell.date ? 'selected' : ''
                  }`}
                  onClick={() => setSelectedDate(cell.date)}
                >
                  <span className={`cal-day-num num ${cell.date === today ? 'today' : ''}`}>
                    {dayNum}
                  </span>
                  {items.slice(0, 3).map((item) => {
                    const overdue = item.date < today && pending(item) && item.status !== 'projected' && item.kind !== 'event' && item.kind !== 'warranty';
                    const status = item.status === 'paid' || item.status === 'done' ? ' (' + item.status + ')' : '';
                    return (
                      <span key={item.id} className={'cal-entry' + (overdue ? ' overdue' : '') + (item.status ? ' ' + item.status : '')} title={item.title + status}>
                        {item.title}{status}
                      </span>
                    );
                  })}
                  {items.length > 3 && (
                    <span className="cal-more text-sm muted num">+{items.length - 3} more</span>
                  )}
                  {items.length > 0 && (
                    <span className="cal-dots" role="img" aria-label={items.length + (items.length === 1 ? ' entry' : ' entries')}>
                      {items.slice(0, 3).map((item) => <span className="cal-dot" key={item.id} />)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <section className="section" style={{ marginTop: 20 }}>
            <div className="section-head">
              <h2 className="section-title">Scheduled on {formatCompactDate(selectedDate)}</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openNewEvent(selectedDate)}
              >
                Add event on this day
              </button>
            </div>
            {selectedEntries.length === 0 ? (
              <p className="muted">
                {isFiltered ? 'No matches for these filters on ' : 'Nothing scheduled on '}
                {formatCompactDate(selectedDate)}.
              </p>
            ) : (
              <div className="list">{selectedEntries.map((entry) => renderEntry(entry))}</div>
            )}
          </section>
        </>
      ) : (
        <>
          {agendaEntries.length === 0 && overdueEntries.length === 0 ? (
            isFiltered ? (
              <EmptyState
                message="No matches for these filters."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            ) : (
              <EmptyState
                message="No upcoming calendar items."
                actionLabel="Add event"
                onAction={() => openNewEvent(today)}
              />
            )
          ) : (
            <>
              {overdueEntries.length > 0 && (
                <section className="section">
                  <div className="section-head">
                    <h2 className="section-title">Overdue</h2>
                  </div>
                  <div className="list">{overdueEntries.map((entry) => renderEntry(entry, true))}</div>
                </section>
              )}
              <section className="section">
                <div className="section-head">
                  <h2 className="section-title">Upcoming</h2>
                </div>
                {agendaEntries.length > 0 ? (
                  <div className="list">{agendaEntries.map((entry) => renderEntry(entry, true))}</div>
                ) : (
                  <p className="muted">No upcoming calendar items.</p>
                )}
              </section>
            </>
          )}
          {(hasLater || showLater) && (
            <div className="page-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-sm" aria-expanded={showLater} onClick={() => setShowLater((shown) => !shown)}>
                {showLater ? 'Show next 60 days' : 'Show later'}
              </button>
            </div>
          )}
        </>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit event' : 'Add event'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="form-grid">
          <div className="field">
            <label htmlFor="ev-title">Title</label>
            <input
              id="ev-title"
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dentist appointment"
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="ev-date">Date</label>
              <input
                id="ev-date"
                type="date"
                className="input"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ev-member">Household member</label>
              <select
                id="ev-member"
                className="select"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                <option value="">Whole household</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              className="checkbox-input"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
            />
            <span>All-day event</span>
          </label>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="ev-start">Start time</label>
              <input
                id="ev-start"
                type="time"
                className="input"
                disabled={allDay}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ev-end">End time</label>
              <input
                id="ev-end"
                type="time"
                className="input"
                disabled={allDay}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ev-notes">Notes</label>
            <textarea
              id="ev-notes"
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
                  await deleteRecord('calendarEvents', editing.id);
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
              {editing ? 'Save changes' : 'Add event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
