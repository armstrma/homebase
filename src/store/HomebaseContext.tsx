import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
import {
  RESTOCK_ENTITIES,
  addInventoryLine,
  deleteWithHistory,
  deletionEntities,
  reconcileRestocks,
  restoreDeletion,
  setGroceryChecked,
  type Deletion,
} from '../lib/restock';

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
  adjustInventoryQuantity: (item: InventoryItem, delta: number) => Promise<void>;
  deletion: Deletion | null;
  undoDeletion: () => Promise<void>;
  dismissDeletion: () => void;
  storageError: string | null;
  dismissStorageError: () => void;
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

  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const refreshSequence = useRef(0);
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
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

    if (sequence !== refreshSequence.current) return;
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
    let active = true;
    let running = false;
    let rerun = false;

    const report = () => {
      if (active) setStorageError('Could not save or load household data. Reload the page and try again.');
    };

    const syncRestocks = async () => {
      if (running) {
        rerun = true;
        return;
      }
      running = true;
      try {
        do {
          rerun = false;
          await store.transact(RESTOCK_ENTITIES, (tx) => reconcileRestocks(tx, todayIso()));
        } while (rerun && active);
      } catch {
        report();
      } finally {
        running = false;
      }
    };

    void refresh().catch(report);
    void syncRestocks();
    const unsubscribe = store.subscribe(() => {
      void refresh().catch(report);
      void syncRestocks();
    });

    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        void refresh().catch(report);
        void syncRestocks();
      }
    };
    let lastDay = todayIso();
    const timer = window.setInterval(() => {
      if (todayIso() !== lastDay) {
        lastDay = todayIso();
        void syncRestocks();
      }
    }, 60_000);

    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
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
        if (entity === 'inventoryItems') {
          const current = existing as unknown as InventoryItem;
          const next = merged as unknown as InventoryItem;
          if (current.restockCycle) next.restockCycle = current.restockCycle;
        }
        return store.upsert(entity, merged);
      }
    }
    const base = createBaseRecord(household.id);
    const created = { ...data, ...base } as EntityMap[K];
    return store.upsert(entity, created);
  }, [state.household, store]);

  const deleteRecord = useCallback(async <K extends EntityName>(entity: K, id: string) => {
    try {
      const result = await store.transact(deletionEntities(entity), (tx) => deleteWithHistory(tx, entity, id));
      if (result) setDeletion(result);
    } catch (error) {
      setStorageError('Could not delete the item. Try deleting it again.');
      throw error;
    }
  }, [store]);

  const undoDeletion = useCallback(async () => {
    if (!deletion) return;
    try {
      const entities = Array.from(new Set(deletion.records.map((r) => r.entity)));
      if (entities.includes('groceryItems') && !entities.includes('inventoryItems')) {
        entities.push('inventoryItems');
      }
      await store.transact(entities, (tx) => restoreDeletion(tx, deletion, todayIso()));
      setDeletion(null);
    } catch {
      setStorageError('Could not restore the deleted item. Try Undo again.');
    }
  }, [deletion, store]);

  const toggleGroceryItem = useCallback(async (item: GroceryItem) => {
    try {
      await store.transact(RESTOCK_ENTITIES, (tx) =>
        setGroceryChecked(tx, item.id, !item.checked, todayIso())
      );
    } catch {
      setStorageError('Could not update the grocery item or its inventory. Try again.');
    }
  }, [store]);

  const clearCheckedGroceries = useCallback(async () => {
    const now = new Date().toISOString();
    try {
      await store.transact(['groceryItems'], (tx) => {
        for (const g of tx.list('groceryItems')) {
          if (g.checked) tx.put('groceryItems', { ...g, deletedAt: now });
        }
      });
    } catch {
      setStorageError('Could not clear checked grocery items. Try again.');
    }
  }, [store]);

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
    try {
      await store.transact(RESTOCK_ENTITIES, (tx) => addInventoryLine(tx, item.id, todayIso()));
    } catch {
      setStorageError('Could not add the item to the grocery list. Try again.');
    }
  }, [store]);

  const adjustInventoryQuantity = useCallback(async (item: InventoryItem, delta: number) => {
    try {
      await store.transact(['inventoryItems'], (tx) => {
        const current = tx.get('inventoryItems', item.id);
        if (!current || current.deletedAt) return;
        tx.put('inventoryItems', {
          ...current,
          quantity: Math.max(0, Math.round((current.quantity + delta) * 1000) / 1000),
        });
      });
    } catch {
      setStorageError('Could not update the inventory quantity. Try again.');
    }
  }, [store]);

  const markInventoryRestocked = useCallback(async (item: InventoryItem, newQty: number) => {
    const today = todayIso();
    try {
      await store.transact(['inventoryItems'], (tx) => {
        const current = tx.get('inventoryItems', item.id);
        if (!current || current.deletedAt) return;
        // Apply the requested change to the latest stored quantity.
        const delta = newQty - item.quantity;
        tx.put('inventoryItems', {
          ...current,
          quantity: Math.max(0, current.quantity + delta),
          lastPurchasedAt: today,
          nextRestockAt: current.cadenceDays ? addDays(today, current.cadenceDays) : current.nextRestockAt,
        });
      });
    } catch {
      setStorageError('Could not update the inventory quantity. Try again.');
    }
  }, [store]);

  const loadDemoHousehold = useCallback(async () => {
    const household = state.household ?? (await store.getHousehold());
    const snapshot = buildDemoSnapshot(household.id);
    await store.importSnapshot(snapshot);
    setDeletion(null);
  }, [state.household, store]);

  const exportSnapshot = useCallback(() => store.exportSnapshot(), [store]);
  const importSnapshot = useCallback(async (snapshot: HouseholdSnapshot) => {
    await store.importSnapshot(snapshot);
    setDeletion(null);
  }, [store]);
  const clearAllData = useCallback(async () => {
    await store.clearAll();
    setDeletion(null);
  }, [store]);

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
        adjustInventoryQuantity,
        markInventoryRestocked,
        deletion,
        undoDeletion,
        dismissDeletion: () => setDeletion(null),
        storageError,
        dismissStorageError: () => setStorageError(null),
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
