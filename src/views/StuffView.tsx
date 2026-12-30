import React, { useMemo, useState } from 'react';
import { completionsOf } from '../lib/activity';
import { LinkedBills } from '../components/LoanDetails';
import { useHomebase } from '../store/HomebaseContext';
import { formatQty } from '../lib/format';
import { useFocusedRecord } from '../lib/navigation';
import {
  ASSET_CATEGORIES,
  STORES,
  type Asset,
  type InventoryItem,
} from '../types/models';
import {
  addDays,
  diffDays,
  formatCompactDate,
  formatCurrency,
  formatShortDate,
  formatWholeCurrency,
  parseDollarsToCents,
  parseIsoDate,
  todayIso,
 formatCadence } from '../lib/dates';
import { computeDepreciation, depreciationCsv, depreciationYearLabel } from '../lib/depreciation';
import { triggerDownload } from '../lib/ics';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';

function formatPurchaseMonth(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export const StuffView: React.FC = () => {
  const {
    inventoryItems,
    assets,
    upkeepTasks,
    completions,
    groceryItems,
    saveRecord,
    deleteRecord,
    addInventoryToGrocery,
    adjustInventoryQuantity,
    markInventoryRestocked,
  } = useHomebase();

  const [tab, setTab] = useState<'inventory' | 'assets'>('inventory');
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);

  // Inventory form state
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [invName, setInvName] = useState('');
  const [invLocation, setInvLocation] = useState('');
  const [invQty, setInvQty] = useState(1);
  const [invUnit, setInvUnit] = useState('');
  const [invThreshold, setInvThreshold] = useState(1);
  const [invStore, setInvStore] = useState<string>(STORES[0]);
  const [invCadence, setInvCadence] = useState('');
  const [invReorderQty, setInvReorderQty] = useState('');
  const [invNotes, setInvNotes] = useState('');

  // Asset form state
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState<string>(ASSET_CATEGORIES[0]);
  const [assetPurchaseDate, setAssetPurchaseDate] = useState(todayIso());
  const [assetServiceDate, setAssetServiceDate] = useState(todayIso());
  const [assetAdditionalCost, setAssetAdditionalCost] = useState('0');
  const [assetDisposedDate, setAssetDisposedDate] = useState('');
  const [assetError, setAssetError] = useState('');
  const [assetCost, setAssetCost] = useState('');
  const [assetLife, setAssetLife] = useState(5);
  const [assetSalvage, setAssetSalvage] = useState('0');
  const [assetWarranty, setAssetWarranty] = useState('');
  const [assetSerial, setAssetSerial] = useState('');
  const [assetLocation, setAssetLocation] = useState('');
  const [assetNotes, setAssetNotes] = useState('');
  const [assetReplacement, setAssetReplacement] = useState('');
  const [assetExcludeReserve, setAssetExcludeReserve] = useState(false);

  const today = todayIso();

  const sortedInventory = useMemo(
    () =>
      [...inventoryItems].sort((a, b) => {
        const aLow = a.quantity <= a.reorderThreshold ? 0 : 1;
        const bLow = b.quantity <= b.reorderThreshold ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.name.localeCompare(b.name);
      }),
    [inventoryItems]
  );

  const assetLedger = useMemo(() => {
    const rows = assets
      .map((asset) => ({
        asset,
        dep: computeDepreciation(asset, today),
        linkedTasks: upkeepTasks.filter((t) => t.assetId === asset.id),
      }))
      .sort((a, b) => b.dep.currentBookValueCents - a.dep.currentBookValueCents);

    const totals = rows.filter((r) => !r.dep.disposed).reduce(
      (acc, r) => ({
        costCents: acc.costCents + r.dep.basisCents,
        bookValueCents: acc.bookValueCents + r.dep.currentBookValueCents,
      }),
      { costCents: 0, bookValueCents: 0 }
    );

    return { rows, totals };
  }, [assets, upkeepTasks, today]);

  const isOnGroceryList = (inv: InventoryItem) =>
    groceryItems.some(
      (g) => !g.checked && g.inventoryItemId === inv.id
    );

  const openNewInv = () => {
    setEditingInv(null);
    setInvName('');
    setInvLocation('');
    setInvQty(1);
    setInvUnit('');
    setInvThreshold(1);
    setInvStore(STORES[0]);
    setInvCadence('');
    setInvReorderQty('');
    setInvNotes('');
    setInvModalOpen(true);
  };

  const openEditInv = (item: InventoryItem) => {
    setEditingInv(item);
    setInvName(item.name);
    setInvLocation(item.location);
    setInvQty(item.quantity);
    setInvUnit(item.unit);
    setInvThreshold(item.reorderThreshold);
    setInvStore(item.preferredStore);
    setInvCadence(item.cadenceDays ? String(item.cadenceDays) : '');
    setInvReorderQty(item.reorderQuantity ? String(item.reorderQuantity) : '');
    setInvNotes(item.notes);
    setInvModalOpen(true);
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) return;
    const cadence = invCadence.trim() ? Math.max(1, Number(invCadence)) : null;
    const lastPurchased = editingInv?.lastPurchasedAt ?? today;
    const nextRestock = cadence ? addDays(lastPurchased, cadence) : null;
    try {
      await saveRecord('inventoryItems', {
        id: editingInv?.id,
        name: invName.trim(),
        location: invLocation.trim(),
        quantity: Math.max(0, Number(invQty) || 0),
        unit: invUnit.trim(),
        reorderThreshold: Math.max(0, Number(invThreshold) || 0),
        preferredStore: invStore,
        cadenceDays: cadence,
        reorderQuantity: Number(invReorderQty) > 0 ? Number(invReorderQty) : null,
        lastPurchasedAt: editingInv?.lastPurchasedAt ?? null,
        nextRestockAt: nextRestock,
        notes: invNotes.trim(),
      });
    } catch {
      return;
    }
    setInvModalOpen(false);
  };

  const adjustQty = async (item: InventoryItem, delta: number) => {
    await adjustInventoryQuantity(item, delta);
  };

  const openNewAsset = () => {
    setEditingAsset(null);
    setAssetName('');
    setAssetCategory(ASSET_CATEGORIES[0]);
    setAssetPurchaseDate(today);
    setAssetServiceDate(today);
    setAssetAdditionalCost('0');
    setAssetDisposedDate('');
    setAssetError('');
    setAssetCost('');
    setAssetLife(10);
    setAssetSalvage('0');
    setAssetWarranty('');
    setAssetSerial('');
    setAssetLocation('');
    setAssetNotes('');
    setAssetReplacement('');
    setAssetExcludeReserve(false);
    setAssetModalOpen(true);
  };

  const openEditAsset = (asset: Asset) => {
    setEditingAsset(asset);
    setAssetName(asset.name);
    setAssetCategory(asset.category);
    setAssetPurchaseDate(asset.purchaseDate);
    setAssetServiceDate(asset.placedInServiceDate || asset.purchaseDate);
    setAssetAdditionalCost(((asset.additionalCostCents ?? 0) / 100).toFixed(2));
    setAssetDisposedDate(asset.disposedDate ?? '');
    setAssetError('');
    setAssetCost((asset.costCents / 100).toFixed(2));
    setAssetLife(asset.usefulLifeYears);
    setAssetSalvage((asset.salvageValueCents / 100).toFixed(2));
    setAssetWarranty(asset.warrantyExpiresAt ?? '');
    setAssetSerial(asset.serialNumber);
    setAssetLocation(asset.location);
    setAssetNotes(asset.notes);
    setAssetReplacement(typeof asset.replacementCostCents === 'number' ? (asset.replacementCostCents / 100).toFixed(2) : '');
    setAssetExcludeReserve(Boolean(asset.excludeFromReserve));
    setAssetModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    const amounts = [assetCost, assetAdditionalCost, assetSalvage, assetReplacement];
    if (amounts.some((value) => value.trim() !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      setAssetError('Enter zero or a positive amount for each cost, the salvage value, and the replacement cost.');
      return;
    }
    const serviceDate = assetServiceDate || assetPurchaseDate;
    if (assetDisposedDate && assetDisposedDate < serviceDate) {
      setAssetError('The disposal date must be on or after the placed-in-service date.');
      return;
    }
    try {
      const saved = await saveRecord('assets', {
        id: editingAsset?.id,
        name: assetName.trim(),
        category: assetCategory,
        purchaseDate: assetPurchaseDate,
        placedInServiceDate: serviceDate,
        costCents: parseDollarsToCents(assetCost),
        additionalCostCents: parseDollarsToCents(assetAdditionalCost),
        disposedDate: assetDisposedDate || null,
        usefulLifeYears: Math.max(1, Number(assetLife) || 1),
        salvageValueCents: parseDollarsToCents(assetSalvage),
        warrantyExpiresAt: assetWarranty || null,
        serialNumber: assetSerial.trim(),
        location: assetLocation.trim(),
        notes: assetNotes.trim(),
        replacementCostCents: assetReplacement.trim() === '' ? null : parseDollarsToCents(assetReplacement),
        excludeFromReserve: assetExcludeReserve,
      });
      setExpandedAssetId(saved.id);
    } catch {
      return;
    }
    setAssetModalOpen(false);
  };

  useFocusedRecord(['purchase'], inventoryItems, (item) => {
    setTab('inventory');
    openEditInv(item);
  });
  useFocusedRecord(['warranty'], assets, (asset) => {
    setTab('assets');
    setExpandedAssetId(asset.id);
    requestAnimationFrame(() => {
      document.getElementById('asset-' + asset.id)?.scrollIntoView({ block: 'start' });
    });
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Stuff</h1>
        </div>
        <div className="page-actions">
          <div className="tabs" role="tablist" aria-label="Stuff sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inventory'}
              className={`tab-btn ${tab === 'inventory' ? 'active' : ''}`}
              onClick={() => setTab('inventory')}
            >
              Inventory ({inventoryItems.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'assets'}
              className={`tab-btn ${tab === 'assets' ? 'active' : ''}`}
              onClick={() => setTab('assets')}
            >
              Assets ({assets.length})
            </button>
          </div>
          {tab === 'inventory' ? (
            <button type="button" className="btn btn-primary" onClick={openNewInv}>
              Add inventory item
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={openNewAsset}>
              Add asset
            </button>
          )}
        </div>
      </div>

      {tab === 'inventory' ? (
        sortedInventory.length === 0 ? (
          <EmptyState
            message="Inventory is empty."
            actionLabel="Add inventory item"
            onAction={openNewInv}
          />
        ) : (
          <div className="list">
            {sortedInventory.map((item) => {
              const low = item.quantity <= item.reorderThreshold;
              const onList = isOnGroceryList(item);
              return (
                <div className="list-row inventory-row" key={item.id}>
                  <div className="list-row-main">
                    <div className="list-row-title">{item.name}</div>
                    <div className="list-row-meta inventory-meta">
                      {item.location && <span>{item.location}</span>}
                      <span>{item.preferredStore}</span>
                      {item.cadenceDays && (
                        <>
                          <span className="num">{formatCadence(item.cadenceDays)}</span>
                          {item.nextRestockAt && <span className="num">Next {formatCompactDate(item.nextRestockAt)}</span>}
                        </>
                      )}
                    </div>
                    {low && (
                      <div className="list-row-meta inventory-status">
                        <span className="num status-warning">
                          {formatQty(item.quantity, item.unit)} left, reorder at {item.reorderThreshold}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="list-row-actions">
                    <span className="qty-stepper">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void adjustQty(item, -1)}
                        aria-label={`Decrease ${item.name}`}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void markInventoryRestocked(item, item.quantity + 1)}
                        aria-label={`Increase ${item.name}`}
                      >
                        +
                      </button>
                    </span>
                    {onList ? (
                      <span className="text-sm status-ok">On list</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void addInventoryToGrocery(item)}
                      >
                        To grocery list
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEditInv(item)}>
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <>
          {assetLedger.rows.length === 0 ? (
            <EmptyState
              message="No assets logged."
              actionLabel="Add asset"
              onAction={openNewAsset}
            />
          ) : (
            <div className="list">
              {assetLedger.rows.map(({ asset, dep, linkedTasks }) => {
                const expanded = expandedAssetId === asset.id;
                const warrantyDays = asset.warrantyExpiresAt ? diffDays(today, asset.warrantyExpiresAt) : null;
                return (
                  <div
                    className="list-row asset-row"
                    id={'asset-' + asset.id}
                    key={asset.id}
                    style={{ flexDirection: 'column', alignItems: 'stretch' }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                      <div className="list-row-main">
                        <div className="list-row-title">{asset.name}</div>
                        <div className="list-row-meta">
                          <span>{asset.category}</span>
                          <span className="num">Bought {formatPurchaseMonth(asset.purchaseDate)}</span>
                          <span className="num">Cost {formatWholeCurrency(dep.basisCents)}</span>
                          {asset.disposedDate && <span className="num">{dep.disposed ? 'Disposed' : 'Disposal'} {formatShortDate(asset.disposedDate)}</span>}
                          <span className="num">Book value {formatWholeCurrency(dep.currentBookValueCents)}</span>
                          {asset.location && <span>{asset.location}</span>}
                          {asset.serialNumber && <span className="num">Serial {asset.serialNumber}</span>}
                          {asset.warrantyExpiresAt && (
                            <span
                              className={`num ${
                                warrantyDays !== null && warrantyDays < 0
                                  ? 'muted'
                                  : warrantyDays !== null && warrantyDays <= 60
                                  ? 'status-soon'
                                  : ''
                              }`}
                            >
                              Warranty {warrantyDays !== null && warrantyDays < 0 ? 'expired' : 'thru'}{' '}
                              {formatShortDate(asset.warrantyExpiresAt)}
                            </span>
                          )}
                          {linkedTasks.length > 0 && <span>{linkedTasks.length} linked upkeep</span>}
                        </div>
                      </div>
                      <div className="list-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          aria-expanded={expanded}
                          aria-controls={expanded ? 'asset-schedule-' + asset.id : undefined}
                          onClick={() => setExpandedAssetId(expanded ? null : asset.id)}
                        >
                          {expanded ? 'Hide' : 'Schedule'}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEditAsset(asset)}>
                          Edit
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="asset-detail" id={'asset-schedule-' + asset.id}>
                        <div className="list-row-meta" style={{ marginBottom: 10 }}>
                          <span className="num">In service {formatShortDate(asset.placedInServiceDate || asset.purchaseDate)}</span>
                          <span className="num">Useful life {asset.usefulLifeYears} {asset.usefulLifeYears === 1 ? 'year' : 'years'}</span>
                          <span className="num">Salvage {formatWholeCurrency(Math.min(dep.basisCents, Math.max(0, asset.salvageValueCents)))}</span>
                          <span className="num">{formatCurrency(dep.monthlyDepreciationCents)}/mo</span>
                        </div>
                        {asset.notes && <p style={{ margin: '0 0 8px' }}>{asset.notes}</p>}

                        <LinkedBills asset={asset} bookValueCents={dep.currentBookValueCents} />

                        <div className="depreciation-heading">
                          <div className="depreciation-note">
                            Straight-line estimate. Not tax advice.{' '}
                            <a href="https://www.irs.gov/publications/p946" target="_blank" rel="noreferrer">IRS Publication 946</a>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => triggerDownload('homebase-depreciation-' + asset.id + '.csv', depreciationCsv(dep), 'text/csv;charset=utf-8')}
                          >
                            Export CSV
                          </button>
                        </div>
                        <div className="table-wrap depreciation-table">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Year</th>
                                <th className="align-right">Depreciation</th>
                                <th className="align-right">Accumulated</th>
                                <th className="align-right">Ending book value</th>
                              </tr>
                            </thead>
                            <tbody>
                              {dep.schedule.map((row) => (
                                <tr key={row.yearNumber}>
                                  <td className="num">{depreciationYearLabel(row, asset.placedInServiceDate || asset.purchaseDate)}</td>
                                  <td className="num align-right">{formatCurrency(row.annualExpenseCents)}</td>
                                  <td className="num align-right">{formatCurrency(row.accumulatedCents)}</td>
                                  <td className="num align-right">{formatCurrency(row.endingBookValueCents)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {linkedTasks.length > 0 && (
                          <div style={{ marginTop: 12 }}>
                            <div className="section-title" style={{ marginBottom: 4 }}>
                              Linked upkeep tasks
                            </div>
                            <div className="list">
                              {linkedTasks.map((t) => (
                                <div className="list-row" key={t.id} style={{ padding: '4px 0' }}>
                                  <span>{t.title}</span>
                                  <span className="list-row-meta">
                                    <span className="num">{dep.disposed ? 'Asset disposed' : 'Next due ' + formatShortDate(t.nextDueAt)}</span>
                                    {completionsOf('upkeep', t.id, completions)[0] && (
                                      <span className="num">Last done {formatShortDate(completionsOf('upkeep', t.id, completions)[0].doneAt)}</span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {assetLedger.rows.length > 0 && (
            <p className="asset-total num">
              Total book value {formatWholeCurrency(assetLedger.totals.bookValueCents)} of {formatWholeCurrency(assetLedger.totals.costCents)} cost
            </p>
          )}
        </>
      )}

      {/* Inventory Modal */}
      <Modal
        open={invModalOpen}
        title={editingInv ? 'Edit inventory item' : 'Add inventory item'}
        onClose={() => setInvModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveInv(e)} className="form-grid">
          <div className="field">
            <label htmlFor="inv-name">Item name</label>
            <input
              id="inv-name"
              className="input"
              required
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              placeholder="e.g. 20x25x1 HVAC Filters"
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="inv-loc">Location</label>
              <input
                id="inv-loc"
                className="input"
                value={invLocation}
                onChange={(e) => setInvLocation(e.target.value)}
                placeholder="e.g. Garage shelf, Pantry"
              />
            </div>
            <div className="field">
              <label htmlFor="inv-store">Preferred store</label>
              <select
                id="inv-store"
                className="select"
                value={invStore}
                onChange={(e) => setInvStore(e.target.value)}
              >
                {STORES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="inv-qty">Quantity on hand</label>
              <input
                id="inv-qty"
                type="number"
                min={0}
                className="input num"
                required
                value={invQty}
                onChange={(e) => setInvQty(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="inv-unit">Unit (optional)</label>
              <input
                id="inv-unit"
                className="input"
                value={invUnit}
                onChange={(e) => setInvUnit(e.target.value)}
                placeholder="e.g. boxes, filters, bags"
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="inv-thresh">Reorder threshold</label>
              <input
                id="inv-thresh"
                type="number"
                min={0}
                className="input num"
                required
                value={invThreshold}
                onChange={(e) => setInvThreshold(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="inv-cadence">Recurring purchase cadence (days, optional)</label>
              <input
                id="inv-cadence"
                type="number"
                min={1}
                className="input num"
                value={invCadence}
                onChange={(e) => setInvCadence(e.target.value)}
                placeholder="e.g. 90"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="inv-reorder">Minimum reorder quantity (optional)</label>
            <input
              id="inv-reorder"
              type="number"
              min={0}
              step="any"
              className="input num"
              value={invReorderQty}
              onChange={(e) => setInvReorderQty(e.target.value)}
              placeholder="1"
            />
          </div>
          <div className="field">
            <label htmlFor="inv-notes">Notes</label>
            <textarea
              id="inv-notes"
              className="textarea"
              value={invNotes}
              onChange={(e) => setInvNotes(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            {editingInv && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  await deleteRecord('inventoryItems', editingInv.id);
                  setInvModalOpen(false);
                }}
              >
                Delete
              </button>
            )}
            <button type="button" className="btn" onClick={() => setInvModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingInv ? 'Save changes' : 'Add inventory item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Asset Modal */}
      <Modal
        open={assetModalOpen}
        title={editingAsset ? 'Edit capitalized asset' : 'Add capitalized asset'}
        onClose={() => setAssetModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveAsset(e)} className="form-grid">
          <div className="field">
            <label htmlFor="as-name">Asset name</label>
            <input
              id="as-name"
              className="input"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="e.g. Bosch 800 Series Dishwasher"
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-cat">Category</label>
              <select
                id="as-cat"
                className="select"
                value={assetCategory}
                onChange={(e) => setAssetCategory(e.target.value)}
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="as-date">Purchase date</label>
              <input
                id="as-date"
                type="date"
                className="input"
                required
                value={assetPurchaseDate}
                onChange={(e) => {
                  const value = e.target.value;
                  if (assetServiceDate === assetPurchaseDate || !assetServiceDate) setAssetServiceDate(value);
                  setAssetPurchaseDate(value);
                }}
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-cost">Purchase cost (USD)</label>
              <input
                id="as-cost"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                required
                value={assetCost}
                onChange={(e) => setAssetCost(e.target.value)}
                placeholder="1500.00"
              />
            </div>
            <div className="field">
              <label htmlFor="as-salvage">Salvage value (USD)</label>
              <input
                id="as-salvage"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                value={assetSalvage}
                onChange={(e) => setAssetSalvage(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-additional">Additional costs (USD)</label>
              <input
                id="as-additional"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                value={assetAdditionalCost}
                onChange={(e) => setAssetAdditionalCost(e.target.value)}
                aria-describedby="as-additional-help"
              />
              <span id="as-additional-help" className="muted text-sm">Tax, delivery, and installation</span>
            </div>
            <div className="field">
              <label htmlFor="as-service">Placed in service</label>
              <input
                id="as-service"
                type="date"
                className="input"
                required
                value={assetServiceDate}
                onChange={(e) => setAssetServiceDate(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-life">Useful life (years)</label>
              <input
                id="as-life"
                type="number"
                min={1}
                max={50}
                className="input num"
                required
                value={assetLife}
                onChange={(e) => setAssetLife(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="as-warranty">Warranty expires (optional)</label>
              <input
                id="as-warranty"
                type="date"
                className="input"
                value={assetWarranty}
                onChange={(e) => setAssetWarranty(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="as-disposed">Disposal date (optional)</label>
            <input
              id="as-disposed"
              type="date"
              className="input"
              min={assetServiceDate || undefined}
              value={assetDisposedDate}
              onChange={(e) => setAssetDisposedDate(e.target.value)}
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-loc">Location</label>
              <input
                id="as-loc"
                className="input"
                value={assetLocation}
                onChange={(e) => setAssetLocation(e.target.value)}
                placeholder="e.g. Kitchen, Garage"
              />
            </div>
            <div className="field">
              <label htmlFor="as-serial">Serial / VIN (optional)</label>
              <input
                id="as-serial"
                className="input num"
                value={assetSerial}
                onChange={(e) => setAssetSerial(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="as-replacement">Replacement cost (optional)</label>
              <input
                id="as-replacement"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                value={assetReplacement}
                onChange={(e) => setAssetReplacement(e.target.value)}
                aria-describedby="as-replacement-help"
              />
              <span id="as-replacement-help" className="muted text-sm">Leave blank to estimate from inflation</span>
            </div>
            <div className="field reserve-exclude">
              <label className="checkbox-row" htmlFor="as-exclude-reserve">
                <input
                  id="as-exclude-reserve"
                  type="checkbox"
                  className="checkbox-input"
                  checked={assetExcludeReserve}
                  onChange={(e) => setAssetExcludeReserve(e.target.checked)}
                />
                Exclude from maintenance reserve
              </label>
            </div>
          </div>
          {assetError && <p className="form-error" role="alert">{assetError}</p>}
          <div className="field">
            <label htmlFor="as-notes">Notes</label>
            <textarea
              id="as-notes"
              className="textarea"
              value={assetNotes}
              onChange={(e) => setAssetNotes(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            {editingAsset && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  await deleteRecord('assets', editingAsset.id);
                  setAssetModalOpen(false);
                }}
              >
                Delete
              </button>
            )}
            <button type="button" className="btn" onClick={() => setAssetModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingAsset ? 'Save changes' : 'Add asset'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
