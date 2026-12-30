import React, { useMemo, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import { UPKEEP_CATEGORIES, type IntervalUnit, type UpkeepTask } from '../types/models';
import { addInterval, formatRelativeDue, formatShortDate, todayIso } from '../lib/dates';
import { UPKEEP_TEMPLATES, type UpkeepTemplate } from '../lib/templates';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { IconPlus } from '../components/Icons';

export const UpkeepView: React.FC = () => {
  const { upkeepTasks, assets, saveRecord, deleteRecord, completeUpkeepTask } = useHomebase();

  const [modalOpen, setModalOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [doneModalTask, setDoneModalTask] = useState<UpkeepTask | null>(null);
  const [doneNote, setDoneNote] = useState('');
  const [doneDate, setDoneDate] = useState(todayIso());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [editing, setEditing] = useState<UpkeepTask | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(UPKEEP_CATEGORIES[0]);
  const [intervalValue, setIntervalValue] = useState(3);
  const [intervalUnit, setIntervalUnit] = useState<IntervalUnit>('months');
  const [nextDueAt, setNextDueAt] = useState(todayIso());
  const [assetId, setAssetId] = useState('');
  const [notes, setNotes] = useState('');

  const sorted = useMemo(
    () => [...upkeepTasks].sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt)),
    [upkeepTasks]
  );

  const assetName = (id: string | null) =>
    id ? assets.find((a) => a.id === id)?.name ?? '' : '';

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory(UPKEEP_CATEGORIES[0]);
    setIntervalValue(3);
    setIntervalUnit('months');
    setNextDueAt(addInterval(todayIso(), 3, 'months'));
    setAssetId('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (task: UpkeepTask) => {
    setEditing(task);
    setTitle(task.title);
    setCategory(task.category);
    setIntervalValue(task.intervalValue);
    setIntervalUnit(task.intervalUnit);
    setNextDueAt(task.nextDueAt);
    setAssetId(task.assetId ?? '');
    setNotes(task.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveRecord('upkeepTasks', {
      id: editing?.id,
      title: title.trim(),
      category,
      intervalValue: Math.max(1, Number(intervalValue) || 1),
      intervalUnit,
      lastDoneAt: editing?.lastDoneAt ?? null,
      nextDueAt,
      assetId: assetId || null,
      notes: notes.trim(),
      history: editing?.history ?? [],
    });
    setModalOpen(false);
  };

  const handleAddTemplate = async (tpl: UpkeepTemplate) => {
    await saveRecord('upkeepTasks', {
      title: tpl.title,
      category: tpl.category,
      intervalValue: tpl.intervalValue,
      intervalUnit: tpl.intervalUnit,
      lastDoneAt: null,
      nextDueAt: addInterval(todayIso(), tpl.intervalValue, tpl.intervalUnit),
      assetId: null,
      notes: tpl.notes,
      history: [],
    });
  };

  const handleMarkDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doneModalTask) return;
    await completeUpkeepTask(doneModalTask, doneNote, doneDate);
    setDoneModalTask(null);
    setDoneNote('');
  };

  const isTemplateAdded = (tplTitle: string) =>
    upkeepTasks.some((t) => t.title.toLowerCase() === tplTitle.toLowerCase());

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Upkeep</h1>
          <p className="page-subtitle">Recurring home maintenance schedules and completion log</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn" onClick={() => setLibraryOpen(true)}>
            Starter library
          </button>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <IconPlus /> Task
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          message="No maintenance routines yet. Pick common tasks from the starter library or add your own."
          actionLabel="Open starter library"
          onAction={() => setLibraryOpen(true)}
          secondaryLabel="Add custom task"
          onSecondary={openNew}
        />
      ) : (
        <div className="list">
          {sorted.map((task) => {
            const due = formatRelativeDue(task.nextDueAt);
            const linkedAsset = assetName(task.assetId);
            const expanded = expandedId === task.id;
            return (
              <div className="list-row" key={task.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                  <div className="list-row-main">
                    <div className="list-row-title">{task.title}</div>
                    <div className="list-row-meta">
                      <span>{task.category}</span>
                      <span className="num">
                        Every {task.intervalValue} {task.intervalValue === 1 ? task.intervalUnit.slice(0, -1) : task.intervalUnit}
                      </span>
                      <span className={`num status-${due.status}`}>{due.label}</span>
                      <span>Last: {formatShortDate(task.lastDoneAt)}</span>
                      {linkedAsset && <span>Asset: {linkedAsset}</span>}
                    </div>
                  </div>
                  <div className="list-row-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setDoneModalTask(task);
                        setDoneDate(todayIso());
                        setDoneNote('');
                      }}
                    >
                      Mark done
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setExpandedId(expanded ? null : task.id)}
                    >
                      {expanded ? 'Hide' : `Log (${task.history.length})`}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(task)}>
                      Edit
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="detail-box">
                    {task.notes && <p style={{ margin: '0 0 8px' }}>{task.notes}</p>}
                    <div className="section-title" style={{ marginBottom: 6 }}>
                      Completion history
                    </div>
                    {task.history.length === 0 ? (
                      <p className="muted" style={{ margin: 0 }}>
                        Not logged yet.
                      </p>
                    ) : (
                      <div className="list">
                        {task.history.map((h) => (
                          <div className="list-row" key={h.id} style={{ padding: '6px 0' }}>
                            <span className="num">{formatShortDate(h.doneAt)}</span>
                            <span className="muted">{h.note || 'Completed'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit upkeep task' : 'Add upkeep task'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="form-grid">
          <div className="field">
            <label htmlFor="up-title">Task</label>
            <input
              id="up-title"
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Replace toothbrush heads"
            />
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="up-cat">Category</label>
              <select
                id="up-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {UPKEEP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="up-due">Next due</label>
              <input
                id="up-due"
                type="date"
                className="input"
                required
                value={nextDueAt}
                onChange={(e) => setNextDueAt(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="up-int-val">Repeat every</label>
              <input
                id="up-int-val"
                type="number"
                min={1}
                className="input"
                required
                value={intervalValue}
                onChange={(e) => setIntervalValue(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="up-int-unit">Unit</label>
              <select
                id="up-int-unit"
                className="select"
                value={intervalUnit}
                onChange={(e) => setIntervalUnit(e.target.value as IntervalUnit)}
              >
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="up-asset">Linked capitalized asset (optional)</label>
            <select
              id="up-asset"
              className="select"
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
            >
              <option value="">None</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="up-notes">Notes</label>
            <textarea
              id="up-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            {editing && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  await deleteRecord('upkeepTasks', editing.id);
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
              Save
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(doneModalTask)}
        title={doneModalTask ? `Log completion: ${doneModalTask.title}` : 'Log completion'}
        onClose={() => setDoneModalTask(null)}
      >
        <form onSubmit={(e) => void handleMarkDone(e)} className="form-grid">
          <div className="field">
            <label htmlFor="done-date">Date completed</label>
            <input
              id="done-date"
              type="date"
              className="input"
              required
              value={doneDate}
              onChange={(e) => setDoneDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="done-note">Note (optional)</label>
            <input
              id="done-note"
              className="input"
              value={doneNote}
              onChange={(e) => setDoneNote(e.target.value)}
              placeholder="e.g. Installed MERV 11 filter"
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={() => setDoneModalTask(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Confirm done
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={libraryOpen}
        title="Maintenance starter library"
        onClose={() => setLibraryOpen(false)}
      >
        <p className="muted" style={{ marginTop: 0 }}>
          Pick the routines that apply to your home. Each added task can be customized afterward.
        </p>
        <div className="list">
          {UPKEEP_TEMPLATES.map((tpl) => {
            const added = isTemplateAdded(tpl.title);
            return (
              <div className="list-row" key={tpl.key}>
                <div className="list-row-main">
                  <div className="list-row-title">{tpl.title}</div>
                  <div className="list-row-meta">
                    <span>{tpl.category}</span>
                    <span className="num">
                      Every {tpl.intervalValue} {tpl.intervalValue === 1 ? tpl.intervalUnit.slice(0, -1) : tpl.intervalUnit}
                    </span>
                  </div>
                </div>
                <div className="list-row-actions">
                  {added ? (
                    <span className="text-sm status-ok">Added</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleAddTemplate(tpl)}
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={() => setLibraryOpen(false)}>
            Done
          </button>
        </div>
      </Modal>
    </div>
  );
};
