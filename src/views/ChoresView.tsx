import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { useFocusedRecord } from '../lib/navigation';
import type { Chore, ChoreRecurrence } from '../types/models';
import { formatRelativeDue, formatShortDate, todayIso } from '../lib/dates';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { SupplyFields, SupplyStatus, fromSupplyDraft, toSupplyDraft } from '../components/SupplyFields';
import { assigneesOf, completionsOf } from '../lib/activity';
import { MEMBER_COLORS } from '../lib/format';

export const ChoresView: React.FC = () => {
  const { chores, members, choreAssignees, completions, saveRecord, saveChore, deleteRecord, completeChore } = useHomebase();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Chore | null>(null);
  const [title, setTitle] = useState('');
  const [recurrence, setRecurrence] = useState<ChoreRecurrence>('weekly');
  const [nextDueAt, setNextDueAt] = useState(todayIso());
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [supply, setSupply] = useState(toSupplyDraft());

  const [newMemberName, setNewMemberName] = useState('');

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
    setModalOpen(false);
  };

  const handleQuickAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const palette = MEMBER_COLORS;
    await saveRecord('members', {
      name: newMemberName.trim(),
      role: members.length === 0 ? 'owner' : 'adult',
      color: palette[members.length % palette.length],
    });
    setNewMemberName('');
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

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Household members ({members.length})</h2>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {members.map((m) => (
            <span
              key={m.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '4px 8px',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                background: 'var(--surface)',
                fontSize: 14,
              }}
            >
              <span className="member-dot" style={{ background: m.color }} />
              {m.name}
            </span>
          ))}
          <form
            onSubmit={(e) => void handleQuickAddMember(e)}
            style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}
          >
            <input
              className="input"
              style={{ width: 160, minHeight: 44, fontSize: 16 }}
              placeholder="Add member..."
              aria-label="New household member name"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">
              Add member
            </button>
          </form>
        </div>
      </section>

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
            const rotationNames = choreAssigneeIds
              .map((id) => memberMap.get(id)?.name)
              .filter(Boolean)
              .join(' → ');

            return (
              <div className="list-row" key={chore.id}>
                <div className="list-row-main">
                  <div className="list-row-title">{chore.title}</div>
                  <div className="list-row-meta">
                    <span>
                      {currentMember ? (
                        <>
                          <span className="member-dot" style={{ background: currentMember.color }} />
                          Up next: {currentMember.name}
                        </>
                      ) : (
                        'Unassigned'
                      )}
                    </span>
                    <span>{chore.recurrence}</span>
                    <span className={`num status-${due.status}`}>{due.label}</span>
                    {choreAssigneeIds.length > 1 && <span>Rotation: {rotationNames}</span>}
                    {chore.lastCompletedAt && <span>Last: {formatShortDate(chore.lastCompletedAt)}</span>}
                    <SupplyStatus routine={chore} />
                  </div>
                </div>
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void completeChore(chore)}
                  >
                    Done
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
            <label>Assignees (rotates automatically when more than one is selected)</label>
            {members.length === 0 ? (
              <p className="muted text-sm" style={{ margin: 0 }}>
                Add household members above or in Settings to assign chores.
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
