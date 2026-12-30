import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { useFocusedRecord, useNavigation } from '../lib/navigation';
import type { Chore, ChoreRecurrence } from '../types/models';
import { formatRelativeDue, formatCompactDate, formatShortDate, todayIso } from '../lib/dates';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { SupplyFields, SupplyStatus, fromSupplyDraft, toSupplyDraft } from '../components/SupplyFields';
import { assigneesOf, completionsOf } from '../lib/activity';
import { formatChoreCadence } from '../lib/calendar';

export const ChoresView: React.FC = () => {
  const { chores, members, choreAssignees, completions, saveChore, deleteRecord, completeChore } = useHomebase();
  const { navigate } = useNavigation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Chore | null>(null);
  const [title, setTitle] = useState('');
  const [recurrence, setRecurrence] = useState<ChoreRecurrence>('weekly');
  const [nextDueAt, setNextDueAt] = useState(todayIso());
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [supply, setSupply] = useState(toSupplyDraft());

  const sorted = useMemo(
    () => [...chores].sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)),
    [chores]
  );

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setRecurrence('weekly');
    setNextDueAt(todayIso());
    setAssigneeIds(members.map((m) => m.id));
    setNotes('');
    setSupply(toSupplyDraft());
    setModalOpen(true);
  };

  const openEdit = (chore: Chore) => {
    setEditing(chore);
    setTitle(chore.title);
    setRecurrence(chore.recurrence);
    setNextDueAt(chore.nextDueAt);
    setAssigneeIds(assigneesOf(chore.id, choreAssignees));
    setNotes(chore.notes);
    setSupply(toSupplyDraft(chore));
    setModalOpen(true);
  };

  const toggleAssignee = (id: string) => {
    setAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await saveChore({
        id: editing?.id,
        title: title.trim(),
        recurrence,
        nextDueAt,
        currentAssigneeIndex: editing
          ? Math.min(editing.currentAssigneeIndex, Math.max(0, assigneeIds.length - 1))
          : 0,
        lastCompletedAt: editing?.lastCompletedAt ?? null,
        notes: notes.trim(),
        ...fromSupplyDraft(supply),
      }, assigneeIds);
    } catch {
      return;
    }
    setModalOpen(false);
  };

  useFocusedRecord(['chore'], chores, openEdit);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Chores</h1>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={openNew}>
            Add chore
          </button>
        </div>
      </div>

      {members.length === 0 && (
        <div className="section chores-no-members">
          <p className="muted">Add household members in Settings to rotate chores.</p>
          <button type="button" className="btn btn-sm" onClick={() => navigate('settings')}>Open Settings</button>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyState
          message="No chores assigned."
          actionLabel="Add chore"
          onAction={openNew}
        />
      ) : (
        <div className="list">
          {sorted.map((chore) => {
            const choreAssigneeIds = assigneesOf(chore.id, choreAssignees);
            const due = formatRelativeDue(chore.nextDueAt);
            const currentId =
              choreAssigneeIds.length > 0
                ? choreAssigneeIds[chore.currentAssigneeIndex % choreAssigneeIds.length]
                : null;
            const currentMember = currentId ? memberMap.get(currentId) : null;
            return (
              <div className="list-row" key={chore.id}>
                <div className="list-row-main">
                  <div className="list-row-title">{chore.title}</div>
                  <div className="list-row-meta">
                    <span>
                      {currentMember ? (
                        <>
                          <span className="member-dot" style={{ background: currentMember.color }} />
                          {currentMember.name} is next
                        </>
                      ) : (
                        'No one assigned'
                      )}
                    </span>
                    <span>{formatChoreCadence(chore.recurrence)}</span>
                    <span className={`num status-${due.status}`}>{due.label}</span>
                    {chore.lastCompletedAt && <span>Last done {formatCompactDate(chore.lastCompletedAt)}</span>}
                    <SupplyStatus routine={chore} />
                  </div>
                </div>
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void completeChore(chore)}
                  >
                    Mark done
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(chore)}>
                    Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit chore' : 'Add chore'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="form-grid">
          <div className="field">
            <label htmlFor="ch-title">Chore</label>
            <input
              id="ch-title"
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Take trash bins to curb"
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="ch-rec">Recurrence</label>
              <select
                id="ch-rec"
                className="select"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as ChoreRecurrence)}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Every 2 weeks</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ch-due">Next due</label>
              <input
                id="ch-due"
                type="date"
                className="input"
                required
                value={nextDueAt}
                onChange={(e) => setNextDueAt(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label>Assignees</label>
            {members.length === 0 ? (
              <p className="muted text-sm" style={{ margin: 0 }}>
                Add household members in Settings to assign chores.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 4 }}>
                {members.map((m) => (
                  <label className="checkbox-row" key={m.id}>
                    <input
                      type="checkbox"
                      className="checkbox-input"
                      checked={assigneeIds.includes(m.id)}
                      onChange={() => toggleAssignee(m.id)}
                    />
                    <span>{m.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <SupplyFields prefix="ch" title={title} value={supply} onChange={setSupply} />
          {assigneeIds.length > 1 && (
            <p className="muted text-sm" style={{ margin: 0 }}>
              Rotation: {assigneeIds.map((id) => memberMap.get(id)?.name).filter(Boolean).join(' → ')}
            </p>
          )}
          <div className="field">
            <label htmlFor="ch-notes">Notes</label>
            <textarea
              id="ch-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {editing && (
            <details>
              <summary>Completion history ({completionsOf('chore', editing.id, completions).length})</summary>
              <div className="list">
                {completionsOf('chore', editing.id, completions).map((h) => (
                  <div className="list-row" key={h.id} style={{ padding: '4px 0' }}>
                    <span className="num">{formatShortDate(h.doneAt)}</span>
                    <span className="muted">{(h.memberId && memberMap.get(h.memberId)?.name) || 'Unassigned'}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className="modal-footer">
            {editing && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  await deleteRecord('chores', editing.id);
                  setModalOpen(false);
                }}
              >
                Delete
              </button>
            )}
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Save changes' : 'Add chore'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
