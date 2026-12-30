import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { CalendarEvent } from '../types/models';
import {
  formatCompactDate,
  formatCurrency,
  formatMonthYear,
  getMonthGrid,
  todayIso,
} from '../lib/dates';
import { buildIcsExport, triggerDownload } from '../lib/ics';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { IconPlus } from '../components/Icons';

type CalItemKind = 'event' | 'bill' | 'upkeep' | 'chore';

interface CalendarEntry {
  id: string;
  kind: CalItemKind;
  date: string;
  title: string;
  subtitle: string;
  rawEvent?: CalendarEvent;
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC = () => {
  const {
    household,
    members,
    calendarEvents,
    bills,
    upkeepTasks,
    chores,
    saveRecord,
    deleteRecord,
  } = useHomebase();

  const today = todayIso();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [mode, setMode] = useState<'month' | 'agenda'>('month');
  const [showKinds, setShowKinds] = useState<Record<CalItemKind, boolean>>({
    event: true,
    bill: true,
    upkeep: true,
    chore: true,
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

  const memberName = (id: string | null) =>
    id ? members.find((m) => m.id === id)?.name ?? '' : '';

  const allEntries = useMemo<CalendarEntry[]>(() => {
    const list: CalendarEntry[] = [];
    if (showKinds.event) {
      for (const ev of calendarEvents) {
        const who = memberName(ev.memberId);
        const time = ev.allDay || !ev.startTime
          ? 'All day'
          : `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`;
        list.push({
          id: `ev-${ev.id}`,
          kind: 'event',
          date: ev.date,
          title: ev.title,
          subtitle: [time, who].filter(Boolean).join(' · '),
          rawEvent: ev,
        });
      }
    }
    if (showKinds.bill) {
      for (const b of bills) {
        list.push({
          id: `bill-${b.id}`,
          kind: 'bill',
          date: b.nextDueAt,
          title: `Bill: ${b.payee}`,
          subtitle: `${formatCurrency(b.amountCents)}${b.autopay ? ' · Autopay' : ''}`,
        });
      }
    }
    if (showKinds.upkeep) {
      for (const t of upkeepTasks) {
        list.push({
          id: `upkeep-${t.id}`,
          kind: 'upkeep',
          date: t.nextDueAt,
          title: `Upkeep: ${t.title}`,
          subtitle: t.category,
        });
      }
    }
    if (showKinds.chore) {
      for (const c of chores) {
        const who =
          c.assigneeIds.length > 0
            ? memberName(c.assigneeIds[c.currentAssigneeIndex % c.assigneeIds.length])
            : '';
        list.push({
          id: `chore-${c.id}`,
          kind: 'chore',
          date: c.nextDueAt,
          title: `Chore: ${c.title}`,
          subtitle: who || c.recurrence,
        });
      }
    }
    return list.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }, [calendarEvents, bills, upkeepTasks, chores, showKinds, members]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of allEntries) {
      const bucket = map.get(entry.date);
      if (bucket) bucket.push(entry);
      else map.set(entry.date, [entry]);
    }
    return map;
  }, [allEntries]);

  const cells = useMemo(() => getMonthGrid(year, month), [year, month]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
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
    setModalOpen(false);
  };

  const handleExportIcs = () => {
    const ics = buildIcsExport({
      householdName: household?.name ?? 'Homebase',
      events: calendarEvents,
      bills,
      upkeepTasks,
      chores,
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
  const upcomingEntries = allEntries.filter((e) => e.date >= today);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">Family events combined with bills, upkeep, and chores</p>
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
            <IconPlus /> Event
          </button>
        </div>
      </div>

      <div className="page-actions" style={{ marginBottom: 14 }}>
        {(['event', 'bill', 'upkeep', 'chore'] as CalItemKind[]).map((k) => (
          <label key={k} className="checkbox-row text-sm" style={{ marginRight: 8 }}>
            <input
              type="checkbox"
              className="checkbox-input"
              checked={showKinds[k]}
              onChange={(e) => setShowKinds((prev) => ({ ...prev, [k]: e.target.checked }))}
            />
            <span>{k === 'event' ? 'Events' : k === 'bill' ? 'Bills' : k === 'upkeep' ? 'Upkeep' : 'Chores'}</span>
          </label>
        ))}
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
                  {items.slice(0, 3).map((item) => (
                    <span key={item.id} className={`cal-entry kind-${item.kind}`}>
                      {item.title}
                    </span>
                  ))}
                  {items.length > 3 && (
                    <span className="text-sm muted num">+{items.length - 3} more</span>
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
              <p className="muted">Nothing scheduled on {formatCompactDate(selectedDate)}.</p>
            ) : (
              <div className="list">
                {selectedEntries.map((entry) => (
                  <div className="list-row" key={entry.id}>
                    <div className="list-row-main">
                      <div className="list-row-title">{entry.title}</div>
                      <div className="list-row-meta">
                        <span>{entry.subtitle}</span>
                        {entry.rawEvent?.notes && <span>{entry.rawEvent.notes}</span>}
                      </div>
                    </div>
                    {entry.rawEvent && (
                      <div className="list-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openEditEvent(entry.rawEvent!)}
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : upcomingEntries.length === 0 ? (
        <EmptyState
          message="No upcoming calendar items. Add a family event or schedule bills and upkeep tasks."
          actionLabel="Add event"
          onAction={() => openNewEvent(today)}
        />
      ) : (
        <div className="list">
          {upcomingEntries.map((entry) => (
            <div className="list-row" key={entry.id}>
              <div className="list-row-main">
                <div className="list-row-title">{entry.title}</div>
                <div className="list-row-meta">
                  <span className="num">{formatCompactDate(entry.date)}</span>
                  <span>{entry.subtitle}</span>
                </div>
              </div>
              {entry.rawEvent && (
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openEditEvent(entry.rawEvent!)}
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit event' : 'Add family event'}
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
          {!allDay && (
            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="ev-start">Start time</label>
                <input
                  id="ev-start"
                  type="time"
                  className="input"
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
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>
          )}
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
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
