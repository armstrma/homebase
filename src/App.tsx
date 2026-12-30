import React, { useState } from 'react';
import { useHomebase } from './store/HomebaseContext';
import type { NavSection } from './types/models';
import {
  IconBox,
  IconCalendar,
  IconHome,
  IconList,
  IconMore,
  IconReceipt,
  IconSettings,
  IconSunMoon,
  IconUsers,
  IconWrench,
} from './components/Icons';
import { Modal } from './components/Modal';
import { TodayView } from './views/TodayView';
import { CalendarView } from './views/CalendarView';
import { ListsView } from './views/ListsView';
import { UpkeepView } from './views/UpkeepView';
import { ChoresView } from './views/ChoresView';
import { BillsView } from './views/BillsView';
import { StuffView } from './views/StuffView';
import { SettingsView } from './views/SettingsView';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: 'today', label: 'Today', icon: <IconHome /> },
  { id: 'calendar', label: 'Calendar', icon: <IconCalendar /> },
  { id: 'lists', label: 'Lists', icon: <IconList /> },
  { id: 'upkeep', label: 'Upkeep', icon: <IconWrench /> },
  { id: 'chores', label: 'Chores', icon: <IconUsers /> },
  { id: 'bills', label: 'Bills', icon: <IconReceipt /> },
  { id: 'stuff', label: 'Stuff', icon: <IconBox /> },
];

const MORE_SECTIONS: NavSection[] = ['chores', 'bills', 'stuff', 'settings'];

export const App: React.FC = () => {
  const { loading, household, theme, setTheme, clearAllData } = useHomebase();
  const [section, setSection] = useState<NavSection>('today');
  const [moreOpen, setMoreOpen] = useState(false);

  const cycleTheme = () => {
    const next = theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system';
    void setTheme(next);
  };

  const renderView = () => {
    if (loading) {
      return <p className="muted">Loading household data...</p>;
    }
    switch (section) {
      case 'today':
        return <TodayView onNavigate={setSection} />;
      case 'calendar':
        return <CalendarView />;
      case 'lists':
        return <ListsView />;
      case 'upkeep':
        return <UpkeepView />;
      case 'chores':
        return <ChoresView />;
      case 'bills':
        return <BillsView />;
      case 'stuff':
        return <StuffView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  const isMoreActive = MORE_SECTIONS.includes(section);

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <span className="brand-mark">Homebase</span>
          <span className="brand-sub">{household?.name ?? 'My Household'}</span>
        </div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-btn ${section === item.id ? 'active' : ''}`}
              onClick={() => setSection(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            type="button"
            className={`sidebar-btn ${section === 'settings' ? 'active' : ''}`}
            onClick={() => setSection('settings')}
          >
            <IconSettings />
            <span>Settings</span>
          </button>
          <button type="button" className="sidebar-btn" onClick={cycleTheme}>
            <IconSunMoon />
            <span>Theme: {theme}</span>
          </button>
        </div>
      </aside>

      <header className="mobile-header">
        <div className="mobile-header-brand">
          <span className="brand-mark">Homebase</span>
          <span className="brand-sub">{household?.isDemo ? 'Demo' : ''}</span>
        </div>
        <div className="mobile-header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={cycleTheme}
            aria-label={`Switch theme (currently ${theme})`}
            title={`Theme: ${theme}`}
          >
            <IconSunMoon />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSection('settings')}
            aria-label="Settings"
          >
            <IconSettings />
          </button>
        </div>
      </header>

      {isMoreActive && section !== 'settings' && (
        <div className="mobile-subnav" aria-label="More sections">
          {(['chores', 'bills', 'stuff'] as NavSection[]).map((id) => {
            const label = id.charAt(0).toUpperCase() + id.slice(1);
            return (
              <button
                key={id}
                type="button"
                className={`tab-btn ${section === id ? 'active' : ''}`}
                onClick={() => setSection(id)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <main className="main-content">
        {household?.isDemo && (
          <div className="demo-banner">
            <span>Sample data. Not your household.</span>
            <button type="button" className="btn btn-sm" onClick={() => void clearAllData()}>
              Clear sample data
            </button>
          </div>
        )}
        {renderView()}
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {(['today', 'calendar', 'lists', 'upkeep'] as NavSection[]).map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          return (
            <button
              key={id}
              type="button"
              className={`bottom-nav-btn ${section === id ? 'active' : ''}`}
              onClick={() => setSection(id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`bottom-nav-btn ${isMoreActive ? 'active' : ''}`}
          onClick={() => setMoreOpen(true)}
        >
          <IconMore />
          <span>More</span>
        </button>
      </nav>

      <Modal open={moreOpen} title="More sections" onClose={() => setMoreOpen(false)}>
        <div className="list">
          {(['chores', 'bills', 'stuff', 'settings'] as NavSection[]).map((id) => {
            const item =
              NAV_ITEMS.find((n) => n.id === id) ?? {
                id: 'settings' as NavSection,
                label: 'Settings',
                icon: <IconSettings />,
              };
            return (
              <button
                key={id}
                type="button"
                className="sidebar-btn"
                style={{ padding: '12px 8px' }}
                onClick={() => {
                  setSection(id);
                  setMoreOpen(false);
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
};
