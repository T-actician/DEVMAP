import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Copy, Download, ExternalLink, FolderOpen, Network, Plus, RefreshCw, Search, Star, Trash2, Upload } from 'lucide-react';
import { progressOf, saveNow, useStore } from '../lib/store';
import { buildIndex, runSearch } from '../lib/search';
import { Ring } from './Dashboard';
import { api } from '../lib/api';
import { ago, download } from '../lib/util';
import type { MapDoc } from '../types';

const Head = ({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) => (
  <div className="page-head"><div><h1>{title}</h1><p className="muted">{sub}</p></div><div className="row">{children}</div></div>
);
const FavBtn = ({ on, fn }: { on: boolean; fn: () => void }) => <button className={`icon-btn star ${on ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); fn(); }}><Star size={16} fill={on ? 'currentColor' : 'none'} /></button>;

function Filters({ q, setQ, techs, tech, setTech, fav, setFav }: { q: string; setQ: (v: string) => void; techs: string[]; tech: string; setTech: (v: string) => void; fav: boolean; setFav: (v: boolean) => void }) {
  return (
    <div className="filters">
      <div className="searchbox"><Search size={15} /><input placeholder="Filter by name, tag or command…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="chips"><button className={`chip btnchip ${!tech ? 'on' : ''}`} onClick={() => setTech('')}>All</button>{techs.map((t) => <button key={t} className={`chip btnchip ${tech === t ? 'on' : ''}`} onClick={() => setTech(tech === t ? '' : t)}>{t}</button>)}
        <button className={`chip btnchip ${fav ? 'on' : ''}`} onClick={() => setFav(!fav)}><Star size={12} /> Favorites</button></div>
    </div>
  );
}

export function KnowledgePage() {
  const { ws, setModal, favKnowledge, notify } = useStore();
  const [q, setQ] = useState(''); const [tech, setTech] = useState(''); const [fav, setFav] = useState(false);
  const techs = [...new Set(ws.knowledge.flatMap((k) => k.tech))].sort();
  const items = ws.knowledge.filter((k) => (!tech || k.tech.includes(tech)) && (!fav || k.favorite) && (!q || (k.title + k.body + k.commands.join(' ') + k.tags.join(' ')).toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="page">
      <Head title="Knowledge Library" sub="Reusable commands, notes, configurations and solutions.">
        <button className="btn ghost" onClick={() => setModal({ type: 'capture', mode: 'paste' })}>Quick Capture</button>
        <button className="btn primary" onClick={() => setModal({ type: 'knowledge', id: null })}><Plus size={15} /> New item</button>
      </Head>
      <Filters {...{ q, setQ, techs, tech, setTech, fav, setFav }} />
      <div className="grid">
        {items.map((k) => (
          <div className="kcard" key={k.id} onClick={() => setModal({ type: 'knowledge', id: k.id })}>
            <div className="kc-top"><span className="chip">{k.kind}</span><FavBtn on={k.favorite} fn={() => favKnowledge(k.id)} /></div>
            <h3>{k.title}</h3><p className="muted">{k.body.slice(0, 110) || k.commands[0]}</p>
            {k.commands[0] && <code onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(k.commands.join('\n')); notify('Commands copied'); }} title="Click to copy all commands">{k.commands[0]}{k.commands.length > 1 && ` (+${k.commands.length - 1})`} <Copy size={11} /></code>}
            <div className="chips">{k.tech.map((t) => <span className="chip" key={t}>{t}</span>)}{k.tags.map((t) => <span className="chip ghost" key={t}>#{t}</span>)}</div>
          </div>
        ))}
        {items.length === 0 && <div className="empty">Nothing matches. Capture something new!</div>}
      </div>
    </div>
  );
}

function MapCard({ m }: { m: MapDoc }) {
  const { openMap, favMap, duplicateMap, deleteMap, ask } = useStore(); const p = progressOf(m);
  const techs = [...new Set(m.nodes.flatMap((n) => n.data.techs))];
  return (
    <div className="kcard map" onClick={() => openMap(m.id)}>
      <div className="kc-top"><span className="chip">{m.version}</span><FavBtn on={m.favorite} fn={() => favMap(m.id)} /></div>
      <div className="mc-row"><div><h3>{m.name}</h3><p className="muted">{m.subtitle}</p></div>{m.kind === 'project' && <Ring pct={p.pct} size={64} />}</div>
      <div className="muted small">{m.nodes.filter((n) => n.data.kind === 'step').length} steps · {p.done} done · updated {ago(m.updatedAt)}</div>
      <div className="chips">{techs.slice(0, 5).map((t) => <span className="chip" key={t}>{t}</span>)}</div>
      <div className="row mc-act"><button className="btn sm ghost" onClick={(e) => { e.stopPropagation(); duplicateMap(m.id); }}><Copy size={13} /> Duplicate</button>
        <button className="btn sm danger ghost" onClick={(e) => { e.stopPropagation(); ask({ title: 'Delete map', message: `Delete “${m.name}”? This cannot be undone.`, confirmLabel: 'Delete', danger: true, onConfirm: () => deleteMap(m.id) }); }}><Trash2 size={13} /> Delete</button></div>
    </div>
  );
}

export function MapsPage({ kind }: { kind: 'workflow' | 'project' }) {
  const { ws, newMap, setModal } = useStore();
  const [q, setQ] = useState(''); const [tech, setTech] = useState(''); const [fav, setFav] = useState(false);
  const all = ws.maps.filter((m) => m.kind === kind);
  const techs = [...new Set(all.flatMap((m) => m.nodes.flatMap((n) => n.data.techs)))].sort();
  const items = all.filter((m) => (!tech || m.nodes.some((n) => n.data.techs.includes(tech))) && (!fav || m.favorite) && (!q || (m.name + m.subtitle + m.tags.join(' ')).toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="page">
      <Head title={kind === 'project' ? 'Project Maps' : 'Workflow Library'} sub={kind === 'project' ? 'Complete project roadmaps assembled from your knowledge and workflows.' : 'Reusable procedures and connected processes.'}>
        {kind === 'project' && <button className="btn ghost" onClick={() => setModal({ type: 'assemble' })}><Network size={15} /> Assemble</button>}
        <button className="btn primary" onClick={() => newMap(kind)}><Plus size={15} /> New {kind === 'project' ? 'project map' : 'workflow'}</button>
      </Head>
      <Filters {...{ q, setQ, techs, tech, setTech, fav, setFav }} />
      <div className="grid">{items.map((m) => <MapCard key={m.id} m={m} />)}{items.length === 0 && <div className="empty">Nothing here yet.</div>}</div>
    </div>
  );
}

export function SearchPage() {
  const { ws, query, setQuery, openMap, setModal, select } = useStore();
  const idx = useMemo(() => buildIndex(ws), [ws.knowledge, ws.maps]);
  const hits = useMemo(() => runSearch(idx, query), [idx, query]);
  const [f, setF] = useState('all');
  const shown = hits.filter((h) => f === 'all' || h.kind === f);
  const go = (h: (typeof hits)[number]) => { if (h.kind === 'knowledge') setModal({ type: 'knowledge', id: h.id }); else if (h.kind === 'step') { openMap(h.mapId!); setTimeout(() => select(h.id, true), 100); } else openMap(h.id); };
  return (
    <div className="page">
      <Head title="Search" sub="Across knowledge, workflows, projects and individual steps — fully offline." />
      <div className="searchbox big"><Search size={18} /><input autoFocus placeholder="Search anything… (e.g. ‘deploy Next.js’, ‘git stash’)" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      <div className="chips">{['all', 'knowledge', 'workflow', 'project', 'step'].map((k) => <button key={k} className={`chip btnchip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{k}</button>)}</div>
      <div className="results">
        {shown.map((h, i) => <div className="rel hit" key={h.kind + h.id + i} onClick={() => go(h)}><div><b>{h.title}</b><div className="muted small">{h.snippet}</div></div><div className="chips"><span className="chip">{h.kind}</span>{h.tech.slice(0, 2).map((t) => <span className="chip ghost" key={t}>{t}</span>)}</div></div>)}
        {query && shown.length === 0 && <div className="empty">No results for “{query}”.</div>}
        {!query && <div className="empty">Start typing to search your entire developer brain.</div>}
      </div>
    </div>
  );
}

export function FavoritesPage() {
  const { ws, favKnowledge, setModal } = useStore();
  const maps = ws.maps.filter((m) => m.favorite); const ks = ws.knowledge.filter((k) => k.favorite);
  return (
    <div className="page"><Head title="Favorites" sub="Your pinned maps, workflows and knowledge." />
      <div className="grid">{maps.map((m) => <MapCard key={m.id} m={m} />)}
        {ks.map((k) => <div className="kcard" key={k.id} onClick={() => setModal({ type: 'knowledge', id: k.id })}><div className="kc-top"><span className="chip">{k.kind}</span><FavBtn on fn={() => favKnowledge(k.id)} /></div><h3>{k.title}</h3><p className="muted">{k.body.slice(0, 110)}</p></div>)}
        {!maps.length && !ks.length && <div className="empty">Star items to pin them here.</div>}</div></div>
  );
}

export function SettingsPage() {
  const { ws, setSettings, importWorkspace, notify, update, ask, resetWorkspace, loadSample } = useStore(); const s = ws.settings;
  const [st, setSt] = useState<{ ok: boolean; models: string[]; error?: string } | null>(null);
  const test = async () => { const r = await api.ai.status(s.ollamaUrl); setSt(r); if (r.ok && !s.model && r.models[0]) setSettings({ model: r.models[0] }); };
  const exportAll = () => api.saveFile('devmap-workspace.json', JSON.stringify(ws, null, 2));
  const importAll = async () => { const f = await api.openFiles(); if (!f[0]) return; try { importWorkspace(JSON.parse(f[0].text)); } catch { notify('Not a valid DEVMAP workspace file'); } };
  return (
    <div className="page narrow"><Head title="Settings" sub="Everything stays on your machine." />
      <section className="panel"><h3>Appearance</h3><div className="row"><button className={`btn ${s.theme === 'dark' ? 'primary' : 'ghost'}`} onClick={() => setSettings({ theme: 'dark' })}>Dark</button><button className={`btn ${s.theme === 'light' ? 'primary' : 'ghost'}`} onClick={() => setSettings({ theme: 'light' })}>Light</button></div></section>
      <section className="panel"><h3>Saving</h3><label className="pick"><input type="checkbox" checked={s.autosave} onChange={(e) => setSettings({ autosave: e.target.checked })} /> Autosave changes (recommended). Manual Save also creates a restorable version.</label></section>
      <section className="panel"><h3>Local AI (optional)</h3>
        <p className="muted">DEVMAP works fully without AI. For smarter analysis and natural-language editing, install <b>Ollama</b> (free, open source) and pull a model, e.g. <code>ollama pull qwen2.5:3b</code>. Nothing leaves your computer.</p>
        <label className="pick"><input type="checkbox" checked={s.useAI} onChange={(e) => setSettings({ useAI: e.target.checked })} /> Enable local AI features</label>
        <div className="row2"><input className="inp" value={s.ollamaUrl} onChange={(e) => setSettings({ ollamaUrl: e.target.value })} />
          <select className="inp" value={s.model} onChange={(e) => setSettings({ model: e.target.value })}><option value="">(select model)</option>{(st?.models ?? (s.model ? [s.model] : [])).map((m) => <option key={m}>{m}</option>)}</select></div>
        <button className="btn" onClick={test}><RefreshCw size={14} /> Test connection</button>{st && <span className={`pill ${st.ok ? 'ok' : 'warn'}`}>{st.ok ? `Connected · ${st.models.length} model(s)` : 'Not reachable'}</span>}
      </section>
      <section className="panel"><h3>Data</h3><div className="row"><button className="btn" onClick={exportAll}><Download size={14} /> Export workspace</button><button className="btn" onClick={importAll}><Upload size={14} /> Import workspace</button>{api.isDesktop && <button className="btn ghost" onClick={() => api.openDataFolder()}><FolderOpen size={14} /> Open data folder</button>}<button className="btn ghost" onClick={async () => { await saveNow(); notify('Saved'); }}>Save now</button><button className="btn ghost" onClick={loadSample}><BookOpen size={14} /> Load beginner guide</button><button className="btn danger" onClick={() => ask({ title: 'Clear all data', message: 'Delete every project map, workflow and knowledge item? Your settings are kept. Export your workspace first if you may want it back.', confirmLabel: 'Clear all', danger: true, onConfirm: resetWorkspace })}><Trash2 size={14} /> Clear all data</button></div></section>
      <section className="panel"><h3>Updates</h3><div className="row"><button className="btn" onClick={() => api.update.check()}><RefreshCw size={14} /> Check for updates</button><span className="muted">{({ idle: '', checking: 'Checking…', available: `Update ${update.info} found, downloading…`, downloading: `Downloading ${update.percent}%`, ready: `Update ${update.info} ready`, latest: 'You are on the latest version', error: 'Update check failed: ' + update.info, dev: update.info } as Record<string, string | undefined>)[update.state]}</span>{update.state === 'ready' && <button className="btn primary" onClick={() => api.update.install()}>Restart &amp; install</button>}</div></section>
    </div>
  );
}

export function AboutPage() {
  const [v, setV] = useState('…'); useState(() => { api.version().then(setV); return 0; });
  return (
    <div className="page narrow"><Head title="About DEVMAP" sub="Your Intelligence, Mapped." />
      <section className="panel">
        <p>DEVMAP is built and maintained by Tactician, a developer in Kenya.<br />If it’s added value to your life, consider supporting its growth.</p>
        <p className="muted">Version <b>{v}</b> · 100% free &amp; open source · local-first · no accounts, no API keys, no telemetry.</p>
        <h3>Shortcuts</h3><ul className="keys"><li><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd> Undo / Redo</li><li><kbd>Ctrl</kbd>+<kbd>S</kbd> Save + version</li><li><kbd>Ctrl</kbd>+<kbd>D</kbd> Duplicate selected step</li><li><kbd>Del</kbd> Delete selection (connections are repaired)</li><li><kbd>Ctrl</kbd>+<kbd>K</kbd> Search</li><li><kbd>Shift</kbd>+drag Box-select</li></ul>
      </section></div>
  );
}
void download; void ExternalLink;
