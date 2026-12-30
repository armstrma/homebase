import type {
  BaseRecord,
  EntityMap,
  EntityName,
  Household,
  HouseholdSnapshot,
  ThemeMode,
} from '../types/models';

import { ENTITY_NAMES, SCHEMA_VERSION, parseSnapshot, upgradeEntities, type RawEntities } from './migrations';
export { ENTITY_NAMES };

export interface DataStore {
  getHousehold(): Promise<Household>;
  updateHousehold(
    patch: Partial<Pick<Household, 'name' | 'isDemo' | 'reserveBalanceCents' | 'reserveBalanceAsOf' | 'reserveInflationPercent'>>
  ): Promise<Household>;
  getTheme(): Promise<ThemeMode>;
  setTheme(mode: ThemeMode): Promise<void>;
  list<K extends EntityName>(entity: K, options?: { includeDeleted?: boolean }): Promise<EntityMap[K][]>;
  get<K extends EntityName>(entity: K, id: string): Promise<EntityMap[K] | null>;
  upsert<K extends EntityName>(entity: K, record: EntityMap[K]): Promise<EntityMap[K]>;
  softDelete<K extends EntityName>(entity: K, id: string): Promise<void>;
  /** Runs a synchronous read-modify-write callback and commits all changes atomically. */
  transact<T>(entities: EntityName[], fn: (tx: StoreTransaction) => T): Promise<T>;
  exportSnapshot(): Promise<HouseholdSnapshot>;
  importSnapshot(snapshot: unknown): Promise<void>;
  clearAll(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export interface StoreTransaction {
  readonly household: Household | null;
  /** Returns active records unless includeDeleted is true. */
  list<K extends EntityName>(entity: K, options?: { includeDeleted?: boolean }): EntityMap[K][];
  get<K extends EntityName>(entity: K, id: string): EntityMap[K] | null;
  put<K extends EntityName>(entity: K, record: EntityMap[K]): void;
}

export function createBaseRecord(householdId: string): BaseRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    householdId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function touchRecord<T extends BaseRecord>(record: T): T {
  return {
    ...record,
    updatedAt: new Date().toISOString(),
  };
}

const DB_NAME = 'homebase_db_v1';
const DB_VERSION = SCHEMA_VERSION;
const META_STORE = 'meta';
const FALLBACK_KEY = 'homebase_fallback_v1';

interface FallbackState {
  household: Household | null;
  theme: ThemeMode;
  entities: { [K in EntityName]: Record<string, EntityMap[K]> };
}

interface FallbackStateV2 extends FallbackState {
  version?: number;
}

function emptyFallbackState(): FallbackStateV2 {
  const entities = Object.fromEntries(ENTITY_NAMES.map((name) => [name, {}])) as FallbackState['entities'];
  return {
    version: DB_VERSION,
    household: null,
    theme: 'system',
    entities,
  };
}

function createDefaultHousehold(): Household {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: 'My Household',
    isDemo: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export class IndexedDbDataStore implements DataStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private listeners = new Set<() => void>();

  private notify(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        let migrationFailed = false;
        let migrationError: unknown = null;
        req.onupgradeneeded = (event) => {
          const db = req.result;
          const tx = req.transaction!;
          if (!db.objectStoreNames.contains(META_STORE)) {
            db.createObjectStore(META_STORE, { keyPath: 'key' });
          }
          for (const name of ENTITY_NAMES) {
            if (!db.objectStoreNames.contains(name)) {
              const store = db.createObjectStore(name, { keyPath: 'id' });
              store.createIndex('householdId', 'householdId', { unique: false });
            }
          }
          const oldVersion = event.oldVersion;
          if (oldVersion === 0 || oldVersion >= DB_VERSION) return;

          const data: RawEntities = {};
          let pending = ENTITY_NAMES.length;
          for (const name of ENTITY_NAMES) {
            const get = tx.objectStore(name).getAll();
            get.onsuccess = () => {
              data[name] = get.result;
              pending -= 1;
              if (pending !== 0) return;
              try {
                const upgraded = upgradeEntities(data, oldVersion);
                for (const entity of ENTITY_NAMES) {
                  const before = data[entity] ?? [];
                  const after = upgraded[entity] ?? [];
                  if (JSON.stringify(before) === JSON.stringify(after)) continue;
                  const store = tx.objectStore(entity);
                  for (const row of after) store.put(row);
                }
              } catch (error) {
                migrationFailed = true;
                migrationError = error;
                tx.abort();
              }
            };
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = (event) => {
          if (migrationFailed) {
            // Do not silently open an empty fallback household after a failed migration.
            event.preventDefault();
            reject(migrationError ?? req.error);
            return;
          }
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private readFallback(): FallbackState {
    let parsed: Partial<FallbackStateV2>;
    try {
      const raw = globalThis.localStorage?.getItem(FALLBACK_KEY);
      if (!raw) return emptyFallbackState();
      parsed = JSON.parse(raw) as Partial<FallbackStateV2>;
    } catch {
      return emptyFallbackState();
    }
    const base = emptyFallbackState();
    const state: FallbackStateV2 = {
      version: DB_VERSION,
      household: parsed.household ?? null,
      theme: parsed.theme ?? 'system',
      entities: { ...base.entities, ...(parsed.entities ?? {}) },
    };
    const version = parsed.version ?? 1;
    if (version > DB_VERSION) throw new Error('This household data was saved by a newer version of Homebase.');
    if (version < DB_VERSION) {
      const rawEntities = Object.fromEntries(
        ENTITY_NAMES.map((name) => [name, Object.values(state.entities[name])])
      ) as RawEntities;
      const upgraded = upgradeEntities(rawEntities, version);
      for (const name of ENTITY_NAMES) {
        (state.entities as unknown as Record<string, unknown>)[name] =
          Object.fromEntries((upgraded[name] ?? []).map((row) => [row.id, row]));
      }
      this.writeFallback(state);
    }
    return state;
  }

  private writeFallback(state: FallbackState): void {
    try {
      globalThis.localStorage?.setItem(FALLBACK_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted mode
    }
  }

  private async getMeta<T>(key: string): Promise<T | null> {
    const db = await this.openDb();
    if (!db) {
      const fb = this.readFallback();
      if (key === 'household') return (fb.household as unknown as T) ?? null;
      if (key === 'theme') return (fb.theme as unknown as T) ?? null;
      return null;
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(key);
      req.onsuccess = () => resolve((req.result?.value as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  private async setMeta<T>(key: string, value: T): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      const fb = this.readFallback();
      if (key === 'household') fb.household = value as unknown as Household;
      if (key === 'theme') fb.theme = value as unknown as ThemeMode;
      this.writeFallback(fb);
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getHousehold(): Promise<Household> {
    const existing = await this.getMeta<Household>('household');
    if (existing) return existing;
    const fresh = createDefaultHousehold();
    await this.setMeta('household', fresh);
    return fresh;
  }

  async updateHousehold(patch: Partial<Pick<Household, 'name' | 'isDemo'>>): Promise<Household> {
    const current = await this.getHousehold();
    const updated: Household = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.setMeta('household', updated);
    this.notify();
    return updated;
  }

  async getTheme(): Promise<ThemeMode> {
    const saved = await this.getMeta<ThemeMode>('theme');
    return saved ?? 'system';
  }

  async setTheme(mode: ThemeMode): Promise<void> {
    await this.setMeta('theme', mode);
    this.notify();
  }

  async list<K extends EntityName>(entity: K, options?: { includeDeleted?: boolean }): Promise<EntityMap[K][]> {
    const includeDeleted = options?.includeDeleted ?? false;
    const db = await this.openDb();
    let rows: EntityMap[K][];
    if (!db) {
      const fb = this.readFallback();
      rows = Object.values(fb.entities[entity]) as EntityMap[K][];
    } else {
      rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(entity, 'readonly');
        const req = tx.objectStore(entity).getAll();
        req.onsuccess = () => resolve((req.result as EntityMap[K][]) ?? []);
        req.onerror = () => reject(req.error);
      });
    }
    return includeDeleted ? rows : rows.filter((r) => r.deletedAt === null);
  }

  async get<K extends EntityName>(entity: K, id: string): Promise<EntityMap[K] | null> {
    const db = await this.openDb();
    if (!db) {
      const fb = this.readFallback();
      return (fb.entities[entity][id] as EntityMap[K]) ?? null;
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(entity, 'readonly');
      const req = tx.objectStore(entity).get(id);
      req.onsuccess = () => resolve((req.result as EntityMap[K]) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async upsert<K extends EntityName>(entity: K, record: EntityMap[K]): Promise<EntityMap[K]> {
    const next = touchRecord(record);
    const db = await this.openDb();
    if (!db) {
      const fb = this.readFallback();
      (fb.entities[entity] as Record<string, EntityMap[K]>)[next.id] = next;
      this.writeFallback(fb);
      this.notify();
      return next;
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(entity, 'readwrite');
      tx.objectStore(entity).put(next);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    this.notify();
    return next;
  }

  async softDelete<K extends EntityName>(entity: K, id: string): Promise<void> {
    if (entity === 'assets') {
      await this.transact(['assets', 'bills'], (tx) => {
        const asset = tx.get('assets', id);
        if (!asset) return;
        const now = new Date().toISOString();
        tx.put('assets', { ...asset, deletedAt: asset.deletedAt ?? now });
        for (const bill of tx.list('bills', { includeDeleted: true })) {
          if (bill.assetId === id) tx.put('bills', { ...bill, assetId: null });
        }
      });
      return;
    }
    const existing = await this.get(entity, id);
    if (!existing) return;
    const now = new Date().toISOString();
    await this.upsert(entity, {
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
  }

  async transact<T>(entities: EntityName[], fn: (tx: StoreTransaction) => T): Promise<T> {
    const names = Array.from(new Set(entities));
    const db = await this.openDb();

    const run = (data: Map<EntityName, Map<string, BaseRecord>>, household: Household | null) => {
      const writes = new Map<EntityName, Map<string, BaseRecord>>();
      const rows = (entity: EntityName): Map<string, BaseRecord> => {
        const found = data.get(entity);
        if (!found) throw new Error('Entity ' + entity + ' is not part of this transaction.');
        return found;
      };
      const tx: StoreTransaction = {
        household,
        list: <K extends EntityName>(entity: K, options?: { includeDeleted?: boolean }) =>
          Array.from(rows(entity).values())
            .filter((r) => options?.includeDeleted || r.deletedAt === null)
            .map((r) => structuredClone(r) as EntityMap[K]),
        get: <K extends EntityName>(entity: K, id: string) => {
          const r = rows(entity).get(id);
          return r ? (structuredClone(r) as EntityMap[K]) : null;
        },
        put: <K extends EntityName>(entity: K, record: EntityMap[K]) => {
          const next = touchRecord(structuredClone(record));
          rows(entity).set(next.id, next);
          let bucket = writes.get(entity);
          if (!bucket) {
            bucket = new Map();
            writes.set(entity, bucket);
          }
          bucket.set(next.id, next);
        },
      };
      return { result: fn(tx), writes };
    };

    const collect = (values: BaseRecord[]) => new Map(values.map((v) => [v.id, v]));

    if (!db) {
      const fb = this.readFallback();
      const data = new Map<EntityName, Map<string, BaseRecord>>();
      for (const name of names) {
        data.set(name, collect(Object.values(fb.entities[name]) as BaseRecord[]));
      }
      const { result, writes } = run(data, fb.household);
      if (writes.size > 0) {
        for (const [name, bucket] of writes) {
          for (const record of bucket.values()) {
            (fb.entities[name] as Record<string, BaseRecord>)[record.id] = record;
          }
        }
        this.writeFallback(fb);
        this.notify();
      }
      return result;
    }

    let changed = false;
    const result = await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([META_STORE, ...names], 'readwrite');
      const data = new Map<EntityName, Map<string, BaseRecord>>();
      let household: Household | null = null;
      let pending = names.length + 1;
      let resultValue: T;
      const ready = () => {
        pending -= 1;
        if (pending !== 0) return;
        try {
          const out = run(data, household);
          resultValue = out.result;
          for (const [name, bucket] of out.writes) {
            const store = tx.objectStore(name);
            for (const record of bucket.values()) store.put(record);
          }
          changed = out.writes.size > 0;
        } catch (error) {
          try {
            tx.abort();
          } catch {
            // Already aborted.
          }
          reject(error);
        }
      };
      const metaReq = tx.objectStore(META_STORE).get('household');
      metaReq.onsuccess = () => {
        household = (metaReq.result?.value as Household | undefined) ?? null;
        ready();
      };
      for (const name of names) {
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => {
          data.set(name, collect((req.result as BaseRecord[]) ?? []));
          ready();
        };
      }
      tx.oncomplete = () => resolve(resultValue);
      tx.onabort = () => reject(tx.error ?? new Error('The save was cancelled.'));
    });
    if (changed) this.notify();
    return result;
  }

  async exportSnapshot(): Promise<HouseholdSnapshot> {
    const db = await this.openDb();
    if (!db) {
      const household = await this.getHousehold();
      const fb = this.readFallback();
      const entities = Object.fromEntries(
        ENTITY_NAMES.map((name) => [name, Object.values(fb.entities[name])])
      );
      return structuredClone({
        ...entities,
        version: 5,
        exportedAt: new Date().toISOString(),
        household,
      }) as unknown as HouseholdSnapshot;
    }
    const household = await this.getHousehold();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([META_STORE, ...ENTITY_NAMES], 'readonly');
      const snapshot: Record<string, unknown> = {
        version: 5,
        exportedAt: new Date().toISOString(),
        household,
      };
      for (const name of ENTITY_NAMES) {
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => { snapshot[name] = req.result; };
      }
      const meta = tx.objectStore(META_STORE).get('household');
      meta.onsuccess = () => {
        if (meta.result?.value) snapshot.household = meta.result.value;
      };
      tx.oncomplete = () => resolve(snapshot as unknown as HouseholdSnapshot);
      tx.onabort = () => reject(tx.error ?? new Error('Could not export household data.'));
    });
  }

  async importSnapshot(input: unknown): Promise<void> {
    const snapshot = parseSnapshot(input);
    const db = await this.openDb();
    if (!db) {
      const fb = emptyFallbackState();
      fb.household = snapshot.household;
      fb.theme = await this.getTheme();
      for (const name of ENTITY_NAMES) {
        for (const item of snapshot[name]) {
          fb.entities[name][item.id] = item as never;
        }
      }
      this.writeFallback(fb);
      this.notify();
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, ...ENTITY_NAMES], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Could not import household data.'));
      try {
        tx.objectStore(META_STORE).put({ key: 'household', value: snapshot.household });
        for (const name of ENTITY_NAMES) {
          const store = tx.objectStore(name);
          store.clear();
          for (const item of snapshot[name]) {
            store.put(item);
          }
        }
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
    this.notify();
  }

  async clearAll(): Promise<void> {
    const fresh = createDefaultHousehold();
    const db = await this.openDb();
    if (!db) {
      const fb = emptyFallbackState();
      fb.household = fresh;
      fb.theme = await this.getTheme();
      this.writeFallback(fb);
      this.notify();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, ...ENTITY_NAMES], 'readwrite');
      tx.objectStore(META_STORE).put({ key: 'household', value: fresh });
      for (const name of ENTITY_NAMES) {
        tx.objectStore(name).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    this.notify();
  }
}

export const defaultDataStore: DataStore = new IndexedDbDataStore();
