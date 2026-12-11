import { BookOpen, Folder, Info, LayoutDashboard, Maximize2, Minus, Moon, Network, Search, Settings, Star, Sun, X } from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import type { Page } from '../types';

export const Logo = () => (
  <svg width="40" height="40" viewBox="0 0 64 64"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset="0.5" stopColor="#6366f1" /><stop offset="1" stopColor="#a855f7" /></linearGradient></defs>
    <path d="M8 50 L24 12 L34 34 L44 18 L56 50 Z" fill="url(#lg)" /><path d="M24 12 L34 34 L16 44Z" fill="#fff" opacity=".18" /></svg>
);

const NAV: [Page, string, typeof Search][] = [['dashboard', 'Dashboard', LayoutDashboard], ['knowledge', 'Knowledge Library', BookOpen], ['workflows', 'Workflow Library', Network], ['projects', 'Project Maps', Folder], ['search', 'Search', Search], ['favorites', 'Favorites', Star], ['settings', 'Settings', Settings], ['about', 'About', Info]];

export function Sidebar() {
  const { page, setPage } = useStore();
  return (
    <nav className="sidebar">
      <div className="brand"><Logo /><div><b>DEVMAP</b><span>Your Intelligence, Mapped.</span></div></div>
      {NAV.map(([k, l, I]) => <button key={k} className={`nav ${page === k ? 'on' : ''}`} onClick={() => setPage(k)}><I size={20} />{l}</button>)}
      <div className="promo"><div className="code">&lt;/&gt;</div><b>Build Smarter.<br />Forget Less.</b><span>100% Free • Open Source</span></div>
    </nav>
  );
}

export function Titlebar() {
  const { query, setQuery, setPage, ws, setSettings } = useStore(); const dark = ws.settings.theme === 'dark';
  return (
    <header className="titlebar">
      <div className="gsearch"><Search size={17} /><input id="gsearch" placeholder="Search anything… (e.g. ‘deploy Next.js’, ‘Git commands’)" value={query} onChange={(e) => { setQuery(e.target.value); setPage('search'); }} onFocus={() => query && setPage('search')} /></div>
      <div className="tb-right">
        <div className="theme"><button className={!dark ? 'on' : ''} onClick={() => setSettings({ theme: 'light' })}><Sun size={16} /></button><button className={dark ? 'on' : ''} onClick={() => setSettings({ theme: 'dark' })}><Moon size={16} /></button></div>
        <span className="localmode"><i />Local Mode</span>
        {api.isDesktop && <div className="winctl"><button onClick={() => api.win('min')}><Minus size={16} /></button><button onClick={() => api.win('max')}><Maximize2 size={14} /></button><button className="close" onClick={() => api.win('close')}><X size={16} /></button></div>}
      </div>
    </header>
  );
}

export function Toast() { const t = useStore((s) => s.toast); return t ? <div className="toast">{t}</div> : null; }
