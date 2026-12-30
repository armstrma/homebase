import type {
  Asset,
  Bill,
  BillPayment,
  Completion,
  CalendarEvent,
  Chore,
  ChoreAssignee,
  InventoryItem,
  Member,
  NavSection,
  UpkeepTask,
} from '../types/models';
import { addDays, addMonthsClamped, diffDays, formatBillCadence, formatCadence, formatCurrency, formatInterval, formatTimeRange, todayIso } from './dates';
import { assigneesOf, isClosedBill } from './activity';
import { dueAmount, isLoan, summarizeLoan } from './loans';
import { formatQty } from './format';

export type CalItemKind = 'event' | 'bill' | 'upkeep' | 'chore' | 'purchase' | 'warranty';

export const CALENDAR_KINDS: { id: CalItemKind; label: string }[] = [
  { id: 'event', label: 'Events' },
  { id: 'bill', label: 'Bills' },
  { id: 'upkeep', label: 'Upkeep' },
  { id: 'chore', label: 'Chores' },
  { id: 'purchase', label: 'Recurring purchases' },
  { id: 'warranty', label: 'Warranties' },
];

export interface CalendarSource {
  section: NavSection;
  kind: CalItemKind;
  id: string;
}

export interface CalendarEntry {
  id: string;
  kind: CalItemKind;
  sourceId: string;
  date: string;
  time: string | null;
  title: string;
  details: string[];
  memberId: string | null;
  rawEvent?: CalendarEvent;
  status?: 'projected' | 'paid' | 'done';
}

export interface CalendarData {
  members: Member[];
  calendarEvents: CalendarEvent[];
  bills: Bill[];
  upkeepTasks: UpkeepTask[];
  chores: Chore[];
  choreAssignees: ChoreAssignee[];
  inventoryItems: InventoryItem[];
  assets: Asset[];
  completions?: Completion[];
  billPayments?: BillPayment[];
}

export const PROJECTION_DAYS = 400;
export interface CalendarRange {
  start: string;
  end: string;
}

export function formatChoreCadence(recurrence: Chore['recurrence']): string {
  switch (recurrence) {
    case 'daily': return 'Every day';
    case 'weekly': return 'Every week';
    case 'biweekly': return 'Every 2 weeks';
    case 'monthly': return 'Every month';
  }
}

export function isDisposed(asset: Asset, date = todayIso()): boolean {
  return Boolean(asset.disposedDate && asset.disposedDate <= date);
}

interface RecurrenceStep {
  unit: 'days' | 'months';
  value: number;
  preferredDay?: number;
}

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

/** Calculates only occurrences inside the requested range, anchored to the current due date. */
function projectedDates(
  anchor: string,
  step: RecurrenceStep,
  range: CalendarRange,
  today: string
): { date: string; index: number }[] {
  if (!anchor || !Number.isFinite(step.value) || step.value <= 0) return [];
  const start = range.start > today ? range.start : today;
  const cap = addDays(today, PROJECTION_DAYS);
  const end = range.end < cap ? range.end : cap;
  if (start > end || anchor >= end) return [];

  const at = (index: number) => step.unit === 'days'
    ? addDays(anchor, Math.floor(index * step.value))
    : addMonthsClamped(anchor, index * step.value, step.preferredDay);

  let index = 1;
  if (start > anchor) {
    const distance = step.unit === 'days'
      ? diffDays(anchor, start)
      : monthIndex(start) - monthIndex(anchor);
    index = Math.max(1, Math.floor(distance / step.value) - 1);
  }
  const result: { date: string; index: number }[] = [];
  // A visible range cannot contain more daily occurrences than its number of days.
  const max = Math.max(0, diffDays(start, end)) + 4;
  for (let guard = 0, collected = 0; guard < 1000 && collected <= max; guard++, index++) {
    const date = at(index);
    if (date > end) break;
    if (date < start || date <= anchor) continue;
    if (result.length > 0 && result[result.length - 1].date === date) continue;
    result.push({ date, index });
    collected++;
  }
  return result;
}

export function buildCalendarEntries(data: CalendarData, range?: CalendarRange, today = todayIso()): CalendarEntry[] {
  const list: CalendarEntry[] = [];
  const members = new Map(data.members.map((m) => [m.id, m.name]));

  const add = (
    kind: CalItemKind,
    sourceId: string,
    date: string,
    title: string,
    details: string[],
    memberId: string | null = null,
    rawEvent?: CalendarEvent
  ) => {
    if (!date) return;
    list.push({
      id: kind + '-' + sourceId,
      kind,
      sourceId,
      date,
      time: rawEvent && !rawEvent.allDay ? rawEvent.startTime : null,
      title,
      details: details.filter(Boolean),
      memberId: memberId && members.has(memberId) ? memberId : null,
      rawEvent,
    });
  };

  for (const ev of data.calendarEvents) {
    const time = ev.allDay || !ev.startTime
      ? 'All day'
      : formatTimeRange(ev.startTime, ev.endTime);
    const who = ev.memberId ? members.get(ev.memberId) ?? '' : '';
    add('event', ev.id, ev.date, ev.title, [time, who], ev.memberId, ev);
  }
  for (const b of data.bills) {
    if (isClosedBill(b, data.billPayments)) continue;
    add('bill', b.id, b.nextDueAt, b.payee,
      [formatCurrency(dueAmount(b, data.billPayments)), b.autopay ? 'Autopay' : '']);
  }
  const assetsById = new Map(data.assets.map((a) => [a.id, a]));
  const disposalOf = (task: UpkeepTask) => task.assetId ? assetsById.get(task.assetId)?.disposedDate ?? null : null;
  const stopped = (task: UpkeepTask, date: string) => {
    const disposed = disposalOf(task);
    return Boolean(disposed && disposed <= date);
  };

  for (const t of data.upkeepTasks) {
    if (stopped(t, today)) continue;
    add('upkeep', t.id, t.nextDueAt, t.title, [t.category]);
  }
  for (const c of data.chores) {
    const assignees = assigneesOf(c.id, data.choreAssignees);
    const who = assignees.length > 0
      ? assignees[c.currentAssigneeIndex % assignees.length] ?? null
      : null;
    add('chore', c.id, c.nextDueAt, c.title,
      [(who && members.get(who)) || formatChoreCadence(c.recurrence)], who);
  }
  for (const inv of data.inventoryItems) {
    if (!inv.nextRestockAt) continue;
    add('purchase', inv.id, inv.nextRestockAt, inv.name,
      [inv.preferredStore, inv.unit ? formatQty(inv.quantity, inv.unit) + ' left' : inv.quantity + ' on hand']);
  }
  for (const asset of data.assets) {
    if (!asset.warrantyExpiresAt) continue;
    add('warranty', asset.id, asset.warrantyExpiresAt, asset.name,
      [asset.category, asset.location]);
  }

  if (range) {
    const inRange = (date: string) => Boolean(date && date >= range.start && date <= range.end);
    const payments = (data.billPayments ?? []).filter((p) => !p.deletedAt);
    const paid = new Set(payments.filter((p) => p.dueDate).map((p) => p.billId + '|' + p.dueDate));
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list[i];
      if (entry.kind === 'bill' && paid.has(entry.sourceId + '|' + entry.date)) list.splice(i, 1);
    }
    const base = new Map(list.map((e) => [e.id, e]));

    const project = (
      kind: CalItemKind,
      sourceId: string,
      step: RecurrenceStep,
      extra?: (index: number, entry: CalendarEntry, date: string) => Partial<CalendarEntry> | null
    ) => {
      const current = base.get(kind + '-' + sourceId);
      if (!current) return;
      for (const { date, index } of projectedDates(current.date, step, range, today)) {
        if (kind === 'bill' && paid.has(sourceId + '|' + date)) continue;
        const changes = extra ? extra(index, current, date) : {};
        if (changes === null) continue;
        list.push({
          ...current,
          ...changes,
          id: kind + '-' + sourceId + '-projected-' + date,
          date,
          status: 'projected',
        });
      }
    };

    for (const b of data.bills) {
      if (b.recurrence === 'one-time') continue;
      if (isLoan(b)) {
        const remaining = new Map(
          summarizeLoan(b, data.billPayments ?? [], today).remaining.map((row) => [row.date, row])
        );
        project('bill', b.id, { unit: 'months', value: 1, preferredDay: b.dueDay },
          (_index, _current, date) => {
            const row = remaining.get(date);
            return row ? { details: [formatCurrency(row.paymentCents), b.autopay ? 'Autopay' : ''].filter(Boolean) } : null;
          });
        continue;
      }
      project('bill', b.id, {
        unit: 'months',
        value: b.recurrence === 'monthly' ? 1 : b.recurrence === 'quarterly' ? 3 : 12,
        preferredDay: b.dueDay,
      });
    }
    for (const t of data.upkeepTasks) {
      const step: RecurrenceStep =
        t.intervalUnit === 'days' || t.intervalUnit === 'weeks'
          ? { unit: 'days', value: t.intervalValue * (t.intervalUnit === 'weeks' ? 7 : 1) }
          : { unit: 'months', value: t.intervalValue * (t.intervalUnit === 'years' ? 12 : 1) };
      project('upkeep', t.id, step, (_index, _current, date) => stopped(t, date) ? null : {});
    }
    for (const chore of data.chores) {
      const assignees = assigneesOf(chore.id, data.choreAssignees);
      const step: RecurrenceStep = chore.recurrence === 'monthly'
        ? { unit: 'months', value: 1 }
        : { unit: 'days', value: chore.recurrence === 'daily' ? 1 : chore.recurrence === 'weekly' ? 7 : 14 };
      project('chore', chore.id, step, (index) => {
        if (assignees.length === 0) return {};
        const who = assignees[(chore.currentAssigneeIndex + index) % assignees.length];
        const name = members.get(who);
        return {
          memberId: name ? who : null,
          details: [name || formatChoreCadence(chore.recurrence)],
        };
      });
    }
    for (const inv of data.inventoryItems) {
      if (!inv.cadenceDays) continue;
      project('purchase', inv.id, { unit: 'days', value: inv.cadenceDays },
        () => ({ details: [inv.preferredStore].filter(Boolean) }));
    }

    const choreMap = new Map(data.chores.map((item) => [item.id, item]));
    const taskMap = new Map(data.upkeepTasks.map((item) => [item.id, item]));
    const billMap = new Map(data.bills.map((item) => [item.id, item]));
    for (const p of payments) {
      const bill = billMap.get(p.billId);
      // Version-1 payments did not record a due date; show those on the recorded payment date.
      const date = p.dueDate ?? p.paidAt;
      if (!bill || !inRange(date)) continue;
      list.push({
        id: 'payment-' + p.id,
        kind: 'bill',
        sourceId: bill.id,
        date,
        time: null,
        title: bill.payee,
        details: [formatCurrency(p.amountCents)],
        memberId: null,
        status: 'paid',
      });
    }
    for (const completion of data.completions ?? []) {
      if (completion.deletedAt || !inRange(completion.doneAt)) continue;
      const source = completion.sourceType === 'chore'
        ? choreMap.get(completion.sourceId)
        : taskMap.get(completion.sourceId);
      if (!source) continue;
      const member = completion.memberId ? members.get(completion.memberId) : undefined;
      list.push({
        id: 'completion-' + completion.id,
        kind: completion.sourceType,
        sourceId: source.id,
        date: completion.doneAt,
        time: null,
        title: source.title,
        details: member ? [member] : [],
        memberId: member ? completion.memberId : null,
        status: 'done',
      });
    }
  }

  return list.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.time ?? '').localeCompare(b.time ?? '') ||
      a.title.localeCompare(b.title)
  );
}

/**
 * A member's calendar includes entries assigned to that member and shared
 * household entries (those without an assignee).
 */
export function filterCalendarEntries(
  entries: CalendarEntry[],
  showKinds: Record<CalItemKind, boolean>,
  memberFilter: string
): CalendarEntry[] {
  return entries.filter((entry) => {
    if (!showKinds[entry.kind]) return false;
    if (memberFilter === 'ALL') return true;
    if (memberFilter === 'SHARED') return entry.memberId === null;
    return entry.memberId === memberFilter || entry.memberId === null;
  });
}

/** Agenda keeps the first pending occurrence of each source, plus recorded history. */
export function dedupeAgendaEntries(entries: CalendarEntry[]): CalendarEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (e.kind === 'event' || e.status === 'paid' || e.status === 'done') return true;
    const key = e.kind + '-' + e.sourceId;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function entryCadence(entry: CalendarEntry, data: CalendarData): string {
  if (entry.status === 'paid' || entry.status === 'done') return '';
  switch (entry.kind) {
    case 'chore': {
      const c = data.chores.find((x) => x.id === entry.sourceId);
      return c ? formatChoreCadence(c.recurrence) : '';
    }
    case 'upkeep': {
      const t = data.upkeepTasks.find((x) => x.id === entry.sourceId);
      return t ? formatInterval(t.intervalValue, t.intervalUnit) : '';
    }
    case 'bill': {
      const b = data.bills.find((x) => x.id === entry.sourceId);
      if (!b) return '';
      return b.recurrence === 'one-time' ? '' : formatBillCadence(b.recurrence);
    }
    case 'purchase': {
      const i = data.inventoryItems.find((x) => x.id === entry.sourceId);
      return i?.cadenceDays ? formatCadence(i.cadenceDays) : '';
    }
    default:
      return '';
  }
}

export function sourceOfEntry(entry: CalendarEntry): CalendarSource {
  const sections: Record<CalItemKind, NavSection> = {
    event: 'calendar',
    bill: 'bills',
    upkeep: 'upkeep',
    chore: 'chores',
    purchase: 'stuff',
    warranty: 'stuff',
  };
  return { section: sections[entry.kind], kind: entry.kind, id: entry.sourceId };
}

export function sourceLabel(kind: CalItemKind): string {
  switch (kind) {
    case 'event': return 'Edit event';
    case 'bill': return 'Open bill';
    case 'upkeep': return 'Open task';
    case 'chore': return 'Open chore';
    case 'purchase': return 'Open inventory';
    case 'warranty': return 'Open asset';
  }
}

export function kindLabel(kind: CalItemKind): string {
  switch (kind) {
    case 'event': return 'Event';
    case 'bill': return 'Bill';
    case 'upkeep': return 'Upkeep';
    case 'chore': return 'Chore';
    case 'purchase': return 'Buy';
    case 'warranty': return 'Warranty ends';
  }
}
