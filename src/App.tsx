import React, { useEffect, useMemo, useState } from 'react';
import { useHomebase } from './store/HomebaseContext';
import type { NavSection } from './types/models';
import type { CalendarSource } from './lib/calendar';
import { Modal } from './components/Modal';
import { NavIcon } from './components/Icons';
import { formatQty } from './lib/format';
import { NavigationContext, parseRoute, routeHash, type Route } from './lib/navigation';
import { TodayView } from './views/TodayView';
import { CalendarView } from './views/CalendarView';
import { ListsView } from './views/ListsView';
import { UpkeepView } from './views/UpkeepView';
import { ChoresView } from './views/ChoresView';
import { BillsView } from './views/BillsView';
import { StuffView } from './views/StuffView';
import { SettingsView } from './views/SettingsView';
import { InsightsView } from './views/InsightsView';

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'lists', label: 'Lists' },
  { id: 'upkeep', label: 'Upkeep' },
  { id: 'chores', label: 'Chores' },
  { id: 'bills', label: 'Bills' },
  { id: 'stuff', label: 'Stuff' },
];

const MORE_SECTIONS: NavSection[] = ['chores', 'bills', 'stuff', 'insights', 'settings'];

export const App: React.FC = () => {
  const { shortage, loading, household, clearAllData, deletion, undoDeletion, dismissDeletion, storageError, dismissStorageError } = useHomebase();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const section = route.section;

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);

  const navigation = useMemo(() => {
    const go = (hash: string) => {
      if (window.location.hash !== hash) window.history.pushState(null, '', hash);
      setRoute(parseRoute(hash));
      window.scrollTo(0, 0);
    };
    return {
      route,
      navigate: (next: NavSection) => {
        if (route.section === next && !route.source) return;
        go(routeHash(next));
      },
      openSource: (source: CalendarSource) => {
        go(routeHash(source.section, source));
      },
      clearSource: () => {
        const current = parseRoute(window.location.hash);
        if (!current.source) return;
        const hash = routeHash(current.section);
        window.history.replaceState(null, '', hash);
        setRoute({ section: current.section, source: null });
      },
    };
  }, [route]);
  const setSection = navigation.navigate;
  const [moreOpen, setMoreOpen] = useState(false);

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
      case 'insights':
        return <InsightsView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  const isMoreActive = MORE_SECTIONS.includes(section);

  return (
    <NavigationContext.Provider value={navigation}>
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
              <NavIcon section={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            type="button"
            className={`sidebar-btn ${section === 'insights' ? 'active' : ''}`}
            onClick={() => setSection('insights')}
          >
            <NavIcon section="insights" />
            <span>Insights</span>
          </button>
          <button
            type="button"
            className={`sidebar-btn ${section === 'settings' ? 'active' : ''}`}
            onClick={() => setSection('settings')}
          >
            <NavIcon section="settings" />
            <span>Settings</span>
          </button>
</div>
      </aside>

      <header className="mobile-header">
        <div className="mobile-header-brand">
          <span className="brand-mark">Homebase</span>
        </div>
        <div className="mobile-header-actions">
          <button
            type="button"
            className={'btn btn-ghost btn-sm mobile-settings' + (section === 'settings' ? ' active' : '')}
            onClick={() => setSection('settings')}
          >
            <NavIcon section="settings" />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {isMoreActive && section !== 'settings' && (
        <div className="mobile-subnav" aria-label="More sections">
          {(['chores', 'bills', 'stuff'] as NavSection[]).map((id) => {
            const label = NAV_ITEMS.find((n) => n.id === id)!.label;
            return (
              <button
                key={id}
                type="button"
                className={`tab-btn ${section === id ? 'active' : ''}`}
                onClick={() => setSection(id)}
              >
                <NavIcon section={id} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <main className="main-content">
        {storageError && (
          <div className="error-banner" role="alert">
            <span>{storageError}</span>
            <button type="button" className="btn btn-sm" onClick={dismissStorageError}>
              Dismiss
            </button>
          </div>
        )}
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
              <NavIcon section={id} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`bottom-nav-btn ${isMoreActive ? 'active' : ''}`}
          onClick={() => setMoreOpen(true)}
        >
          <NavIcon section="more" />
          <span>More</span>
        </button>
      </nav>

      <Modal open={moreOpen} title="More sections" onClose={() => setMoreOpen(false)}>
        <div className="list more-list">
          {(['chores', 'bills', 'stuff', 'insights', 'settings'] as NavSection[]).map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id) ?? (id === 'insights'
                ? { id, label: 'Insights' }
                : { id: 'settings' as NavSection, label: 'Settings' });
            return (
              <button
                key={id}
                type="button"
                className={'more-item' + (section === id ? ' active' : '')}
                aria-current={section === id ? 'page' : undefined}
                onClick={() => {
                  setSection(id);
                  setMoreOpen(false);
                }}
              >
                <NavIcon section={id} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Modal>
      <Modal
        open={Boolean(shortage && !shortage.inline)}
        title="Not enough stock"
        onClose={() => shortage?.resolve(false)}
      >
        {shortage && (
          <div>
            <p style={{ marginTop: 0 }}>
              {shortage.label} needs {formatQty(shortage.requested, shortage.item.unit)} of {shortage.item.name}.{' '}
              {formatQty(shortage.item.quantity, shortage.item.unit)} left.
            </p>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => shortage.resolve(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => shortage.resolve(true)}>
                Complete and set stock to 0
              </button>
            </div>
          </div>
        )}
      </Modal>

      {deletion && (
        <div className="undo-bar" role="status">
          <span className="undo-text">{deletion.label}</span>
          <button type="button" className="btn btn-sm" onClick={() => void undoDeletion()}>
            Undo
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={dismissDeletion}>
            Dismiss
          </button>
        </div>
      )}
    </div>
    </NavigationContext.Provider>
  );
};
