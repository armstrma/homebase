import type {
  BillPayment,
  ChoreAssignee,
  Completion,
  EntityName,
  HouseholdSnapshot,
} from '../types/models';

export const ENTITY_NAMES: EntityName[] = [
  'members',
  'calendarEvents',
  'groceryItems',
  'upkeepTasks',
  'chores',
  'bills',
  'inventoryItems',
  'assets',
  'completions',
  'billPayments',
  'choreAssignees',
];

export const LEGACY_ENTITIES: EntityName[] = ENTITY_NAMES.slice(0, 8);
export const SCHEMA_VERSION = 5;

type Row = Record<string, any>;
export type RawEntities = Partial<Record<EntityName, Row[]>>;

const isObject = (v: unknown): v is Row =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function invalid(detail: string): never {
  throw new Error('Invalid Homebase backup file: ' + detail);
}

function strip(parent: Row, keys: string[]): Row {
  const rest = { ...parent };
  for (const key of keys) delete rest[key];
  return rest;
}

/** Splits v1 nested histories and chore assignments into separate records. */
export function migrateToV2(input: RawEntities): RawEntities {
  const out: RawEntities = { ...input };
  const completions: Completion[] = [...((input.completions ?? []) as unknown as Completion[])];
  const billPayments: BillPayment[] = [...((input.billPayments ?? []) as unknown as BillPayment[])];
  const choreAssignees: ChoreAssignee[] = [...((input.choreAssignees ?? []) as unknown as ChoreAssignee[])];

  const meta = (parent: Row, id: string) => ({
    id,
    householdId: parent.householdId as string,
    createdAt: parent.createdAt as string,
    updatedAt: parent.updatedAt as string,
    // History stays attached to soft-deleted parents so restoring a parent keeps its history.
    deletedAt: null,
  });

  const legacyList = (parent: Row, key: string): any[] => {
    const value = parent[key];
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) invalid('invalid ' + key + '.');
    return value;
  };

  out.upkeepTasks = (input.upkeepTasks ?? []).map((parent) => {
    const rest = strip(parent, ['history']);
    const list = legacyList(parent, 'history');
    list.forEach((h, i) => {
      if (!isObject(h) || !nonEmpty(h.id)) invalid('upkeep history entry has no id.');
      completions.push({
        ...meta(parent, h.id),
        sourceType: 'upkeep',
        sourceId: parent.id,
        doneAt: h.doneAt,
        memberId: null,
        note: h.note ?? '',
        previousNextDueAt: null,
        previousLastDoneAt: null,
        previousAssigneeIndex: null,
        supplyInventoryItemId: null,
        supplyDeducted: 0,
        sequence: list.length - i,
      });
    });
    return {
      ...rest,
      supplyInventoryItemId: parent.supplyInventoryItemId ?? null,
      supplyQuantity: parent.supplyQuantity ?? null,
    };
  });

  out.chores = (input.chores ?? []).map((parent) => {
    const rest = strip(parent, ['history', 'assigneeIds']);
    const list = legacyList(parent, 'history');
    list.forEach((h, i) => {
      if (!isObject(h) || !nonEmpty(h.id)) invalid('chore history entry has no id.');
      completions.push({
        ...meta(parent, h.id),
        sourceType: 'chore',
        sourceId: parent.id,
        doneAt: h.doneAt,
        memberId: h.memberId ?? null,
        note: '',
        previousNextDueAt: null,
        previousLastDoneAt: null,
        previousAssigneeIndex: null,
        supplyInventoryItemId: null,
        supplyDeducted: 0,
        sequence: list.length - i,
      });
    });
    const seen = new Set<string>();
    legacyList(parent, 'assigneeIds').forEach((memberId) => {
      if (!nonEmpty(memberId)) invalid('chore has an invalid assignee.');
      if (seen.has(memberId)) return;
      seen.add(memberId);
      choreAssignees.push({
        ...meta(parent, crypto.randomUUID()),
        choreId: parent.id,
        memberId,
        position: seen.size - 1,
      });
    });
    return {
      ...rest,
      supplyInventoryItemId: parent.supplyInventoryItemId ?? null,
      supplyQuantity: parent.supplyQuantity ?? null,
    };
  });

  out.bills = (input.bills ?? []).map((parent) => {
    const rest = strip(parent, ['paymentHistory']);
    const list = legacyList(parent, 'paymentHistory');
    list.forEach((h, i) => {
      if (!isObject(h) || !nonEmpty(h.id)) invalid('payment history entry has no id.');
      billPayments.push({
        ...meta(parent, h.id),
        billId: parent.id,
        dueDate: null,
        paidAt: h.paidAt,
        amountCents: h.amountCents,
        note: h.note ?? '',
        previousNextDueAt: null,
        sequence: list.length - i,
      });
    });
    return rest;
  });

  out.completions = completions as unknown as Row[];
  out.billPayments = billPayments as unknown as Row[];
  out.choreAssignees = choreAssignees as unknown as Row[];
  return out;
}

export function migrateToV3(input: RawEntities): RawEntities {
  return {
    ...input,
    assets: (input.assets ?? []).map((asset) => ({
      ...asset,
      placedInServiceDate: asset.placedInServiceDate ?? asset.purchaseDate,
      additionalCostCents: asset.additionalCostCents ?? 0,
      disposedDate: asset.disposedDate ?? null,
    })),
  };
}

export function migrateToV4(input: RawEntities): RawEntities {
  return {
    ...input,
    bills: (input.bills ?? []).map((bill) => ({
      ...bill,
      type: 'regular',
      loan: null,
      assetId: null,
    })),
  };
}

export function migrateToV5(input: RawEntities): RawEntities {
  return {
    ...input,
    assets: (input.assets ?? []).map((asset) => ({
      ...asset,
      replacementCostCents: asset.replacementCostCents ?? null,
      excludeFromReserve: asset.excludeFromReserve ?? false,
    })),
  };
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Key is the version produced by the migration. */
export const migrations: Record<number, (data: RawEntities) => RawEntities> = {
  2: migrateToV2,
  3: migrateToV3,
  4: migrateToV4,
  5: migrateToV5,
};

export function upgradeEntities(data: RawEntities, fromVersion: number): RawEntities {
  let result = data;
  for (let version = fromVersion + 1; version <= SCHEMA_VERSION; version++) {
    const migrate = migrations[version];
    if (!migrate) throw new Error('No migration to schema version ' + version);
    result = migrate(result);
  }
  return result;
}

function validateRows(rows: unknown, name: string): asserts rows is Row[] {
  if (!Array.isArray(rows)) invalid('missing ' + name + ' list.');
  const ids = new Set<string>();
  for (const row of rows) {
    if (!isObject(row) || !nonEmpty(row.id) || !nonEmpty(row.householdId)) {
      invalid(name + ' contains a record without an id or householdId.');
    }
    if (ids.has(row.id)) invalid(name + ' contains duplicate ids.');
    ids.add(row.id);
  }
}

/** Validates and upgrades an imported backup without touching stored data. */
export function parseSnapshot(input: unknown): HouseholdSnapshot {
  if (!isObject(input) || (input.version !== 1 && input.version !== 2 && input.version !== 3 && input.version !== 4 && input.version !== 5) ||
      !isObject(input.household) || !nonEmpty(input.household.id)) {
    return invalid('unsupported version or missing household.');
  }
  const snapshot = structuredClone(input);
  const names = snapshot.version === 1 ? LEGACY_ENTITIES : ENTITY_NAMES;
  const data: RawEntities = {};
  for (const name of names) {
    validateRows(snapshot[name], name);
    data[name] = snapshot[name];
  }
  const upgraded = upgradeEntities(data, snapshot.version);
  for (const name of ENTITY_NAMES) validateRows(upgraded[name], name);

  for (const name of ['upkeepTasks', 'chores', 'bills'] as const) {
    for (const row of upgraded[name] ?? []) {
      if ('history' in row || 'paymentHistory' in row || 'assigneeIds' in row) {
        invalid(name + ' contains legacy nested data in a newer backup.');
      }
    }
  }
  for (const name of ['upkeepTasks', 'chores'] as const) {
    for (const row of upgraded[name] ?? []) {
      const q = row.supplyQuantity;
      if (q !== undefined && q !== null && (typeof q !== 'number' || !Number.isFinite(q) || q <= 0)) {
        invalid(name + ' contains an invalid supply quantity.');
      }
      const id = row.supplyInventoryItemId;
      if (id !== undefined && id !== null && !nonEmpty(id)) {
        invalid(name + ' contains an invalid supply link.');
      }
    }
  }
  for (const c of upgraded.completions ?? []) {
    if ((c.sourceType !== 'chore' && c.sourceType !== 'upkeep') || !nonEmpty(c.sourceId)) {
      invalid('completions contains an invalid source.');
    }
    if (typeof c.supplyDeducted !== 'number' || !Number.isFinite(c.supplyDeducted) || c.supplyDeducted < 0) {
      invalid('completions contains an invalid supply quantity.');
    }
  }
  const paid = new Set<string>();
  for (const p of upgraded.billPayments ?? []) {
    if (!nonEmpty(p.billId)) invalid('billPayments contains an invalid bill.');
    if (p.dueDate && !p.deletedAt) {
      const key = JSON.stringify([p.billId, p.dueDate]);
      if (paid.has(key)) invalid('billPayments contains duplicate payments for one due date.');
      paid.add(key);
    }
  }
  for (const asset of upgraded.assets ?? []) {
    if (typeof asset.placedInServiceDate !== 'string' ||
        (asset.placedInServiceDate !== asset.purchaseDate && !isDate(asset.placedInServiceDate)) ||
        (snapshot.version >= 3 && !isDate(asset.placedInServiceDate))) {
      invalid('assets contains an invalid placed-in-service date.');
    }
    if (typeof asset.additionalCostCents !== 'number' ||
        !Number.isSafeInteger(asset.additionalCostCents) || asset.additionalCostCents < 0) {
      invalid('assets contains an invalid additional cost.');
    }
    if (asset.disposedDate !== null && (!isDate(asset.disposedDate) ||
        asset.disposedDate < asset.placedInServiceDate)) {
      invalid('assets contains an invalid disposal date.');
    }
  }
  for (const a of upgraded.choreAssignees ?? []) {
    if (!nonEmpty(a.choreId) || !nonEmpty(a.memberId)) {
      invalid('choreAssignees contains an invalid link.');
    }
  }

  for (const asset of upgraded.assets ?? []) {
    const replacement = asset.replacementCostCents;
    if (replacement !== undefined && replacement !== null &&
        (typeof replacement !== 'number' || !Number.isSafeInteger(replacement) || replacement < 0)) {
      invalid('assets contains an invalid replacement cost.');
    }
    if (asset.excludeFromReserve !== undefined && typeof asset.excludeFromReserve !== 'boolean') {
      invalid('assets contains an invalid reserve exclusion.');
    }
  }
  const household = snapshot.household as Row;
  const balance = household.reserveBalanceCents ?? null;
  const balanceAsOf = household.reserveBalanceAsOf ?? null;
  if ((balance === null) !== (balanceAsOf === null) ||
      (balance !== null && (typeof balance !== 'number' || !Number.isSafeInteger(balance) || balance < 0)) ||
      (balanceAsOf !== null && !isDate(balanceAsOf))) {
    invalid('household contains an invalid reserve balance.');
  }
  const inflation = household.reserveInflationPercent ?? null;
  if (inflation !== null && (typeof inflation !== 'number' || !Number.isFinite(inflation) || inflation < 0 || inflation > 100)) {
    invalid('household contains an invalid reserve inflation rate.');
  }
  snapshot.household = {
    ...household,
    reserveBalanceCents: balance,
    reserveBalanceAsOf: balanceAsOf,
    reserveInflationPercent: inflation,
  };

  const assetsById = new Map((upgraded.assets ?? []).map((a) => [a.id, a]));
  const cents = (v: unknown, min = 0) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= min;
  upgraded.bills = (upgraded.bills ?? []).map((bill) => {
    const type = bill.type ?? 'regular';
    if (type !== 'regular' && type !== 'loan') invalid('bills contains an invalid bill type.');
    if (type === 'loan') {
      const l = bill.loan;
      if (!isObject(l) || bill.recurrence !== 'monthly' ||
          typeof l.lender !== 'string' ||
          !cents(l.principalCents, 1) ||
          typeof l.apr !== 'number' || !Number.isFinite(l.apr) || l.apr < 0 || l.apr > 1000 ||
          !cents(l.termMonths, 1) || l.termMonths > 1200 ||
          !isDate(l.firstPaymentDate) ||
          !cents(l.monthlyPaymentCents, 1) ||
          typeof l.paymentOverridden !== 'boolean' ||
          !cents(l.extraPrincipalCents) ||
          !cents(l.startSequence) || !cents(l.overrideSequence) ||
          !isDate(bill.nextDueAt)) {
        invalid('bills contains invalid loan terms.');
      }
      const hasBalance = l.balanceOverrideCents !== null;
      if (hasBalance !== (l.balanceAsOf !== null) ||
          (hasBalance && (!cents(l.balanceOverrideCents) || !isDate(l.balanceAsOf)))) {
        invalid('bills contains an invalid loan balance.');
      }
    } else if (bill.loan !== undefined && bill.loan !== null) {
      invalid('bills contains loan terms on a regular bill.');
    }
    const assetId = bill.assetId ?? null;
    if (assetId !== null && !nonEmpty(assetId)) invalid('bills contains an invalid asset link.');
    const asset = assetId ? assetsById.get(assetId) : null;
    return {
      ...bill,
      type,
      loan: type === 'loan' ? bill.loan : null,
      assetId: asset && !asset.deletedAt && asset.householdId === bill.householdId ? assetId : null,
    };
  });
  for (const p of upgraded.billPayments ?? []) {
    const split = p.loanSplit;
    if (split !== undefined && split !== null) {
      if (!isObject(split) ||
          !Number.isSafeInteger(split.principalCents) ||
          !cents(split.interestCents) ||
          !cents(split.balanceCents)) {
        invalid('billPayments contains an invalid loan payment.');
      }
    }
  }

  return { ...snapshot, ...upgraded, version: 5 } as unknown as HouseholdSnapshot;
}
