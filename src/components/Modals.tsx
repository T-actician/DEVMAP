import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, FileUp, Link2, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { useActiveMap, useStore } from '../lib/store';
import { analyzeText, findMatches, type Analysis } from '../lib/analyze';
import { aiAnalyze } from '../lib/aiEdit';
import { api } from '../lib/api';
import { ago, uid, now } from '../lib/util';
import type { Knowledge, KnowledgeKind } from '../types';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`}><header><h2>{title}</h2><button className="icon-btn" onClick={onClose}><X size={18} /></button></header><div className="m-body">{children}</div></div>
    </div>
  );
}

// ---------------- Quick capture ----------------
function Capture({ mode }: { mode?: 'paste' | 'url' }) {
  const { ws, setModal, capture, notify } = useStore();
  const cur = useActiveMap();
  const [text, setText] = useState(''); const [url, setUrl] = useState(''); const [src, setSrc] = useState<string | undefined>();
  const [a, setA] = useState<Analysis | null>(null); const [busy, setBusy] = useState(false); const [aiNote, setAiNote] = useState('');
  const [saveK, setSaveK] = useState(true); const [dest, setDest] = useState<'none' | 'workflow' | 'project' | 'append'>('workflow');
  const close = () => setModal(null);

  const analyze = async () => {
    if (!text.trim()) return; setBusy(true); setAiNote('');
    let res: Analysis | null = null;
    if (ws.settings.useAI && ws.settings.model) { res = await aiAnalyze(text, ws.settings); if (!res) setAiNote('Local AI unavailable — used the built-in analyzer.'); else setAiNote('Analyzed with local AI (' + ws.settings.model + ').'); }
    setA(res || analyzeText(text)); setBusy(false);
  };
  const files = async () => {
    const f = await api.openFiles(); if (!f.length) return;
    setText((t) => (t ? t + '\n\n' : '') + f.map((x) => x.text).join('\n\n')); setSrc(f.map((x) => x.name).join(', '));
  };
  const fetchUrl = async () => {
    if (!url.trim()) return; setBusy(true); const r = await api.fetchUrl(url.trim()); setBusy(false);
    if (!r.ok) return notify('Import failed: ' + r.error);
    setText(r.text || ''); setSrc(url.trim()); setA(null);
  };
  const matches = useMemo(() => (a ? findMatches(a, ws) : []), [a, ws]);
  const dup = matches.find((x) => x.dup);

  return (
    <Modal title="Quick Capture" onClose={close} wide>
      {!a ? (<>
        <div className="cap-top">
          <div className="url-row"><Link2 size={16} /><input className="inp" placeholder="Documentation URL (e.g. https://supabase.com/docs/guides/functions)" value={url} autoFocus={mode === 'url'} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fetchUrl()} /><button className="btn" disabled={busy} onClick={fetchUrl}>Import</button></div>
          <button className="btn ghost" onClick={files}><FileUp size={15} /> Import files (PDF, DOCX, TXT, MD, code)</button>
        </div>
        <textarea className="inp area big" autoFocus={mode !== 'url'} placeholder={'Paste instructions, terminal commands, snippets, troubleshooting notes, requirements…\n\n1. Create the repo\n   gh repo create my-app --private\n2. Deploy\n   vercel --prod'} value={text} onChange={(e) => setText(e.target.value)} />
        <footer className="m-foot"><span className="muted small">{src ? `Source: ${src}` : 'Everything is analyzed locally on your machine.'}</span><button className="btn primary" disabled={!text.trim() || busy} onClick={analyze}>{busy ? 'Analyzing…' : 'Analyze'}</button></footer>
      </>) : (<>
        <div className="an-head"><input className="inp title" value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} /><span className="chip">{a.kind}</span></div>
        {aiNote && <p className="muted small"><Sparkles size={12} /> {aiNote}</p>}
        <div className="an-grid">
          <div><h4>Technologies</h4><div className="chips">{a.techs.length ? a.techs.map((t) => <span className="chip" key={t}>{t}</span>) : <span className="muted small">none detected</span>}</div>
            <h4>Dependencies</h4><div className="chips">{a.deps.length ? a.deps.map((t) => <span className="chip" key={t}>{t}</span>) : <span className="muted small">none</span>}</div>
            <h4>Commands ({a.commands.length})</h4><pre className="mini">{a.commands.slice(0, 12).join('\n') || '—'}</pre></div>
          <div><h4>Extracted steps ({a.steps.length})</h4>
            <ol className="steps-prev">{a.steps.map((s, i) => <li key={i}><input className="inp inline" value={s.title} onChange={(e) => setA({ ...a, steps: a.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />{s.decision && <span className="chip warn">decision</span>}<button className="icon-btn" onClick={() => setA({ ...a, steps: a.steps.filter((_, j) => j !== i) })}><X size={13} /></button></li>)}</ol></div>
        </div>
        {dup && <div className="warnbox"><AlertTriangle size={16} /> Looks like a duplicate of “{dup.title}” ({Math.round(dup.score * 100)}% match). You can still save, or open the existing item instead.</div>}
        {matches.length > 0 && <div className="related"><h4>Related in your workspace</h4>{matches.filter((x) => !x.dup).map((x) => <span className="chip" key={x.id}>{x.type}: {x.title}</span>)}</div>}
        <h4>Save as</h4>
        <div className="save-opts">
          <label><input type="checkbox" checked={saveK} onChange={(e) => setSaveK(e.target.checked)} /> Knowledge item</label>
          <label>Diagram: <select className="inp sm" value={dest} onChange={(e) => setDest(e.target.value as typeof dest)}><option value="none">None</option><option value="workflow">New workflow</option><option value="project">New project map</option>{cur && <option value="append">Append to “{cur.name}”</option>}</select></label>
        </div>
        <footer className="m-foot"><button className="btn ghost" onClick={() => setA(null)}>Back</button><button className="btn primary" disabled={!saveK && dest === 'none'} onClick={() => { capture(a, { knowledge: saveK, map: dest, source: src }); notify('Captured'); close(); }}>Save</button></footer>
      </>)}
    </Modal>
  );
}

// ---------------- Version history ----------------
function History() {
  const m = useActiveMap(); const { setModal, restoreVersion, deleteVersion, saveVersion, notify, ask } = useStore();
  if (!m) return null;
  return (
    <Modal title={`Version history · ${m.name}`} onClose={() => setModal(null)}>
      <button className="btn" onClick={() => { saveVersion('Checkpoint', true); notify('Checkpoint saved'); }}>Create checkpoint now</button>
      <div className="vlist">
        {m.versions.length === 0 && <p className="muted">No versions yet. Press Save to create one.</p>}
        {m.versions.map((v) => (
          <div className="vrow" key={v.id}><div><b>{v.label}</b><div className="muted small">{new Date(v.at).toLocaleString()} · {ago(v.at)} · {v.nodes.length} nodes</div></div>
            <div className="row"><button className="btn sm" onClick={() => ask({ title: 'Restore version', message: 'Restore this version? Your current state is saved first, so you can undo it.', confirmLabel: 'Restore', onConfirm: () => { restoreVersion(v.id); setModal(null); } })}><RotateCcw size={13} /> Restore</button><button className="icon-btn" onClick={() => deleteVersion(v.id)}><Trash2 size={14} /></button></div></div>
        ))}
      </div>
    </Modal>
  );
}

// ---------------- Knowledge editor ----------------
function KnowledgeEditor({ id }: { id: string | null }) {
  const { ws, setModal, saveKnowledge, deleteKnowledge, ask } = useStore();
  const existing = ws.knowledge.find((k) => k.id === id);
  const [k, setK] = useState<Knowledge>(existing ?? { id: uid(), title: '', kind: 'note', body: '', commands: [], code: '', codeLang: '', links: [], tech: [], tags: [], favorite: false, createdAt: now(), updatedAt: now() });
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  return (
    <Modal title={existing ? 'Knowledge item' : 'New knowledge item'} onClose={() => setModal(null)} wide>
      <input className="inp title" placeholder="Title" value={k.title} onChange={(e) => setK({ ...k, title: e.target.value })} autoFocus />
      <div className="row2"><select className="inp" value={k.kind} onChange={(e) => setK({ ...k, kind: e.target.value as KnowledgeKind })}>{['note', 'command', 'config', 'solution', 'snippet'].map((x) => <option key={x}>{x}</option>)}</select>
        <input className="inp" placeholder="Technologies (comma separated)" value={k.tech.join(', ')} onChange={(e) => setK({ ...k, tech: list(e.target.value) })} /></div>
      <input className="inp" placeholder="Tags (comma separated)" value={k.tags.join(', ')} onChange={(e) => setK({ ...k, tags: list(e.target.value) })} />
      <textarea className="inp area" rows={4} placeholder="Notes" value={k.body} onChange={(e) => setK({ ...k, body: e.target.value })} />
      <h4>Commands</h4><textarea className="inp code" rows={5} spellCheck={false} value={k.commands.join('\n')} onChange={(e) => setK({ ...k, commands: e.target.value.split('\n') })} />
      <h4>Code / config</h4><textarea className="inp code" rows={6} spellCheck={false} value={k.code} onChange={(e) => setK({ ...k, code: e.target.value })} />
      <h4>Links (label|url per line)</h4><textarea className="inp code" rows={3} spellCheck={false} value={k.links.map((l) => `${l.label}|${l.url}`).join('\n')} onChange={(e) => setK({ ...k, links: e.target.value.split('\n').filter(Boolean).map((l) => { const [a, b] = l.split('|'); return b ? { label: a, url: b } : { label: a, url: a }; }) })} />
      <footer className="m-foot">{existing && <button className="btn danger" onClick={() => ask({ title: 'Delete item', message: `Delete “${k.title}”? This cannot be undone.`, confirmLabel: 'Delete', danger: true, onConfirm: () => { deleteKnowledge(k.id); setModal(null); } })}><Trash2 size={14} /> Delete</button>}
        <button className="btn primary" disabled={!k.title.trim()} onClick={() => { saveKnowledge({ ...k, commands: k.commands.filter((c) => c.trim()) }); setModal(null); }}>Save</button></footer>
    </Modal>
  );
}

// ---------------- Assemble project ----------------
function Assemble() {
  const { ws, setModal, assemble } = useStore();
  const [name, setName] = useState(''); const [w, setW] = useState<string[]>([]); const [k, setK] = useState<string[]>([]);
  const tog = (arr: string[], id: string, set: (v: string[]) => void) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  return (
    <Modal title="Assemble Project Map" onClose={() => setModal(null)}>
      <input className="inp title" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <h4>Workflows (chained in the order selected)</h4>
      {ws.maps.filter((m) => m.kind === 'workflow').map((m) => <label className="pick" key={m.id}><input type="checkbox" checked={w.includes(m.id)} onChange={() => tog(w, m.id, setW)} />{m.name}{w.includes(m.id) && <span className="chip">{w.indexOf(m.id) + 1}</span>}</label>)}
      <h4>Knowledge items (added as steps)</h4>
      {ws.knowledge.map((m) => <label className="pick" key={m.id}><input type="checkbox" checked={k.includes(m.id)} onChange={() => tog(k, m.id, setK)} />{m.title}</label>)}
      <footer className="m-foot"><button className="btn primary" disabled={!w.length && !k.length} onClick={() => { assemble(name, w, k); setModal(null); }}>Create project map</button></footer>
    </Modal>
  );
}

function InsertWf() {
  const { ws, setModal, insertWorkflow } = useStore();
  return (
    <Modal title="Insert workflow into this map" onClose={() => setModal(null)}>
      {ws.maps.filter((m) => m.kind === 'workflow').map((m) => <div className="rel" key={m.id}><div><b>{m.name}</b><div className="muted small">{m.nodes.filter((n) => n.data.kind === 'step').length} steps</div></div><button className="btn sm" onClick={() => { insertWorkflow(m.id); setModal(null); }}>Insert</button></div>)}
      {!ws.maps.some((m) => m.kind === 'workflow') && <p className="muted">No workflows yet.</p>}
    </Modal>
  );
}

function MapInfo() {
  const m = useActiveMap(); const { updateMap, setModal } = useStore();
  const [name, setName] = useState(m?.name ?? ''); const [sub, setSub] = useState(m?.subtitle ?? ''); const [ver, setVer] = useState(m?.version ?? ''); const [tags, setTags] = useState((m?.tags ?? []).join(', '));
  if (!m) return null;
  return (
    <Modal title="Edit map" onClose={() => setModal(null)}>
      <label className="lbl">Name</label><input className="inp" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="lbl">Subtitle</label><input className="inp" value={sub} onChange={(e) => setSub(e.target.value)} />
      <div className="row2"><div><label className="lbl">Version</label><input className="inp" value={ver} onChange={(e) => setVer(e.target.value)} /></div><div><label className="lbl">Tags</label><input className="inp" value={tags} onChange={(e) => setTags(e.target.value)} /></div></div>
      <footer className="m-foot"><button className="btn primary" onClick={() => { updateMap(m.id, { name, subtitle: sub, version: ver, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) }); setModal(null); }}>Save</button></footer>
    </Modal>
  );
}

export default function Modals() {
  const modal = useStore((s) => s.modal);
  if (!modal) return null;
  switch (modal.type) {
    case 'capture': return <Capture mode={modal.mode} />;
    case 'history': return <History />;
    case 'knowledge': return <KnowledgeEditor id={modal.id} key={modal.id ?? 'new'} />;
    case 'assemble': return <Assemble />;
    case 'insertWf': return <InsertWf />;
    case 'mapinfo': return <MapInfo />;
  }
}

export function ConfirmDialog() {
  const req = useStore((s) => s.confirmReq); const close = useStore((s) => s.closeConfirm);
  useEffect(() => {
    if (!req) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); else if (e.key === 'Enter') { e.preventDefault(); const f = req.onConfirm; close(); f(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [req, close]);
  if (!req) return null;
  return (
    <div className="overlay top" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal confirm" role="alertdialog" aria-modal="true">
        <header><h2>{req.title}</h2><button className="icon-btn" onClick={close}><X size={18} /></button></header>
        <div className="m-body"><p className="confirm-msg">{req.message}</p>
          <footer className="m-foot"><button className="btn ghost" onClick={close}>Cancel</button><button className={`btn ${req.danger ? 'danger' : 'primary'}`} autoFocus onClick={() => { const f = req.onConfirm; close(); f(); }}>{req.confirmLabel || 'Confirm'}</button></footer></div>
      </div>
    </div>
  );
}
