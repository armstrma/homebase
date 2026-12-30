import type { BillRecurrence, ChoreRecurrence, IntervalUnit } from '../types/models';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function addMonthsClamped(iso: string, months: number, preferredDay?: number): string {
  const d = parseIsoDate(iso);
  const targetMonth = d.getMonth() + months;
  const targetYear = d.getFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const day = preferredDay ?? d.getDate();
  const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  return toIsoDate(new Date(targetYear, normalizedMonth, Math.min(day, maxDay), 12, 0, 0, 0));
}

export function addInterval(iso: string, value: number, unit: IntervalUnit): string {
  switch (unit) {
    case 'days':
      return addDays(iso, value);
    case 'weeks':
      return addDays(iso, value * 7);
    case 'months':
      return addMonthsClamped(iso, value);
    case 'years':
      return addMonthsClamped(iso, value * 12);
  }
}

export function nextChoreDueDate(fromIso: string, recurrence: ChoreRecurrence): string {
  switch (recurrence) {
    case 'daily':
      return addDays(fromIso, 1);
    case 'weekly':
      return addDays(fromIso, 7);
    case 'biweekly':
      return addDays(fromIso, 14);
    case 'monthly':
      return addMonthsClamped(fromIso, 1);
  }
}

export function nextBillDueDate(fromIso: string, recurrence: BillRecurrence, dueDay: number): string {
  switch (recurrence) {
    case 'monthly':
      return addMonthsClamped(fromIso, 1, dueDay);
    case 'quarterly':
      return addMonthsClamped(fromIso, 3, dueDay);
    case 'annual':
      return addMonthsClamped(fromIso, 12, dueDay);
    case 'one-time':
      return fromIso;
  }
}

export function computeInitialBillDueDate(dueDay: number, fromIso = todayIso()): string {
  const d = parseIsoDate(fromIso);
  const maxThisMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const candidate = new Date(d.getFullYear(), d.getMonth(), Math.min(dueDay, maxThisMonth), 12, 0, 0, 0);
  if (toIsoDate(candidate) >= fromIso) {
    return toIsoDate(candidate);
  }
  return addMonthsClamped(fromIso, 1, dueDay);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = parseIsoDate(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatCompactDate(iso: string): string {
  const d = parseIsoDate(iso);
  const currentYear = new Date().getFullYear();
  if (d.getFullYear() === currentYear) {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1, 12, 0, 0, 0).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatRelativeDue(dueIso: string, refIso = todayIso()): { label: string; status: 'overdue' | 'today' | 'soon' | 'upcoming' } {
  const delta = diffDays(refIso, dueIso);
  if (delta < 0) {
    const abs = Math.abs(delta);
    return { label: abs === 1 ? '1 day overdue' : `${abs} days overdue`, status: 'overdue' };
  }
  if (delta === 0) return { label: 'Due today', status: 'today' };
  if (delta === 1) return { label: 'Due tomorrow', status: 'soon' };
  if (delta <= 7) return { label: `In ${delta} days`, status: 'soon' };
  return { label: formatCompactDate(dueIso), status: 'upcoming' };
}

export function getMonthGrid(year: number, monthIndex: number): { date: string; inMonth: boolean }[] {
  const first = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const startDow = first.getDay(); // 0 = Sun
  const start = new Date(year, monthIndex, 1 - startDow, 12, 0, 0, 0);
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0, 0);
    cells.push({
      date: toIsoDate(cur),
      inMonth: cur.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function formatCurrency(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents) / 100;
  const formatted = abs.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return negative ? `-${formatted}` : formatted;
}

export function formatWholeCurrency(cents: number): string {
  const abs = Math.round(cents / 100);
  return abs.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

export function parseDollarsToCents(input: string): number {
  const cleaned = input.replace(/[^0-9.-]/g, '');
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

export function formatTimeRange(start: string, end: string | null): string {
  const toDate = (value: string) => {
    const [h, m] = value.split(':').map(Number);
    return new Date(2026, 0, 1, h || 0, m || 0);
  };
  const from = toDate(start);
  if (!end) return timeFormat.format(from);
  const to = toDate(end);
  if (to < from) return timeFormat.format(from) + ' – ' + timeFormat.format(to);
  return timeFormat.formatRange(from, to);
}

export function formatInterval(value: number, unit: IntervalUnit): string {
  if ((unit === 'days' && value === 365) || (unit === 'months' && value === 12)) return 'Every year';
  if (value === 1) return 'Every ' + unit.slice(0, -1);
  return 'Every ' + value + ' ' + unit;
}

export function formatBillCadence(recurrence: BillRecurrence): string {
  switch (recurrence) {
    case 'monthly': return 'Every month';
    case 'quarterly': return 'Every 3 months';
    case 'annual': return 'Every year';
    case 'one-time': return 'One-time';
  }
}

export function formatCadence(days: number): string {
  if (days > 0 && days % 30 === 0) return formatInterval(days / 30, 'months');
  if (days > 0 && days % 7 === 0) return formatInterval(days / 7, 'weeks');
  if (days === 365) return 'Every year';
  return formatInterval(days, 'days');
}
