import React, { useMemo, useRef, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { STORES, type GrocerySource } from '../types/models';
import { todayIso, addDays } from '../lib/dates';
import { EmptyState } from '../components/EmptyState';

const SOURCE_LABELS: Record<GrocerySource, string> = {
  'low-stock': 'Low stock',
  recurring: 'Recurring',
  'low-stock-and-recurring': 'Low stock and recurring',
  inventory: 'From inventory',
};

export const ListsView: React.FC = () => {
  const {
    groceryItems,
    inventoryItems,
    saveRecord,
    deleteRecord,
    toggleGroceryItem,
    clearCheckedGroceries,
    addInventoryToGrocery,
  } = useHomebase();

  const [name, setName] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const [quantity, setQuantity] = useState('');
  const [store, setStore] = useState<string>(STORES[0]);
  const [filterStore, setFilterStore] = useState<string>('ALL');

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveRecord('groceryItems', {
      name: name.trim(),
      quantity: quantity.trim(),
      store,
      checked: false,
      inventoryItemId: null,
      notes: '',
    });
    setName('');
    setQuantity('');
  };

  const checkedCount = groceryItems.filter((g) => g.checked).length;
  const openCount = groceryItems.length - checkedCount;

  const grouped = useMemo(() => {
    const filtered =
      filterStore === 'ALL'
        ? groceryItems
        : groceryItems.filter((g) => g.store === filterStore);

    const storeOrder: string[] = [...STORES];
    const map = new Map<string, typeof groceryItems>();

    for (const item of filtered) {
      const key = item.store || 'Other';
      const bucket = map.get(key);
      if (bucket) bucket.push(item);
      else map.set(key, [item]);
    }

    const keys = Array.from(map.keys()).sort((a, b) => {
      const ia = storeOrder.indexOf(a);
      const ib = storeOrder.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });

    return keys.map((k) => ({
      store: k,
      items: (map.get(k) ?? []).sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name)),
    }));
  }, [groceryItems, filterStore]);

  const weekOut = addDays(todayIso(), 7);
  const suggestedRestocks = inventoryItems.filter((item) => {
    const needs = item.quantity <= item.reorderThreshold || (item.nextRestockAt !== null && item.nextRestockAt <= weekOut);
    if (!needs) return false;
    return !groceryItems.some((g) => !g.checked && g.inventoryItemId === item.id);
  });

  const filteredSuggestions =
    filterStore === 'ALL'
      ? suggestedRestocks
      : suggestedRestocks.filter((inv) => (inv.preferredStore || 'Other') === filterStore);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Lists</h1>
          <p className="page-subtitle">
            {openCount} open{checkedCount > 0 ? ` · ${checkedCount} checked` : ''}
          </p>
        </div>
        <div className="page-actions">
          <select
            aria-label="Filter by store"
            className="select"
            style={{ width: 'auto', minHeight: 34 }}
            value={filterStore}
            onChange={(e) => setFilterStore(e.target.value)}
          >
            <option value="ALL">All stores</option>
            {STORES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {checkedCount > 0 && (
            <button type="button" className="btn" onClick={() => void clearCheckedGroceries()}>
              Clear checked ({checkedCount})
            </button>
          )}
        </div>
      </div>

      <form className="quick-add" onSubmit={(e) => void handleQuickAdd(e)}>
        <input
          className="input"
          ref={nameRef}
          aria-label="Grocery item name"
          placeholder="Item name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input"
          aria-label="Quantity"
          placeholder="Qty"
          style={{ flex: '0 1 95px' }}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <select
          className="select"
          aria-label="Store"
          value={store}
          onChange={(e) => setStore(e.target.value)}
        >
          {STORES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary">
          Add item
        </button>
      </form>

      {grouped.length === 0 ? (
        filterStore !== 'ALL' && groceryItems.length > 0 ? (
        <EmptyState
          message={`No items for ${filterStore}.`}
          actionLabel="Show all stores"
          onAction={() => setFilterStore('ALL')}
        />
      ) : (
        <EmptyState message="Grocery list is empty." actionLabel="Add item" onAction={() => nameRef.current?.focus()} />
      )
      ) : (
        grouped.map((group) => (
          <section className="store-group" key={group.store}>
            <h2 className="store-group-title">
              <span>{group.store}</span>
              <span className="muted num text-sm">
                {group.items.filter((i) => !i.checked).length} remaining
              </span>
            </h2>
            <div className="list">
              {group.items.map((item) => (
                <div className="list-row" key={item.id}>
                  <label className="checkbox-row list-row-main" style={{ alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      className="checkbox-input"
                      style={{ marginTop: 2 }}
                      checked={item.checked}
                      onChange={() => void toggleGroceryItem(item)}
                    />
                    <span>
                      <span className={`list-row-title ${item.checked ? 'checked' : ''}`}>
                        {item.name}
                      </span>
                      {(item.quantity || item.notes || item.inventoryItemId) && (
                        <span className="list-row-meta">
                          {item.source && <span>{SOURCE_LABELS[item.source]}</span>}
                          {!item.source && item.inventoryItemId && <span>From inventory</span>}
                          {item.quantity && <span className="num">{item.quantity}</span>}
                          {item.notes && <span>{item.notes}</span>}
                          {item.restocked && <span>Added to inventory</span>}
                        </span>
                      )}
                    </span>
                  </label>
                  <div className="list-row-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void deleteRecord('groceryItems', item.id)}
                      aria-label={`Remove ${item.name}`}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {filteredSuggestions.length > 0 && (
        <section className="section" style={{ marginTop: 24 }}>
          <div className="section-head">
            <h2 className="section-title">Not on grocery list</h2>
          </div>
          <div className="list">
            {filteredSuggestions.map((inv) => (
              <div className="list-row" key={inv.id}>
                <div className="list-row-main">
                  <div className="list-row-title">{inv.name}</div>
                  <div className="list-row-meta">
                    <span>{inv.preferredStore}</span>
                    <span className="num">
                      {inv.quantity} {inv.unit || 'left'} (min {inv.reorderThreshold})
                    </span>
                  </div>
                </div>
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void addInventoryToGrocery(inv)}
                  >
                    Add to list
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
