import React from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { SupplyLink } from '../types/models';
import { formatQty } from '../lib/format';
import { UPKEEP_TEMPLATES } from '../lib/templates';

export interface SupplyDraft {
  id: string;
  quantity: string;
}

export function toSupplyDraft(record?: SupplyLink | null): SupplyDraft {
  return {
    id: record?.supplyInventoryItemId ?? '',
    quantity: String(record?.supplyQuantity ?? 1),
  };
}

export function fromSupplyDraft(draft: SupplyDraft): SupplyLink {
  return draft.id
    ? { supplyInventoryItemId: draft.id, supplyQuantity: Number(draft.quantity) || 1 }
    : { supplyInventoryItemId: null, supplyQuantity: null };
}

export const SupplyFields: React.FC<{
  prefix: string;
  title: string;
  value: SupplyDraft;
  onChange: (value: SupplyDraft) => void;
}> = ({ prefix, title, value, onChange }) => {
  const { inventoryItems } = useHomebase();
  const selected = inventoryItems.find((i) => i.id === value.id);
  const template = UPKEEP_TEMPLATES.find((t) => t.title.toLowerCase() === title.trim().toLowerCase());

  return (
    <div>
      <div className={selected ? 'form-grid form-grid-2' : ''}>
        <div className="field">
          <label htmlFor={prefix + '-supply'}>Inventory supply (optional)</label>
          <select
            id={prefix + '-supply'}
            className="select"
            value={selected ? value.id : ''}
            onChange={(e) => onChange({ ...value, id: e.target.value })}
          >
            <option value="">None</option>
            {inventoryItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({formatQty(item.quantity, item.unit)} on hand)
              </option>
            ))}
          </select>
        </div>
        {selected && (
          <div className="field">
            <label htmlFor={prefix + '-supply-qty'}>
              Used per completion{selected.unit ? ' (' + selected.unit + ')' : ''}
            </label>
            <input
              id={prefix + '-supply-qty'}
              type="number"
              className="input"
              min="0.001"
              step="0.001"
              required
              value={value.quantity}
              onChange={(e) => onChange({ ...value, quantity: e.target.value })}
            />
          </div>
        )}
      </div>
      {!selected && template?.suggestedSupply && (
        <p className="muted text-sm" style={{ margin: '4px 0 0' }}>
          Suggested supply: {template.suggestedSupply}.
        </p>
      )}
    </div>
  );
};

export const SupplyStatus: React.FC<{ routine: SupplyLink }> = ({ routine }) => {
  const { inventoryItems } = useHomebase();
  if (!routine.supplyInventoryItemId) return null;
  const item = inventoryItems.find((i) => i.id === routine.supplyInventoryItemId);
  if (!item) return null;
  return (
    <span>
      {item.name}: uses {routine.supplyQuantity ?? 1}, {formatQty(item.quantity, item.unit)} left
    </span>
  );
};
