import type {
  Asset,
  Bill,
  CalendarEvent,
  Chore,
  ChoreAssignee,
  InventoryItem,
  Member,
  NavSection,
  UpkeepTask,
} from '../types/models';
import { formatCurrency, formatTimeRange } from './dates';
import { assigneesOf } from './activity';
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
}

export function buildCalendarEntries(data: CalendarData): CalendarEntry[] {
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
    add('bill', b.id, b.nextDueAt, b.payee,
      [formatCurrency(b.amountCents), b.autopay ? 'Autopay' : '']);
  }
  for (const t of data.upkeepTasks) {
    add('upkeep', t.id, t.nextDueAt, t.title, [t.category]);
  }
  for (const c of data.chores) {
    const assignees = assigneesOf(c.id, data.choreAssignees);
    const who = assignees.length > 0
      ? assignees[c.currentAssigneeIndex % assignees.length] ?? null
      : null;
    add('chore', c.id, c.nextDueAt, c.title,
      [(who && members.get(who)) || c.recurrence], who);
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
