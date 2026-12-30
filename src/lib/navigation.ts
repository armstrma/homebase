import { createContext, useContext, useEffect, useRef } from 'react';
import type { NavSection } from '../types/models';
import type { CalItemKind, CalendarSource } from './calendar';

export interface Route {
  section: NavSection;
  source: CalendarSource | null;
}

const SECTIONS: NavSection[] = ['today', 'calendar', 'lists', 'upkeep', 'chores', 'bills', 'stuff', 'insights', 'settings'];
const KIND_SECTION: Record<CalItemKind, NavSection> = {
  event: 'calendar',
  bill: 'bills',
  upkeep: 'upkeep',
  chore: 'chores',
  purchase: 'stuff',
  warranty: 'stuff',
};

export function parseRoute(hash: string): Route {
  const [sectionPart, kindPart, idPart] = hash.replace(/^#\/?/, '').split('/');
  const section = SECTIONS.includes(sectionPart as NavSection) ? (sectionPart as NavSection) : 'today';
  const kind = kindPart as CalItemKind;
  if (idPart && Object.prototype.hasOwnProperty.call(KIND_SECTION, kind) && KIND_SECTION[kind] === section) {
    return { section, source: { section, kind, id: idPart } };
  }
  return { section, source: null };
}

export function routeHash(section: NavSection, source?: CalendarSource): string {
  return '#/' + section + (source ? '/' + source.kind + '/' + source.id : '');
}

export interface NavigationValue {
  route: Route;
  navigate: (section: NavSection) => void;
  openSource: (source: CalendarSource) => void;
  clearSource: () => void;
}

export const NavigationContext = createContext<NavigationValue | null>(null);

export function useNavigation(): NavigationValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used within NavigationContext');
  return ctx;
}

/** Opens the record named in the URL once, when that route is active. */
export function useFocusedRecord<T extends { id: string }>(
  kinds: CalItemKind[],
  records: T[],
  open: (record: T, kind: CalItemKind) => void
): () => void {
  const { route, clearSource } = useNavigation();
  const source = route.source;
  const matches = source !== null && kinds.includes(source.kind);
  const key = matches ? source.kind + '/' + source.id : null;
  const handled = useRef<string | null>(null);
  const record = matches ? records.find((r) => r.id === source.id) : undefined;

  useEffect(() => {
    if (!key) {
      handled.current = null;
      return;
    }
    if (handled.current === key || !record || !source) return;
    handled.current = key;
    open(record, source.kind);
    // Consume the link so closing and reopening the same record works.
    clearSource();
  });

  return clearSource;
}
