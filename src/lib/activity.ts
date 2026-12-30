import type {
  BaseRecord,
  Bill,
  BillPayment,
  Chore,
  ChoreAssignee,
  Completion,
  EntityName,
  GroceryItem,
  InventoryItem,
  SupplyLink,
  UpkeepTask,
} from '../types/models';
import { createBaseRecord, type StoreTransaction } from '../store/dataStore';
import { addInterval, nextBillDueDate, nextChoreDueDate } from './dates';
import { reconcileRestocks } from './restock';

export const ACTIVITY_ENTITIES: EntityName[] = [
  'upkeepTasks', 'chores', 'bills', 'completions', 'billPayments',
  'choreAssignees', 'inventoryItems', 'groceryItems',
];

const round = (n: number) => Math.round(n * 1000) / 1000;

export function assigneesOf(choreId: string, assignees: ChoreAssignee[]): string[] {
  return assignees
    .filter((a) => a.choreId === choreId && !a.deletedAt)
    .sort((a, b) => a.position - b.position)
    .map((a) => a.memberId);
}

export function completionsOf(
  sourceType: 'chore' | 'upkeep',
  sourceId: string,
  completions: Completion[]
): Completion[] {
  return completions
    .filter((c) => c.sourceType === sourceType && c.sourceId === sourceId && !c.deletedAt)
    .sort((a, b) =>
      b.doneAt.localeCompare(a.doneAt) ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.sequence - a.sequence);
}

export function paymentsOf(billId: string, payments: BillPayment[]): BillPayment[] {
  return payments
    .filter((p) => p.billId === billId && !p.deletedAt)
    .sort((a, b) =>
      b.paidAt.localeCompare(a.paidAt) ||
      b.createdAt.localeCompare(a.createdAt) ||
      b.sequence - a.sequence);
}

/** A one-time bill is settled by an active payment for its due date or a migrated v1 payment. */
export function settlementOf(bill: Bill, payments: BillPayment[] = []): BillPayment | undefined {
  if (bill.recurrence !== 'one-time') return undefined;
  const active = payments.filter((p) => !p.deletedAt && p.billId === bill.id);
  return active.find((p) => p.dueDate === bill.nextDueAt) ?? active.find((p) => p.dueDate === null);
}

export type BillChanges = Omit<Bill, keyof BaseRecord>;

export function editBill(tx: StoreTransaction, id: string, changes: BillChanges): Bill {
  const existing = tx.get('bills', id);
  if (!existing || existing.deletedAt) throw new Error('The bill was deleted.');
  const payments = tx.list('billPayments');
  const settled = settlementOf(existing, payments);
  const updated: Bill = { ...existing, ...changes };
  if (settled && updated.recurrence === 'one-time' && updated.nextDueAt !== existing.nextDueAt) {
    const target = payments.find(
      (p) => !p.deletedAt && p.billId === id && p.id !== settled.id && p.dueDate === updated.nextDueAt
    );
    // An existing payment for the target date already settles the updated bill.
    if (!target) {
      tx.put('billPayments', {
        ...settled,
        dueDate: updated.nextDueAt,
        previousNextDueAt: settled.previousNextDueAt ? updated.nextDueAt : null,
      });
    }
  }
  tx.put('bills', updated);
  return updated;
}

export function writeAssignees(
  tx: StoreTransaction,
  chore: Chore,
  memberIds: string[]
): void {
  const desired = Array.from(new Set(memberIds));
  const existing = tx.list('choreAssignees').filter((a) => a.choreId === chore.id);
  const now = new Date().toISOString();
  const kept = new Set<string>();
  for (const a of existing) {
    const position = desired.indexOf(a.memberId);
    if (position < 0 || kept.has(a.memberId)) {
      tx.put('choreAssignees', { ...a, deletedAt: now });
    } else {
      kept.add(a.memberId);
      if (a.position !== position) tx.put('choreAssignees', { ...a, position });
    }
  }
  desired.forEach((memberId, position) => {
    if (!kept.has(memberId)) {
      tx.put('choreAssignees', {
        ...createBaseRecord(chore.householdId),
        choreId: chore.id,
        memberId,
        position,
      });
    }
  });
}

interface GroceryChange {
  before: GroceryItem | null;
  after: GroceryItem;
}

export interface ActivityUndo {
  kind: 'completion' | 'payment';
  id: string;
  label: string;
  inventoryBefore?: InventoryItem | null;
  inventoryAfter?: InventoryItem | null;
  groceries?: GroceryChange[];
}

export interface Shortage {
  label: string;
  item: InventoryItem;
  requested: number;
}

export type CompletionResult =
  | { status: 'done'; undo: ActivityUndo }
  | { status: 'shortage'; shortage: Shortage }
  | { status: 'skipped' };

function sameRecord(a: BaseRecord | null, b: BaseRecord | null): boolean {
  if (!a || !b) return a === b;
  const strip = (r: BaseRecord) => JSON.stringify({ ...r, updatedAt: '' });
  return strip(a) === strip(b);
}

export function completeRoutine(
  tx: StoreTransaction,
  sourceType: 'chore' | 'upkeep',
  captured: Chore | UpkeepTask,
  doneAt: string,
  note: string,
  today: string,
  allowShortage = false
): CompletionResult {
  const parent: Chore | UpkeepTask | null =
    sourceType === 'chore'
      ? tx.get('chores', captured.id)
      : tx.get('upkeepTasks', captured.id);
  if (!parent || parent.deletedAt) return { status: 'skipped' };

  const lastDone = (r: Chore | UpkeepTask) =>
    'lastCompletedAt' in r ? r.lastCompletedAt : r.lastDoneAt;
  // Ignore a repeated submission made from a record that has already advanced.
  if (parent.nextDueAt !== captured.nextDueAt || lastDone(parent) !== lastDone(captured)) {
    return { status: 'skipped' };
  }

  const supplyLink = parent as SupplyLink;
  const found = supplyLink.supplyInventoryItemId
    ? tx.get('inventoryItems', supplyLink.supplyInventoryItemId)
    : null;
  const item = found && !found.deletedAt ? found : null;
  const requested = item ? (supplyLink.supplyQuantity ?? 1) : 0;
  if (item && (!Number.isFinite(requested) || requested <= 0)) {
    throw new Error('Supply quantity must be greater than zero.');
  }
  if (item && item.quantity < requested && !allowShortage) {
    return {
      status: 'shortage',
      shortage: { label: parent.title, item, requested },
    };
  }

  const groceriesBefore = new Map(
    tx.list('groceryItems', { includeDeleted: true }).map((g) => [g.id, g])
  );
  const deducted = item ? round(Math.min(Math.max(0, item.quantity), requested)) : 0;
  if (item && deducted > 0) {
    tx.put('inventoryItems', { ...item, quantity: round(item.quantity - deducted) });
  } else if (item && item.quantity < 0) {
    tx.put('inventoryItems', { ...item, quantity: 0 });
  }

  // Include deleted entries so a new completion never reuses an undone entry's sequence.
  const sequence = tx.list('completions', { includeDeleted: true })
    .filter((c) => c.sourceType === sourceType && c.sourceId === parent.id)
    .reduce((max, c) => Math.max(max, c.sequence), 0) + 1;

  const completion: Completion = {
    ...createBaseRecord(parent.householdId),
    sourceType,
    sourceId: parent.id,
    doneAt,
    memberId: null,
    note: note.trim(),
    previousNextDueAt: parent.nextDueAt,
    previousLastDoneAt: lastDone(parent),
    previousAssigneeIndex: null,
    supplyInventoryItemId: item ? item.id : null,
    supplyDeducted: deducted,
    sequence,
  };

  if (sourceType === 'chore') {
    const chore = parent as Chore;
    const assignees = assigneesOf(chore.id, tx.list('choreAssignees'));
    completion.memberId = assignees.length > 0
      ? assignees[chore.currentAssigneeIndex % assignees.length] ?? null
      : null;
    completion.previousAssigneeIndex = chore.currentAssigneeIndex;
    const nextIndex = assignees.length > 1
      ? (chore.currentAssigneeIndex + 1) % assignees.length
      : 0;
    tx.put('chores', {
      ...chore,
      lastCompletedAt: doneAt,
      nextDueAt: nextChoreDueDate(doneAt, chore.recurrence),
      currentAssigneeIndex: nextIndex,
    });
  } else {
    const task = parent as UpkeepTask;
    tx.put('upkeepTasks', {
      ...task,
      lastDoneAt: doneAt,
      nextDueAt: addInterval(doneAt, task.intervalValue, task.intervalUnit),
    });
  }
  tx.put('completions', completion);

  const undo: ActivityUndo = { kind: 'completion', id: completion.id, label: parent.title };
  if (item) {
    reconcileRestocks(tx, today);
    undo.inventoryBefore = item;
    undo.inventoryAfter = tx.get('inventoryItems', item.id);
    undo.groceries = [];
    for (const after of tx.list('groceryItems', { includeDeleted: true })) {
      const before = groceriesBefore.get(after.id) ?? null;
      if (!sameRecord(before, after)) undo.groceries.push({ before, after });
    }
  }
  return { status: 'done', undo };
}

export function payBill(
  tx: StoreTransaction,
  captured: Bill,
  amountCents: number,
  note: string,
  paidAt: string
): ActivityUndo | null {
  const bill = tx.get('bills', captured.id);
  if (!bill || bill.deletedAt) return null;
  const payments = tx.list('billPayments', { includeDeleted: true })
    .filter((p) => p.billId === bill.id);
  const duplicate = bill.recurrence === 'one-time'
    ? Boolean(settlementOf(bill, payments))
    : payments.some((p) => !p.deletedAt && p.dueDate === captured.nextDueAt);
  if (bill.nextDueAt !== captured.nextDueAt || duplicate) {
    return null;
  }
  const payment: BillPayment = {
    ...createBaseRecord(bill.householdId),
    billId: bill.id,
    dueDate: bill.nextDueAt,
    paidAt,
    amountCents,
    note: note.trim(),
    previousNextDueAt: bill.nextDueAt,
    sequence: payments.reduce((max, p) => Math.max(max, p.sequence), 0) + 1,
  };
  const nextDue = bill.recurrence === 'one-time'
    ? bill.nextDueAt
    : nextBillDueDate(bill.nextDueAt, bill.recurrence, bill.dueDay);
  tx.put('billPayments', payment);
  tx.put('bills', { ...bill, nextDueAt: nextDue });
  return { kind: 'payment', id: payment.id, label: bill.payee };
}

export function undoActivity(tx: StoreTransaction, undo: ActivityUndo, today: string): void {
  const now = new Date().toISOString();
  if (undo.kind === 'payment') {
    const payment = tx.get('billPayments', undo.id);
    if (!payment || payment.deletedAt || !payment.previousNextDueAt) return;
    const bill = tx.get('bills', payment.billId);
    if (!bill || bill.deletedAt) throw new Error('The bill was deleted.');
    if (tx.list('billPayments').some((p) => p.billId === bill.id && p.sequence > payment.sequence)) {
      throw new Error('A later payment was recorded.');
    }
    tx.put('billPayments', { ...payment, deletedAt: now });
    tx.put('bills', { ...bill, nextDueAt: payment.previousNextDueAt });
    return;
  }

  const c = tx.get('completions', undo.id);
  if (!c || c.deletedAt || !c.previousNextDueAt) return;
  if (tx.list('completions').some(
    (other) => other.sourceType === c.sourceType && other.sourceId === c.sourceId && other.sequence > c.sequence
  )) {
    throw new Error('A later completion was recorded.');
  }

  if (c.sourceType === 'chore') {
    const chore = tx.get('chores', c.sourceId);
    if (!chore || chore.deletedAt) throw new Error('The chore was deleted.');
    const assignees = assigneesOf(chore.id, tx.list('choreAssignees'));
    let index = c.previousAssigneeIndex ?? chore.currentAssigneeIndex;
    if (c.memberId && assignees[index % Math.max(1, assignees.length)] !== c.memberId) {
      const found = assignees.indexOf(c.memberId);
      index = found >= 0 ? found : 0;
    }
    tx.put('chores', {
      ...chore,
      nextDueAt: c.previousNextDueAt,
      lastCompletedAt: c.previousLastDoneAt,
      currentAssigneeIndex: index,
    });
  } else {
    const task = tx.get('upkeepTasks', c.sourceId);
    if (!task || task.deletedAt) throw new Error('The task was deleted.');
    tx.put('upkeepTasks', {
      ...task,
      nextDueAt: c.previousNextDueAt,
      lastDoneAt: c.previousLastDoneAt,
    });
  }
  tx.put('completions', { ...c, deletedAt: now });

  if (c.supplyInventoryItemId) {
    const item = tx.get('inventoryItems', c.supplyInventoryItemId);
    if (item) {
      const unchanged = sameRecord(item, undo.inventoryAfter ?? null);
      const restored: InventoryItem = {
        ...item,
        quantity: round(item.quantity + c.supplyDeducted),
      };
      if (unchanged && undo.inventoryBefore) {
        if (undo.inventoryBefore.restockCycle) {
          restored.restockCycle = undo.inventoryBefore.restockCycle;
        } else {
          delete restored.restockCycle;
        }
      }
      tx.put('inventoryItems', restored);
    }
    for (const change of undo.groceries ?? []) {
      const current = tx.get('groceryItems', change.after.id);
      if (!current || !sameRecord(current, change.after)) continue;
      if (change.before) {
        if (!change.before.deletedAt && !change.before.checked && change.before.inventoryItemId) {
          const conflict = tx.list('groceryItems').some(
            (g) => g.id !== current.id && !g.checked && g.inventoryItemId === change.before!.inventoryItemId
          );
          if (conflict) continue;
        }
        tx.put('groceryItems', change.before);
      } else {
        tx.put('groceryItems', { ...current, deletedAt: now });
      }
    }
  }
  reconcileRestocks(tx, today);
}
