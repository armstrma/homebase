import type {
  EntityName,
  GroceryItem,
  GrocerySource,
  InventoryItem,
  RestockCycle,
} from '../types/models';
import { createBaseRecord, type StoreTransaction } from '../store/dataStore';
import { formatQty } from './format';
import { addDays } from './dates';

export const RESTOCK_ENTITIES: EntityName[] = ['inventoryItems', 'groceryItems'];
export const RESTOCK_LEAD_DAYS = 3;

const round = (n: number) => Math.round(n * 1000) / 1000;

export function formatPurchaseQuantity(quantity: number, unit: string): string {
  return formatQty(quantity, unit);
}

export function purchaseQuantity(item: InventoryItem): number {
  const needed = round(item.reorderThreshold + 1 - item.quantity);
  const requested = item.reorderQuantity && item.reorderQuantity > 0 ? item.reorderQuantity : 1;
  return Math.max(1, requested, needed);
}

function triggers(item: InventoryItem, today: string) {
  const low = item.quantity <= item.reorderThreshold;
  const recurring =
    item.nextRestockAt !== null && item.nextRestockAt <= addDays(today, RESTOCK_LEAD_DAYS);
  return { low, recurring };
}

function cycleOf(item: InventoryItem): RestockCycle {
  return {
    lowHandled: item.restockCycle?.lowHandled ?? false,
    recurringHandled: item.restockCycle?.recurringHandled ?? null,
  };
}

function sameCycle(a: RestockCycle, b: RestockCycle): boolean {
  return a.lowHandled === b.lowHandled && a.recurringHandled === b.recurringHandled;
}

function markHandled(item: InventoryItem, today: string): RestockCycle {
  const { low, recurring } = triggers(item, today);
  const cycle = cycleOf(item);
  return {
    lowHandled: low,
    recurringHandled: recurring ? item.nextRestockAt : cycle.recurringHandled,
  };
}

function sourceOf(item: InventoryItem, today: string): GrocerySource {
  const { low, recurring } = triggers(item, today);
  if (low && recurring) return 'low-stock-and-recurring';
  if (low) return 'low-stock';
  if (recurring) return 'recurring';
  return 'inventory';
}

function openLines(tx: StoreTransaction, inventoryId: string): GroceryItem[] {
  return tx.list('groceryItems').filter((g) => !g.checked && g.inventoryItemId === inventoryId);
}

function createLine(
  tx: StoreTransaction,
  item: InventoryItem,
  today: string,
  householdId: string
): GroceryItem {
  const qty = purchaseQuantity(item);
  const line: GroceryItem = {
    ...createBaseRecord(householdId),
    name: item.name,
    quantity: formatPurchaseQuantity(qty, item.unit),
    store: item.preferredStore || 'Other',
    checked: false,
    inventoryItemId: item.id,
    notes: item.location ? 'For ' + item.location : '',
    restockQuantity: qty,
    restockUnit: item.unit,
    source: sourceOf(item, today),
    restocked: null,
  };
  tx.put('groceryItems', line);
  tx.put('inventoryItems', { ...item, restockCycle: markHandled(item, today) });
  return line;
}

export function reconcileRestocks(tx: StoreTransaction, today: string): void {
  for (const item of tx.list('inventoryItems')) {
    const { low, recurring } = triggers(item, today);
    const before = cycleOf(item);
    const cycle = { ...before };
    if (!low) cycle.lowHandled = false;
    // A different recurring date starts a different cycle.
    if (cycle.recurringHandled !== null && cycle.recurringHandled !== item.nextRestockAt) {
      cycle.recurringHandled = null;
    }

    const open = openLines(tx, item.id);
    if (open.length > 0) {
      // Repair duplicate open lines from older data, keeping the oldest.
      const sorted = [...open].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const line = sorted[0];
      for (const duplicate of sorted.slice(1)) {
        tx.put('groceryItems', { ...duplicate, deletedAt: new Date().toISOString() });
      }

      const newRecurring = recurring && cycle.recurringHandled !== item.nextRestockAt;
      if (low) cycle.lowHandled = true;
      if (newRecurring) cycle.recurringHandled = item.nextRestockAt;

      if (line.source && line.source !== 'inventory') {
        // Keep an automatic line consistent with current stock so checkout clears low stock.
        const qty = purchaseQuantity(item);
        const source = low || recurring ? sourceOf(item, today) : line.source;
        if (
          line.restockQuantity !== qty ||
          line.source !== source ||
          line.name !== item.name ||
          (line.restockUnit ?? '') !== item.unit
        ) {
          tx.put('groceryItems', {
            ...line,
            name: item.name,
            quantity: formatPurchaseQuantity(qty, item.unit),
            restockQuantity: qty,
            restockUnit: item.unit,
            source,
          });
        }
      } else if (line.source === 'inventory') {
        const qty = purchaseQuantity(item);
        if (line.restockQuantity !== qty || line.name !== item.name || (line.restockUnit ?? '') !== item.unit) {
          tx.put('groceryItems', {
            ...line,
            name: item.name,
            quantity: formatPurchaseQuantity(qty, item.unit),
            restockQuantity: qty,
            restockUnit: item.unit,
          });
        }
      }
    } else {
      const needLow = low && !cycle.lowHandled;
      const needRecurring = recurring && cycle.recurringHandled !== item.nextRestockAt;
      if (needLow || needRecurring) {
        createLine(tx, { ...item, restockCycle: cycle }, today, item.householdId);
        continue;
      }
    }

    if (!sameCycle(before, cycle)) {
      tx.put('inventoryItems', { ...item, restockCycle: cycle });
    }
  }
}

export function addInventoryLine(tx: StoreTransaction, inventoryId: string, today: string): void {
  const item = tx.get('inventoryItems', inventoryId);
  if (!item || item.deletedAt) return;
  if (openLines(tx, item.id).length > 0) return;
  createLine(tx, item, today, item.householdId);
}

function legacyQuantity(line: GroceryItem): number {
  const match = line.quantity.trim().match(/^(\d+(?:\.\d+)?)/);
  const value = match ? Number(match[1]) : 1;
  return value > 0 ? value : 1;
}

/** Sets the requested state; repeating the same state does not change inventory. */
export function setGroceryChecked(
  tx: StoreTransaction,
  groceryId: string,
  checked: boolean,
  today: string
): void {
  const line = tx.get('groceryItems', groceryId);
  if (!line || line.deletedAt || line.checked === checked) return;

  const item = line.inventoryItemId ? tx.get('inventoryItems', line.inventoryItemId) : null;

  if (checked) {
    if (!item || item.deletedAt) {
      tx.put('groceryItems', { ...line, checked: true, restocked: null });
      return;
    }
    const qty =
      line.restockQuantity && line.restockQuantity > 0 ? line.restockQuantity : legacyQuantity(line);
    const nextQuantity = round(item.quantity + qty);
    const recurring = Boolean(item.cadenceDays && item.cadenceDays > 0);
    const nextRestockAt = recurring ? addDays(today, item.cadenceDays!) : item.nextRestockAt;
    // If a legacy line did not buy enough, don't immediately add another line for the same cycle.
    const nextCycle: RestockCycle = {
      lowHandled: nextQuantity <= item.reorderThreshold,
      recurringHandled: null,
    };
    if (
      !recurring &&
      nextRestockAt !== null &&
      item.restockCycle?.recurringHandled === nextRestockAt
    ) {
      nextCycle.recurringHandled = nextRestockAt;
    }
    tx.put('inventoryItems', {
      ...item,
      quantity: nextQuantity,
      lastPurchasedAt: today,
      nextRestockAt,
      restockCycle: nextCycle,
    });
    tx.put('groceryItems', {
      ...line,
      checked: true,
      restocked: {
        quantity: qty,
        previousLastPurchasedAt: item.lastPurchasedAt,
        previousNextRestockAt: item.nextRestockAt,
        appliedLastPurchasedAt: today,
        appliedNextRestockAt: nextRestockAt,
        previousCycle: { ...cycleOf(item) },
      },
    });
    return;
  }

  // Unchecking reopens the line. Remove any newer open line for the same inventory item.
  if (line.inventoryItemId) {
    const now = new Date().toISOString();
    for (const other of openLines(tx, line.inventoryItemId)) {
      if (other.id !== line.id) tx.put('groceryItems', { ...other, deletedAt: now });
    }
  }

  if (line.restocked && item && !item.deletedAt) {
    const r = line.restocked;
    const datesUnchanged =
      item.lastPurchasedAt === r.appliedLastPurchasedAt &&
      item.nextRestockAt === r.appliedNextRestockAt;
    const restored: InventoryItem = {
      ...item,
      quantity: round(Math.max(0, item.quantity - r.quantity)),
      lastPurchasedAt: datesUnchanged ? r.previousLastPurchasedAt : item.lastPurchasedAt,
      nextRestockAt: datesUnchanged ? r.previousNextRestockAt : item.nextRestockAt,
      restockCycle: r.previousCycle,
    };
    tx.put('inventoryItems', { ...restored, restockCycle: markHandled(restored, today) });
  }
  tx.put('groceryItems', { ...line, checked: false, restocked: null });
}

export type DeletionRecord = {
  [K in EntityName]: { entity: K; id: string; deletedAt: string };
}[EntityName];

export interface ClearedSupply {
  entity: 'upkeepTasks' | 'chores';
  id: string;
  supplyInventoryItemId: string;
  supplyQuantity: number | null;
}

export interface Deletion {
  label: string;
  records: DeletionRecord[];
  clearedSupplies?: ClearedSupply[];
  clearedAssetLinks?: { billId: string; assetId: string }[];
}

function recordLabel(record: object): string {
  const r = record as { name?: string; title?: string; payee?: string };
  return r.name || r.title || r.payee || 'item';
}

export function deleteWithHistory<K extends EntityName>(
  tx: StoreTransaction,
  entity: K,
  id: string
): Deletion | null {
  const existing = tx.get(entity, id);
  if (!existing || existing.deletedAt) return null;
  const now = new Date().toISOString();
  const records: DeletionRecord[] = [];

  const remove = <E extends EntityName>(name: E, recordId: string) => {
    const record = tx.get(name, recordId);
    if (!record || record.deletedAt) return;
    tx.put(name, { ...record, deletedAt: now });
    records.push({ entity: name, id: recordId, deletedAt: now } as DeletionRecord);
  };

  remove(entity, id);

  const clearedAssetLinks: { billId: string; assetId: string }[] = [];
  if (entity === 'assets') {
    for (const bill of tx.list('bills', { includeDeleted: true })) {
      if (bill.assetId === id) {
        clearedAssetLinks.push({ billId: bill.id, assetId: id });
        tx.put('bills', { ...bill, assetId: null });
      }
    }
  }

  const clearedSupplies: ClearedSupply[] = [];
  if (entity === 'inventoryItems') {
    for (const line of openLines(tx, id)) remove('groceryItems', line.id);
    for (const task of tx.list('upkeepTasks', { includeDeleted: true })) {
      if (task.supplyInventoryItemId === id) {
        clearedSupplies.push({
          entity: 'upkeepTasks', id: task.id, supplyInventoryItemId: id,
          supplyQuantity: task.supplyQuantity ?? null,
        });
        tx.put('upkeepTasks', { ...task, supplyInventoryItemId: null, supplyQuantity: null });
      }
    }
    for (const chore of tx.list('chores', { includeDeleted: true })) {
      if (chore.supplyInventoryItemId === id) {
        clearedSupplies.push({
          entity: 'chores', id: chore.id, supplyInventoryItemId: id,
          supplyQuantity: chore.supplyQuantity ?? null,
        });
        tx.put('chores', { ...chore, supplyInventoryItemId: null, supplyQuantity: null });
      }
    }
  }

  return { label: recordLabel(existing), records, clearedSupplies, ...(clearedAssetLinks.length ? { clearedAssetLinks } : {}) };
}

/** Clears checked grocery lines without changing inventory. */
export function clearCheckedGroceryLines(tx: StoreTransaction): Deletion | null {
  const now = new Date().toISOString();
  const records: DeletionRecord[] = [];
  for (const g of tx.list('groceryItems')) {
    if (!g.checked) continue;
    tx.put('groceryItems', { ...g, deletedAt: now });
    records.push({ entity: 'groceryItems', id: g.id, deletedAt: now });
  }
  if (records.length === 0) return null;
  return { label: 'checked grocery items', records, clearedSupplies: [] };
}

export function restoreDeletion(tx: StoreTransaction, deletion: Deletion, today: string): void {
  for (const d of deletion.records) {
    const record = tx.get(d.entity, d.id);
    if (!record || record.deletedAt !== d.deletedAt) continue;

    if (d.entity === 'groceryItems') {
      const line = record as GroceryItem;
      if (!line.checked && line.inventoryItemId) {
        const item = tx.get('inventoryItems', line.inventoryItemId);
        if (!item || item.deletedAt) continue;
        if (openLines(tx, item.id).some((other) => other.id !== line.id)) continue;
        tx.put('inventoryItems', { ...item, restockCycle: markHandled(item, today) });
      }
    }
    tx.put(d.entity, { ...record, deletedAt: null });
  }
  for (const link of deletion.clearedAssetLinks ?? []) {
    const asset = tx.get('assets', link.assetId);
    const bill = tx.get('bills', link.billId);
    if (asset && !asset.deletedAt && bill && !bill.assetId && bill.householdId === asset.householdId) {
      tx.put('bills', { ...bill, assetId: asset.id });
    }
  }
  for (const link of deletion.clearedSupplies ?? []) {
    const item = tx.get('inventoryItems', link.supplyInventoryItemId);
    if (!item || item.deletedAt) continue;
    if (link.entity === 'chores') {
      const chore = tx.get('chores', link.id);
      if (chore && !chore.supplyInventoryItemId) {
        tx.put('chores', { ...chore, supplyInventoryItemId: item.id, supplyQuantity: link.supplyQuantity });
      }
    } else {
      const task = tx.get('upkeepTasks', link.id);
      if (task && !task.supplyInventoryItemId) {
        tx.put('upkeepTasks', { ...task, supplyInventoryItemId: item.id, supplyQuantity: link.supplyQuantity });
      }
    }
  }
}

export function validateSupplyLink<T extends { supplyInventoryItemId?: string | null; supplyQuantity?: number | null }>(
  tx: StoreTransaction,
  record: T
): T {
  const id = record.supplyInventoryItemId;
  if (!id) return record;
  const item = tx.get('inventoryItems', id);
  if (!item || item.deletedAt) {
    return { ...record, supplyInventoryItemId: null, supplyQuantity: null };
  }
  return record;
}

export function deletionEntities(entity: EntityName): EntityName[] {
  if (entity === 'inventoryItems') return [...RESTOCK_ENTITIES, 'upkeepTasks', 'chores'];
  if (entity === 'groceryItems') return RESTOCK_ENTITIES;
  if (entity === 'assets') return ['assets', 'bills'];
  return [entity];
}
