import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { STORES } from '../types/models';
import { todayIso, addDays } from '../lib/dates';
import { EmptyState } from '../components/EmptyState';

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
    return !groceryItems.some(
      (g) => !g.checked && (g.inventoryItemId === item.id || g.name.toLowerCase() === item.name.toLowerCase())
    );
  });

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
          aria-label="Grocery item name"
          placeholder="Add item (e.g. Organic whole milk)"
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
          Add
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
        <EmptyState message="Grocery list is empty. Type an item above, pick a store, and press Add." />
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
                      {(item.quantity || item.notes) && (
                        <span className="list-row-meta">
                          {item.quantity && <span className="num">{item.quantity}</span>}
                          {item.notes && <span>{item.notes}</span>}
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

      {suggestedRestocks.length > 0 && (
        <section className="section" style={{ marginTop: 24 }}>
          <div className="section-head">
            <h2 className="section-title">Low inventory &amp; restocks due</h2>
          </div>
          <div className="list">
            {suggestedRestocks.map((inv) => (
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
