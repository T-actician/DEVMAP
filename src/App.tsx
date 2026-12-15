import { useEffect } from 'react';
import { Sidebar, Titlebar, Toast } from './components/Shell';
import Dashboard from './components/Dashboard';
import Modals, { ConfirmDialog } from './components/Modals';
import AIPanel from './components/AIPanel';
import { AboutPage, FavoritesPage, KnowledgePage, MapsPage, SearchPage, SettingsPage } from './components/Pages';
import { saveNow, useStore } from './lib/store';

export default function App() {
  const { loaded, init, page, setPage, undo, redo, duplicateNode, selIds, saveVersion, notify } = useStore();
  useEffect(() => { init(); }, [init]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; const typing = /INPUT|TEXTAREA|SELECT/.test(el.tagName);
      const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); const v = saveVersion('Manual save'); saveNow().then(() => notify(v ? 'Saved · new version created' : 'Saved')); }
      else if (mod && k === 'k') { e.preventDefault(); setPage('search'); setTimeout(() => document.getElementById('gsearch')?.focus(), 50); }
      else if (!typing && mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (!typing && mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (!typing && mod && k === 'd' && selIds.length === 1) { e.preventDefault(); duplicateNode(selIds[0]); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [undo, redo, duplicateNode, selIds, setPage, saveVersion, notify]);
  useEffect(() => { const f = () => { saveNow(); }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, []);

  if (!loaded) return <div className="splash">Loading DEVMAP…</div>;
  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Titlebar />
        <div className="content">
          {page === 'dashboard' && <Dashboard />}
          {page === 'knowledge' && <KnowledgePage />}
          {page === 'workflows' && <MapsPage kind="workflow" />}
          {page === 'projects' && <MapsPage kind="project" />}
          {page === 'search' && <SearchPage />}
          {page === 'favorites' && <FavoritesPage />}
          {page === 'settings' && <SettingsPage />}
          {page === 'about' && <AboutPage />}
        </div>
      </div>
      <AIPanel /><Modals /><ConfirmDialog /><Toast />
    </div>
  );
}
