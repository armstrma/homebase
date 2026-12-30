import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  Asset,
  Bill,
  CalendarEvent,
  Chore,
  EntityMap,
  EntityName,
  GroceryItem,
  Household,
  HouseholdSnapshot,
  InventoryItem,
  Member,
  ThemeMode,
  UpkeepTask,
} from '../types/models';
import { addDays, addInterval, nextBillDueDate, nextChoreDueDate, todayIso } from '../lib/dates';
import { buildDemoSnapshot } from '../lib/demoData';
import { createBaseRecord, defaultDataStore, type DataStore } from './dataStore';

interface HomebaseState {
  loading: boolean;
  household: Household | null;
  theme: ThemeMode;
  members: Member[];
  calendarEvents: CalendarEvent[];
  groceryItems: GroceryItem[];
  upkeepTasks: UpkeepTask[];
  chores: Chore[];
  bills: Bill[];
  inventoryItems: InventoryItem[];
  assets: Asset[];
}

interface HomebaseContextValue extends HomebaseState {
  setTheme: (mode: ThemeMode) => Promise<void>;
  updateHouseholdName: (name: string) => Promise<void>;
  saveRecord: <K extends EntityName>(
    entity: K,
    data: Omit<EntityMap[K], 'id' | 'householdId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<EntityMap[K]>;
  deleteRecord: <K extends EntityName>(entity: K, id: string) => Promise<void>;
  toggleGroceryItem: (item: GroceryItem) => Promise<void>;
  clearCheckedGroceries: () => Promise<void>;
  completeUpkeepTask: (task: UpkeepTask, note?: string, doneAt?: string) => Promise<void>;
  completeChore: (chore: Chore, doneAt?: string) => Promise<void>;
  markBillPaid: (bill: Bill, amountCents?: number, note?: string, paidAt?: string) => Promise<void>;
  addInventoryToGrocery: (item: InventoryItem) => Promise<void>;
  markInventoryRestocked: (item: InventoryItem, newQty: number) => Promise<void>;
  loadDemoHousehold: () => Promise<void>;
  exportSnapshot: () => Promise<HouseholdSnapshot>;
  importSnapshot: (snapshot: HouseholdSnapshot) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const HomebaseContext = createContext<HomebaseContextValue | null>(null);

export const HomebaseProvider: React.FC<{ store?: DataStore; children: React.ReactNode }> = ({
  store = defaultDataStore,
  children,
}) => {
  const [state, setState] = useState<HomebaseState>({
    loading: true,
    household: null,
    theme: 'system',
    members: [],
    calendarEvents: [],
    groceryItems: [],
    upkeepTasks: [],
    chores: [],
    bills: [],
    inventoryItems: [],
    assets: [],
  });

  const refresh = useCallback(async () => {
    const [
      household,
      theme,
      members,
      calendarEvents,
      groceryItems,
      upkeepTasks,
      chores,
      bills,
      inventoryItems,
      assets,
    ] = await Promise.all([
      store.getHousehold(),
      store.getTheme(),
      store.list('members'),
      store.list('calendarEvents'),
      store.list('groceryItems'),
      store.list('upkeepTasks'),
      store.list('chores'),
      store.list('bills'),
      store.list('inventoryItems'),
      store.list('assets'),
    ]);

    setState({
      loading: false,
      household,
      theme,
      members,
      calendarEvents,
      groceryItems,
      upkeepTasks,
      chores,
      bills,
      inventoryItems,
      assets,
    });
  }, [store]);

  useEffect(() => {
    void refresh();
    return store.subscribe(() => {
      void refresh();
    });
  }, [store, refresh]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', state.theme);
    }
  }, [state.theme]);

  const setTheme = useCallback(async (mode: ThemeMode) => {
    await store.setTheme(mode);
  }, [store]);

  const updateHouseholdName = useCallback(async (name: string) => {
    await store.updateHousehold({ name: name.trim() || 'My Household' });
  }, [store]);

  const saveRecord = useCallback(async <K extends EntityName>(
    entity: K,
    data: Omit<EntityMap[K], 'id' | 'householdId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ): Promise<EntityMap[K]> => {
    const household = state.household ?? (await store.getHousehold());
    if (data.id) {
      const existing = await store.get(entity, data.id);
      if (existing) {
        const merged = { ...existing, ...data, deletedAt: null } as EntityMap[K];
        return store.upsert(entity, merged);
      }
    }
    const base = createBaseRecord(household.id);
    const created = { ...data, ...base } as EntityMap[K];
    return store.upsert(entity, created);
  }, [state.household, store]);

  const deleteRecord = useCallback(async <K extends EntityName>(entity: K, id: string) => {
    await store.softDelete(entity, id);
  }, [store]);

  const toggleGroceryItem = useCallback(async (item: GroceryItem) => {
    await store.upsert('groceryItems', { ...item, checked: !item.checked });
  }, [store]);

  const clearCheckedGroceries = useCallback(async () => {
    const checked = state.groceryItems.filter((g) => g.checked);
    await Promise.all(checked.map((g) => store.softDelete('groceryItems', g.id)));
  }, [state.groceryItems, store]);

  const completeUpkeepTask = useCallback(async (task: UpkeepTask, note = '', doneAt = todayIso()) => {
    const nextDue = addInterval(doneAt, task.intervalValue, task.intervalUnit);
    const entry = { id: crypto.randomUUID(), doneAt, note: note.trim() };
    await store.upsert('upkeepTasks', {
      ...task,
      lastDoneAt: doneAt,
      nextDueAt: nextDue,
      history: [entry, ...task.history].slice(0, 50),
    });
  }, [store]);

  const completeChore = useCallback(async (chore: Chore, doneAt = todayIso()) => {
    const currentMemberId = chore.assigneeIds.length > 0
      ? chore.assigneeIds[chore.currentAssigneeIndex % chore.assigneeIds.length]
      : null;
    const nextIndex = chore.assigneeIds.length > 1
      ? (chore.currentAssigneeIndex + 1) % chore.assigneeIds.length
      : 0;
    const nextDue = nextChoreDueDate(doneAt, chore.recurrence);
    const entry = { id: crypto.randomUUID(), doneAt, memberId: currentMemberId };
    await store.upsert('chores', {
      ...chore,
      lastCompletedAt: doneAt,
      nextDueAt: nextDue,
      currentAssigneeIndex: nextIndex,
      history: [entry, ...chore.history].slice(0, 50),
    });
  }, [store]);

  const markBillPaid = useCallback(async (bill: Bill, amountCents = bill.amountCents, note = '', paidAt = todayIso()) => {
    const entry = { id: crypto.randomUUID(), paidAt, amountCents, note: note.trim() };
    const nextDue = bill.recurrence === 'one-time'
      ? bill.nextDueAt
      : nextBillDueDate(bill.nextDueAt, bill.recurrence, bill.dueDay);
    await store.upsert('bills', {
      ...bill,
      nextDueAt: nextDue,
      paymentHistory: [entry, ...bill.paymentHistory].slice(0, 60),
    });
  }, [store]);

  const addInventoryToGrocery = useCallback(async (item: InventoryItem) => {
    const household = state.household ?? (await store.getHousehold());
    const existing = state.groceryItems.find(
      (g) => !g.checked && (g.inventoryItemId === item.id || g.name.toLowerCase() === item.name.toLowerCase())
    );
    if (existing) return;
    const base = createBaseRecord(household.id);
    await store.upsert('groceryItems', {
      ...base,
      name: item.name,
      quantity: item.unit ? `1 ${item.unit}` : '1',
      store: item.preferredStore || 'Other',
      checked: false,
      inventoryItemId: item.id,
      notes: item.location ? `For ${item.location}` : '',
    });
  }, [state.household, state.groceryItems, store]);

  const markInventoryRestocked = useCallback(async (item: InventoryItem, newQty: number) => {
    const today = todayIso();
    const nextRestock = item.cadenceDays ? addDays(today, item.cadenceDays) : item.nextRestockAt;
    await store.upsert('inventoryItems', {
      ...item,
      quantity: Math.max(0, newQty),
      lastPurchasedAt: today,
      nextRestockAt: nextRestock,
    });
  }, [store]);

  const loadDemoHousehold = useCallback(async () => {
    const household = state.household ?? (await store.getHousehold());
    const snapshot = buildDemoSnapshot(household.id);
    await store.importSnapshot(snapshot);
  }, [state.household, store]);

  const exportSnapshot = useCallback(() => store.exportSnapshot(), [store]);
  const importSnapshot = useCallback((snapshot: HouseholdSnapshot) => store.importSnapshot(snapshot), [store]);
  const clearAllData = useCallback(() => store.clearAll(), [store]);

  return (
    <HomebaseContext.Provider
      value={{
        ...state,
        setTheme,
        updateHouseholdName,
        saveRecord,
        deleteRecord,
        toggleGroceryItem,
        clearCheckedGroceries,
        completeUpkeepTask,
        completeChore,
        markBillPaid,
        addInventoryToGrocery,
        markInventoryRestocked,
        loadDemoHousehold,
        exportSnapshot,
        importSnapshot,
        clearAllData,
      }}
    >
      {children}
    </HomebaseContext.Provider>
  );
};

export function useHomebase(): HomebaseContextValue {
  const ctx = useContext(HomebaseContext);
  if (!ctx) throw new Error('useHomebase must be used within HomebaseProvider');
  return ctx;
}
