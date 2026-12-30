import React, { useRef, useState } from 'react';
import { useHomebase } from '../store/HomebaseContext';
import type { HouseholdSnapshot, MemberRole, ThemeMode } from '../types/models';
import { todayIso } from '../lib/dates';
import { triggerDownload } from '../lib/ics';

const MEMBER_COLORS = ['#1F5E4B', '#4A5D73', '#7A543E', '#5B507A', '#3D6B6B'];

export const SettingsView: React.FC = () => {
  const {
    household,
    theme,
    members,
    setTheme,
    updateHouseholdName,
    saveRecord,
    deleteRecord,
    loadDemoHousehold,
    exportSnapshot,
    importSnapshot,
    clearAllData,
  } = useHomebase();

  const [hhName, setHhName] = useState(household?.name ?? 'My Household');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<MemberRole>('adult');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateHouseholdName(hhName);
    setStatusMsg('Household name updated.');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    await saveRecord('members', {
      name: memberName.trim(),
      role: memberRole,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
    });
    setMemberName('');
  };

  const handleExport = async () => {
    const snap = await exportSnapshot();
    triggerDownload(
      `homebase-backup-${todayIso()}.json`,
      JSON.stringify(snap, null, 2),
      'application/json'
    );
    setStatusMsg('Backup JSON downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as HouseholdSnapshot;
      await importSnapshot(parsed);
      setHhName(parsed.household.name);
      setStatusMsg('Backup imported successfully.');
    } catch {
      setStatusMsg('Import failed: invalid Homebase JSON backup.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadDemo = async () => {
    await loadDemoHousehold();
    setHhName('Demo Household (Santa Clarita)');
    setStatusMsg('Demo household loaded.');
  };

  const handleClear = async () => {
    await clearAllData();
    setHhName('My Household');
    setConfirmClear(false);
    setStatusMsg('All local data cleared.');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Household members, appearance, backup, and local data</p>
        </div>
      </div>

      {statusMsg && (
        <div className="demo-banner" role="status">
          <span>{statusMsg}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatusMsg('')}>
            Dismiss
          </button>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Household</h2>
        </div>
        <form onSubmit={(e) => void handleSaveName(e)} style={{ display: 'flex', gap: 8, maxWidth: 420 }}>
          <input
            className="input"
            aria-label="Household name"
            value={hhName}
            onChange={(e) => setHhName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </form>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Household members</h2>
        </div>
        {members.length > 0 && (
          <div className="list" style={{ marginBottom: 12 }}>
            {members.map((m) => (
              <div className="list-row" key={m.id}>
                <div className="list-row-main">
                  <div className="list-row-title">
                    <span className="member-dot" style={{ background: m.color }} />
                    {m.name}
                  </div>
                  <div className="list-row-meta">
                    <span>{m.role}</span>
                  </div>
                </div>
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void deleteRecord('members', m.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={(e) => void handleAddMember(e)} className="quick-add" style={{ marginBottom: 0 }}>
          <input
            className="input"
            placeholder="Member name"
            aria-label="Member name"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
          />
          <select
            className="select"
            aria-label="Member role"
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as MemberRole)}
          >
            <option value="owner">Owner</option>
            <option value="adult">Adult</option>
            <option value="child">Child</option>
          </select>
          <button type="submit" className="btn">
            Add member
          </button>
        </form>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Appearance</h2>
        </div>
        <div className="tabs" role="radiogroup" aria-label="Theme mode">
          {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`tab-btn ${theme === mode ? 'active' : ''}`}
              onClick={() => void setTheme(mode)}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Backup &amp; privacy</h2>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          All data stays in your browser&apos;s IndexedDB storage. Nothing is sent over the network. Export a JSON snapshot anytime for backup.
        </p>
        <div className="page-actions">
          <button type="button" className="btn" onClick={() => void handleExport()}>
            Export JSON backup
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportFile(e)}
          />
          <button type="button" className="btn" onClick={() => void handleLoadDemo()}>
            Load demo household
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Reset</h2>
        </div>
        {!confirmClear ? (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmClear(true)}>
            Clear all data
          </button>
        ) : (
          <div className="page-actions">
            <span className="status-overdue text-sm">Delete all local household records?</span>
            <button type="button" className="btn btn-danger" onClick={() => void handleClear()}>
              Yes, clear everything
            </button>
            <button type="button" className="btn" onClick={() => setConfirmClear(false)}>
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
