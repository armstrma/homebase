import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  Asset,
  Bill,
  BillPayment,
  CalendarEvent,
  ChoreAssignee,
  Completion,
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
import { addDays, todayIso } from '../lib/dates';
import {
  ACTIVITY_ENTITIES,
  completeRoutine,
  editBill,
  payBill,
  type BillChanges,
  undoActivity,
  writeAssignees,
  type ActivityUndo,
  type Shortage,
} from '../lib/activity';
import { buildDemoSnapshot } from '../lib/demoData';
import { createBaseRecord, defaultDataStore, touchRecord, type DataStore } from './dataStore';
import {
  RESTOCK_ENTITIES,
  addInventoryLine,
  clearCheckedGroceryLines,
  deleteWithHistory,
  deletionEntities,
  reconcileRestocks,
  restoreDeletion,
  setGroceryChecked,
  validateSupplyLink,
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
  completions: Completion[];
  billPayments: BillPayment[];
  choreAssignees: ChoreAssignee[];
}

type SaveData<K extends EntityName> =
  Omit<EntityMap[K], 'id' | 'householdId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string };

interface HomebaseContextValue extends HomebaseState {
  setTheme: (mode: ThemeMode) => Promise<void>;
  updateHouseholdName: (name: string) => Promise<void>;
  updateHouseholdReserve: (
    patch: Partial<Pick<Household, 'reserveBalanceCents' | 'reserveBalanceAsOf' | 'reserveInflationPercent'>>
  ) => Promise<void>;
  saveRecord: <K extends EntityName>(
    entity: K,
    data: Omit<EntityMap[K], 'id' | 'householdId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
  ) => Promise<EntityMap[K]>;
  updateBill: (id: string, data: BillChanges) => Promise<Bill>;
  saveChore: (data: SaveData<'chores'>, assigneeIds: string[]) => Promise<Chore>;
  deleteRecord: <K extends EntityName>(entity: K, id: string) => Promise<void>;
  toggleGroceryItem: (item: GroceryItem) => Promise<void>;
  clearCheckedGroceries: () => Promise<void>;
  completeUpkeepTask: (task: UpkeepTask, note?: string, doneAt?: string, inlineShortage?: boolean) => Promise<void>;
  completeChore: (chore: Chore, doneAt?: string) => Promise<void>;
  markBillPaid: (bill: Bill, amountCents?: number, note?: string, paidAt?: string) => Promise<void>;
  addInventoryToGrocery: (item: InventoryItem) => Promise<void>;
  adjustInventoryQuantity: (item: InventoryItem, delta: number) => Promise<void>;
  deletion: { label: string } | null;
  shortage: (Shortage & { resolve: (confirmed: boolean) => void; inline?: boolean }) | null;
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

const SAVE_LABELS: Record<EntityName, string> = {
  members: 'member',
  calendarEvents: 'event',
  groceryItems: 'grocery item',
  upkeepTasks: 'upkeep task',
  chores: 'chore',
  bills: 'bill',
  inventoryItems: 'inventory item',
  assets: 'asset',
  completions: 'completion',
  billPayments: 'bill payment',
  choreAssignees: 'chore assignment',
};

const HomebaseContext = createContext<HomebaseContextValue | null>(null);

type UndoState =
  | { type: 'deletion'; deletion: Deletion; label: string }
  | { type: 'activity'; activity: ActivityUndo; label: string };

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
  completions: [],
  billPayments: [],
  choreAssignees: [],
  });

  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [shortage, setShortage] = useState<(Shortage & { resolve: (confirmed: boolean) => void; inline?: boolean }) | null>(null);
  const pendingActions = useRef(new Map<string, string>());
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
      completions,
      billPayments,
      choreAssignees,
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
      store.list('completions'),
      store.list('billPayments'),
      store.list('choreAssignees'),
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
      completions,
      billPayments,
      choreAssignees,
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

  const updateHouseholdReserve = useCallback(async (
    patch: Partial<Pick<Household, 'reserveBalanceCents' | 'reserveBalanceAsOf' | 'reserveInflationPercent'>>
  ) => {
    await store.updateHousehold(patch);
  }, [store]);

  const saveRecord = useCallback(async <K extends EntityName>(
    entity: K,
    data: SaveData<K>
  ): Promise<EntityMap[K]> => {
    const deletedMessage = 'The ' + SAVE_LABELS[entity] + ' was deleted.';
    const requireActive = (existing: EntityMap[K] | null) => {
      if (data.id && (!existing || existing.deletedAt)) throw new Error(deletedMessage);
    };
    try {
      const household = state.household ?? (await store.getHousehold());
      if (entity === 'upkeepTasks') {
        return await store.transact(['upkeepTasks', 'inventoryItems'], (tx) => {
          const input = data as unknown as SaveData<'upkeepTasks'>;
          const existing = input.id ? tx.get('upkeepTasks', input.id) : null;
          if (input.id && (!existing || existing.deletedAt)) throw new Error(deletedMessage);
          const record = validateSupplyLink(tx, (
            existing ? { ...existing, ...input, deletedAt: null } : { ...input, ...createBaseRecord(household.id) }
          ) as UpkeepTask);
          tx.put('upkeepTasks', record);
          return record as unknown as EntityMap[K];
        });
      }
      if (entity === 'bills') {
        return await store.transact(['bills', 'assets'], (tx) => {
          const input = data as unknown as SaveData<'bills'>;
          const existing = input.id ? tx.get('bills', input.id) : null;
          if (input.id && (!existing || existing.deletedAt)) throw new Error(deletedMessage);
          const record: Bill = existing
            ? { ...existing, ...input, deletedAt: null }
            : { type: 'regular', loan: null, assetId: null, ...input, ...createBaseRecord(household.id) };
          if (record.assetId) {
            const asset = tx.get('assets', record.assetId);
            if (!asset || asset.deletedAt || asset.householdId !== record.householdId) record.assetId = null;
          }
          tx.put('bills', record);
          return record as unknown as EntityMap[K];
        });
      }
      if (data.id) {
        const id = data.id;
        return await store.transact([entity], (tx) => {
          const existing = tx.get(entity, id);
          requireActive(existing);
          const merged = touchRecord({ ...existing!, ...data, deletedAt: null } as EntityMap[K]);
          if (entity === 'inventoryItems') {
            const current = existing as unknown as InventoryItem;
            const next = merged as unknown as InventoryItem;
            if (current.restockCycle) next.restockCycle = current.restockCycle;
          }
          tx.put(entity, merged);
          return merged;
        });
      }
      const base = createBaseRecord(household.id);
      const created = { ...data, ...base } as EntityMap[K];
      return await store.upsert(entity, created);
    } catch (error) {
      setStorageError(
        error instanceof Error && error.message === deletedMessage
          ? 'Could not save the ' + SAVE_LABELS[entity] + ' because it was deleted. Your changes are still in the form.'
          : 'Could not save the ' + SAVE_LABELS[entity] + '. Your changes are still in the form. Try again.'
      );
      throw error;
    }
  }, [state.household, store]);

  const saveChore = useCallback(async (data: SaveData<'chores'>, assigneeIds: string[]): Promise<Chore> => {
    try {
      const household = state.household ?? (await store.getHousehold());
      return await store.transact(['chores', 'choreAssignees', 'inventoryItems'], (tx) => {
        const existing = data.id ? tx.get('chores', data.id) : null;
        if (data.id && (!existing || existing.deletedAt)) throw new Error('The chore was deleted.');
        const chore = validateSupplyLink(tx, (
          existing ? { ...existing, ...data, deletedAt: null } : { ...data, ...createBaseRecord(household.id) }
        ) as Chore);
        tx.put('chores', chore);
        writeAssignees(tx, chore, assigneeIds);
        return chore;
      });
    } catch (error) {
      setStorageError(
        error instanceof Error && error.message === 'The chore was deleted.'
          ? 'Could not save the chore because it was deleted. Your changes are still in the form.'
          : 'Could not save the chore. Your changes are still in the form. Try again.'
      );
      throw error;
    }
  }, [state.household, store]);

  const updateBill = useCallback(
    async (id: string, data: BillChanges): Promise<Bill> => {
      try {
        return await store.transact(['bills', 'billPayments', 'assets'], (tx) => editBill(tx, id, data));
      } catch (error) {
        setStorageError(
          error instanceof Error && error.message === 'The bill was deleted.'
            ? 'Could not save the bill because it was deleted. Your changes are still in the form.'
            : 'Could not save the bill. Your changes are still in the form. Try again.'
        );
        throw error;
      }
    },
    [store]
  );

  const deleteRecord = useCallback(async <K extends EntityName>(entity: K, id: string) => {
    try {
      const result = await store.transact(deletionEntities(entity), (tx) => deleteWithHistory(tx, entity, id));
      if (result) setUndoState({ type: 'deletion', deletion: result, label: 'Deleted “' + result.label + '”.' });
    } catch (error) {
      setStorageError('Could not delete the item. Try deleting it again.');
      throw error;
    }
  }, [store]);

  const undoDeletion = useCallback(async () => {
    if (!undoState) return;
    try {
      if (undoState.type === 'activity') {
        await store.transact(ACTIVITY_ENTITIES, (tx) => undoActivity(tx, undoState.activity, todayIso()));
      } else {
        const deletion = undoState.deletion;
        const entities = Array.from(new Set(deletion.records.map((r) => r.entity)));
        if (deletion.clearedAssetLinks?.length && !entities.includes('bills')) entities.push('bills');
        if ((deletion.clearedSupplies?.length ?? 0) > 0) {
          for (const entity of ['inventoryItems', 'upkeepTasks', 'chores'] as EntityName[]) {
            if (!entities.includes(entity)) entities.push(entity);
          }
        }
        if (entities.includes('groceryItems') && !entities.includes('inventoryItems')) {
          entities.push('inventoryItems');
        }
        await store.transact(entities, (tx) => restoreDeletion(tx, deletion, todayIso()));
      }
      setUndoState(null);
    } catch {
      setStorageError('Could not undo this change. Try Undo again.');
    }
  }, [undoState, store]);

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
    try {
      const deletion = await store.transact(['groceryItems'], clearCheckedGroceryLines);
      if (deletion) {
        const count = deletion.records.length;
        setUndoState({
          type: 'deletion',
          deletion,
          label: 'Cleared ' + count + (count === 1 ? ' item.' : ' items.'),
        });
      }
    } catch {
      setStorageError('Could not clear checked grocery items. Try again.');
    }
  }, [store]);

  const complete = useCallback(async (
    sourceType: 'chore' | 'upkeep',
    task: Chore | UpkeepTask,
    note: string,
    doneAt: string,
    inlineShortage = false
  ): Promise<void> => {
    const key = sourceType + '-' + task.id;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.set(key, task.updatedAt);
    try {
      let result = await store.transact(ACTIVITY_ENTITIES, (tx) =>
        completeRoutine(tx, sourceType, task, doneAt, note, todayIso())
      );
      if (result.status === 'shortage') {
        const info = result.shortage;
        const confirmed = await new Promise<boolean>((resolve) => setShortage({ ...info, resolve, ...(inlineShortage ? { inline: true } : {}) }));
        setShortage(null);
        if (!confirmed) return;
        result = await store.transact(ACTIVITY_ENTITIES, (tx) =>
          completeRoutine(tx, sourceType, task, doneAt, note, todayIso(), true)
        );
      }
      if (result.status === 'done') {
        setUndoState({
          type: 'activity',
          activity: result.undo,
          label: 'Completed “' + result.undo.label + '”.',
        });
      }
    } catch {
      setStorageError("Couldn't save this completion. Your data wasn't changed. Try again.");
    } finally {
      pendingActions.current.delete(key);
    }
  }, [store]);

  const completeUpkeepTask = useCallback(
    (task: UpkeepTask, note = '', doneAt = todayIso(), inlineShortage = false) =>
      complete('upkeep', task, note, doneAt, inlineShortage),
    [complete]
  );

  const completeChore = useCallback(
    (chore: Chore, doneAt = todayIso()) => complete('chore', chore, '', doneAt),
    [complete]
  );

  const markBillPaid = useCallback(async (bill: Bill, amountCents?: number, note = '', paidAt = todayIso()) => {
    const key = 'bill-' + bill.id;
    if (pendingActions.current.has(key)) return;
    pendingActions.current.set(key, bill.updatedAt);
    try {
      const result = await store.transact(['bills', 'billPayments'], (tx) =>
        payBill(tx, bill, amountCents, note, paidAt)
      );
      if (result) {
        setUndoState({ type: 'activity', activity: result, label: 'Recorded payment to “' + result.label + '”.' });
      }
    } catch {
      setStorageError('Could not record the payment. Try again.');
    } finally {
      pendingActions.current.delete(key);
    }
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
    setUndoState(null);
  }, [state.household, store]);

  const exportSnapshot = useCallback(() => store.exportSnapshot(), [store]);
  const importSnapshot = useCallback(async (snapshot: HouseholdSnapshot) => {
    await store.importSnapshot(snapshot);
    setUndoState(null);
  }, [store]);
  const clearAllData = useCallback(async () => {
    await store.clearAll();
    setUndoState(null);
  }, [store]);

  return (
    <HomebaseContext.Provider
      value={{
        ...state,
        setTheme,
        updateHouseholdName,
        updateHouseholdReserve,
        saveRecord,
        updateBill,
        saveChore,
        deleteRecord,
        toggleGroceryItem,
        clearCheckedGroceries,
        completeUpkeepTask,
        completeChore,
        markBillPaid,
        addInventoryToGrocery,
        adjustInventoryQuantity,
        markInventoryRestocked,
        deletion: undoState ? { label: undoState.label } : null,
        shortage,
        undoDeletion,
        dismissDeletion: () => setUndoState(null),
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
