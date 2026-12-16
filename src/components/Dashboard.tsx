import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, ClipboardPaste, Copy, Download, FolderOpen, History, Link2, Network, Pencil, Plus, Redo2, Save, Sparkles, Trash2, Undo2 } from 'lucide-react';
import Canvas, { CanvasZoomBar, ReactFlowProvider } from './Canvas';
import StepDetails from './StepDetails';
import { NodeIcon } from './icons';
import { progressOf, saveNow, useActiveMap, useStore } from '../lib/store';
import { stepNumbers } from '../lib/layout';
import { ago, download } from '../lib/util';
import { api } from '../lib/api';
import { toMarkdown, toMermaid } from '../lib/export';

export function Ring({ pct, size = 120 }: { pct: number; size?: number }) {
  const r = size / 2 - 10; const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="ring">
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="ring-t">{pct}%</text>
    </svg>
  );
}

function Outline() {
  const m = useActiveMap();
  const { ws, select, selIds, insertNode, openMap, duplicateMap, deleteMap, setModal, tab, ask } = useStore();
  if (!m) return null;
  const nums = stepNumbers(m.nodes, m.edges);
  const steps = m.nodes.filter((n) => nums[n.id]).sort((a, b) => nums[a.id] - nums[b.id]);
  const allDone = steps.length > 0 && steps.every((n) => n.data.done);
  return (
    <aside className="outline">
      <select className="inp map-select" value={m.id} onChange={(e) => openMap(e.target.value)}>
        <optgroup label="Project Maps">{ws.maps.filter((x) => x.kind === 'project').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
        <optgroup label="Workflows">{ws.maps.filter((x) => x.kind === 'workflow').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
      </select>
      <div className="o-title"><b>{m.name}</b><span className="ver">{m.version}</span></div>
      <div className="muted small">{m.subtitle}</div>
      <ol className="o-list">
        {steps.map((n) => (
          <li key={n.id} className={selIds.includes(n.id) ? 'on' : ''} onClick={() => select(n.id, true)}>
            <span className={`o-num ${n.data.done ? 'done' : ''}`}>{n.data.done ? <Check size={12} strokeWidth={3} /> : nums[n.id]}</span>{n.data.title}
          </li>
        ))}
        <li className="o-done"><span className={`o-num ${allDone ? 'done' : 'dim'}`}><Check size={12} strokeWidth={3} /></span>Done</li>
      </ol>
      <button className="btn primary block" onClick={() => insertNode('step', selIds.length === 1 ? selIds[0] : undefined)}><Plus size={16} /> Add Step</button>
      <button className="o-act" onClick={() => setModal({ type: 'mapinfo' })}><Pencil size={15} /> Edit Map</button>
      <button className="o-act" onClick={() => duplicateMap(m.id)}><Copy size={15} /> Duplicate</button>
      {m.kind === 'project' && <button className="o-act" onClick={() => setModal({ type: 'insertWf' })}><Network size={15} /> Insert Workflow</button>}
      <button className="o-act danger" onClick={() => ask({ title: 'Delete map', message: `Delete “${m.name}”? This cannot be undone.`, confirmLabel: 'Delete', danger: true, onConfirm: () => deleteMap(m.id) })}><Trash2 size={15} /> Delete</button>
      {tab === 'map' && null}
    </aside>
  );
}

function Toolbar() {
  const m = useActiveMap();
  const { undo, redo, past, future, saveVersion, notify, setModal, saveStatus, setAi } = useStore();
  const [menu, setMenu] = useState(false);
  if (!m) return null;
  const exp = async (kind: 'json' | 'md' | 'mmd') => {
    const base = m.name.replace(/[^\w-]+/g, '_');
    const [name, body] = kind === 'json' ? [base + '.devmap.json', JSON.stringify({ name: m.name, nodes: m.nodes, edges: m.edges }, null, 2)] : kind === 'md' ? [base + '.md', toMarkdown(m)] : [base + '.mmd', toMermaid(m)];
    await api.saveFile(name, body); setMenu(false);
  };
  return (
    <div className="toolbar">
      <CanvasZoomBar />
      <div className="tb-group">
        <button className="icon-btn" disabled={!past.length} onClick={undo} title="Undo (Ctrl+Z)"><Undo2 size={17} /></button>
        <button className="icon-btn" disabled={!future.length} onClick={redo} title="Redo (Ctrl+Y)"><Redo2 size={17} /></button>
      </div>
      <button className="btn primary" onClick={async () => { const v = saveVersion('Manual save'); await saveNow(); notify(v ? 'Saved · new version created' : 'Saved · no changes since last version'); }}>Save</button>
      <span className={`savechip ${saveStatus}`}>{saveStatus === 'saving' ? 'Saving…' : 'All changes saved'}</span>
      <button className="btn ghost" onClick={() => setModal({ type: 'history' })}><History size={15} /> History</button>
      <button className="btn ghost" onClick={() => setAi(true)}><Sparkles size={15} /> AI Edit</button>
      <div className="menu-wrap">
        <button className="btn ghost" onClick={() => setMenu(!menu)}><Download size={15} /> Export</button>
        {menu && <div className="menu" onMouseLeave={() => setMenu(false)}>
          <button onClick={() => exp('md')}>Markdown (.md)</button><button onClick={() => exp('mmd')}>Mermaid (.mmd)</button><button onClick={() => exp('json')}>JSON (.json)</button>
        </div>}
      </div>
    </div>
  );
}

function WorkflowView() {
  const m = useActiveMap(); const { select, selIds, toggleDone, updateNode } = useStore();
  if (!m) return null;
  const nums = stepNumbers(m.nodes, m.edges);
  const steps = m.nodes.filter((n) => nums[n.id]).sort((a, b) => nums[a.id] - nums[b.id]);
  return (
    <div className="listview">
      {steps.map((n) => (
        <div key={n.id} className={`lv-item ${selIds.includes(n.id) ? 'on' : ''} ${n.data.done ? 'done' : ''}`} onClick={() => select(n.id)}>
          <span className="o-num">{nums[n.id]}</span><span className="lv-ico"><NodeIcon name={n.data.icon} size={18} /></span>
          <div className="lv-main">
            <input className="inp inline" value={n.data.title} onClick={(e) => e.stopPropagation()} onChange={(e) => updateNode(n.id, { title: e.target.value }, 'wt' + n.id)} />
            {n.data.commands[0] && <code>{n.data.commands[0]}{n.data.commands.length > 1 ? `  +${n.data.commands.length - 1} more` : ''}</code>}
          </div>
          <button className={`dm-check ${n.data.done ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); toggleDone(n.id); }}>{n.data.done && <Check size={14} strokeWidth={3} />}</button>
        </div>
      ))}
      {steps.length === 0 && <div className="empty">No steps yet. Add one with “Add Step”.</div>}
    </div>
  );
}

function KnowledgeView() {
  const m = useActiveMap(); const { ws, setModal } = useStore();
  const items = useMemo(() => {
    if (!m) return [];
    const techs = new Set(m.nodes.flatMap((n) => n.data.techs)); const linked = new Set(m.nodes.flatMap((n) => n.data.knowledgeIds));
    return ws.knowledge.filter((k) => linked.has(k.id) || k.tech.some((t) => techs.has(t)));
  }, [m, ws.knowledge]);
  return (
    <div className="listview">
      {items.map((k) => <div key={k.id} className="lv-item" onClick={() => setModal({ type: 'knowledge', id: k.id })}><span className="lv-ico"><BookOpen size={20} /></span><div className="lv-main"><b>{k.title}</b><span className="muted small">{k.tech.join(' · ')}</span></div><span className="chip">{k.kind}</span></div>)}
      {items.length === 0 && <div className="empty">No knowledge matches this map’s technologies yet.</div>}
    </div>
  );
}

const TECHCOL: Record<string, string> = { Git: 'blue', GitHub: 'blue', Supabase: 'green', Vercel: 'purple', 'Next.js': 'purple', Docker: 'blue' };

export default function Dashboard() {
  const m = useActiveMap();
  const { ws, tab, setTab, setModal, setPage, setAi } = useStore();
  const projects = ws.maps.filter((x) => x.kind === 'project'); const wfs = ws.maps.filter((x) => x.kind === 'workflow');
  const completed = ws.maps.reduce((a, x) => a + progressOf(x).done, 0);
  const prog = m ? progressOf(m) : { done: 0, total: 0, pct: 0 };
  const ordered = m ? (() => { const n = stepNumbers(m.nodes, m.edges); return m.nodes.filter((x) => n[x.id]).sort((a, b) => n[a.id] - n[b.id]); })() : [];
  const current = ordered.find((n) => !n.data.done);

  return (
    <div className="dash">
      <section className="hero">
        <div className="hero-t"><h1>Welcome back, Developer!</h1><p>Turn your ideas and notes into structured, visual workflows.</p></div>
        <div className="stats">
          <div className="stat s-amber"><FolderOpen size={22} /><b>{projects.length}</b><span>Projects</span></div>
          <div className="stat s-purple"><Network size={22} /><b>{wfs.length}</b><span>Workflows</span></div>
          <div className="stat s-blue"><BookOpen size={22} /><b>{ws.knowledge.length}</b><span>Knowledge Items</span></div>
          <div className="stat s-green"><Check size={22} /><b>{completed}</b><span>Completed</span></div>
        </div>
      </section>

      <ReactFlowProvider>
      <div className="tabs-row">
        <div className="tabs">
          {([['map', 'Project Map'], ['workflow', 'Workflow View'], ['knowledge', 'Knowledge View']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <Toolbar />
      </div>

        <div className="workspace">
          <Outline />
          <div className="stage">{tab === 'map' ? <Canvas /> : tab === 'workflow' ? <WorkflowView /> : <KnowledgeView />}</div>
          <StepDetails />
        </div>
      </ReactFlowProvider>

      <div className="bottom">
        <section className="card">
          <header><h3>Knowledge Library</h3><button className="link" onClick={() => setPage('knowledge')}>View All <ArrowRight size={14} /></button></header>
          {ws.knowledge.slice(0, 4).map((k) => (
            <div className="krow" key={k.id} onClick={() => setModal({ type: 'knowledge', id: k.id })}>
              <span className="kico"><BookOpen size={16} /></span><span className="ktitle">{k.title}</span>
              {k.tech[0] && <span className={`tag ${TECHCOL[k.tech[0]] || 'blue'}`}>{k.tech[0]}</span>}
            </div>
          ))}
          {ws.knowledge.length === 0 && <p className="muted">Capture your first note, command or snippet.</p>}
        </section>

        <section className="card progress">
          <header><h3>Project Progress</h3></header>
          <div className="pg">
            <Ring pct={prog.pct} />
            <ul>
              {ordered.slice(0, 4).map((n) => <li key={n.id} className={n.data.done ? 'done' : n.id === current?.id ? 'cur' : ''}><i />{n.data.title}</li>)}
              {ordered.length === 0 && <li className="muted">No steps yet</li>}
            </ul>
          </div>
        </section>

        <section className="card">
          <header><h3>Quick Actions</h3></header>
          <button className="qa blue" onClick={() => useStore.getState().newMap('project')}><Plus size={16} /> New Project Map</button>
          <button className="qa purple" onClick={() => setModal({ type: 'capture', mode: 'url' })}><Link2 size={16} /> Import from URL</button>
          <button className="qa green" onClick={() => setModal({ type: 'capture', mode: 'paste' })}><ClipboardPaste size={16} /> Paste &amp; Organize</button>
          <button className="qa amber" onClick={() => setAi(true)}><Sparkles size={16} /> Open AI Assistant</button>
        </section>

        <section className="card">
          <header><h3>Recent Activity</h3></header>
          {ws.activity.slice(0, 4).map((a) => <div className="act" key={a.id}><span className="ts">[{new Date(a.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}]</span> {a.text}</div>)}
        </section>
      </div>
      {!m && <div className="hint">No active map — create one with “New Project Map”, or <button className="btn sm" onClick={() => useStore.getState().loadSample()}>Load beginner guide</button></div>}
    </div>
  );
}
void download;
