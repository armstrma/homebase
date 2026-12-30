import type { Asset, Bill, CalendarEvent, Chore, InventoryItem, UpkeepTask } from '../types/models';
import { addDays, formatCurrency } from './dates';

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function isoToIcsDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function isoTimeToIcs(iso: string, time: string): string {
  const [h, m] = time.split(':');
  return `${isoToIcsDate(iso)}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
}

export function buildIcsExport(input: {
  householdName: string;
  events: CalendarEvent[];
  bills: Bill[];
  upkeepTasks: UpkeepTask[];
  chores: Chore[];
  inventoryItems?: InventoryItem[];
  assets?: Asset[];
}): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Homebase//Household Management//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcs(input.householdName)}`,
  ];

  for (const ev of input.events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:event-${ev.id}@homebase.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (ev.allDay || !ev.startTime) {
      lines.push(`DTSTART;VALUE=DATE:${isoToIcsDate(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${isoToIcsDate(addDays(ev.date, 1))}`);
    } else {
      lines.push(`DTSTART:${isoTimeToIcs(ev.date, ev.startTime)}`);
      const endTime = ev.endTime || ev.startTime;
      lines.push(`DTEND:${isoTimeToIcs(ev.date, endTime)}`);
    }
    lines.push(`SUMMARY:${escapeIcs(ev.title)}`);
    lines.push('CATEGORIES:Event');
    if (ev.notes) lines.push(`DESCRIPTION:${escapeIcs(ev.notes)}`);
    lines.push('END:VEVENT');
  }

  for (const b of input.bills) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:bill-${b.id}@homebase.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${isoToIcsDate(b.nextDueAt)}`);
    lines.push(`DTEND;VALUE=DATE:${isoToIcsDate(addDays(b.nextDueAt, 1))}`);
    lines.push('SUMMARY:' + escapeIcs(b.payee));
    lines.push('CATEGORIES:Bill');
    lines.push('DESCRIPTION:' + escapeIcs([formatCurrency(b.amountCents), b.autopay ? 'Autopay enabled.' : '', b.notes].filter(Boolean).join(' ')));
    lines.push('END:VEVENT');
  }

  for (const t of input.upkeepTasks) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:upkeep-${t.id}@homebase.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${isoToIcsDate(t.nextDueAt)}`);
    lines.push(`DTEND;VALUE=DATE:${isoToIcsDate(addDays(t.nextDueAt, 1))}`);
    lines.push('SUMMARY:' + escapeIcs(t.title));
    lines.push('CATEGORIES:Upkeep');
    if (t.notes) lines.push(`DESCRIPTION:${escapeIcs(t.notes)}`);
    lines.push('END:VEVENT');
  }

  for (const c of input.chores) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:chore-${c.id}@homebase.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${isoToIcsDate(c.nextDueAt)}`);
    lines.push(`DTEND;VALUE=DATE:${isoToIcsDate(addDays(c.nextDueAt, 1))}`);
    lines.push('SUMMARY:' + escapeIcs(c.title));
    lines.push('CATEGORIES:Chore');
    if (c.notes) lines.push(`DESCRIPTION:${escapeIcs(c.notes)}`);
    lines.push('END:VEVENT');
  }

  const extra = [
    ...(input.inventoryItems ?? [])
      .filter((inv) => inv.nextRestockAt)
      .map((inv) => ({ uid: 'purchase-' + inv.id, date: inv.nextRestockAt!, title: inv.name, category: 'Buy', notes: inv.notes })),
    ...(input.assets ?? [])
      .filter((asset) => asset.warrantyExpiresAt)
      .map((asset) => ({ uid: 'warranty-' + asset.id, date: asset.warrantyExpiresAt!, title: asset.name, category: 'Warranty ends', notes: asset.notes })),
  ];
  for (const item of extra) {
    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + item.uid + '@homebase.local');
    lines.push('DTSTAMP:' + nowStamp);
    lines.push('DTSTART;VALUE=DATE:' + isoToIcsDate(item.date));
    lines.push('DTEND;VALUE=DATE:' + isoToIcsDate(addDays(item.date, 1)));
    lines.push('SUMMARY:' + escapeIcs(item.title));
    lines.push('CATEGORIES:' + item.category);
    if (item.notes) lines.push('DESCRIPTION:' + escapeIcs(item.notes));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function triggerDownload(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
