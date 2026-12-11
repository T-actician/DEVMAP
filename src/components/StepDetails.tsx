import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useActiveMap, useStore } from '../lib/store';
import { ICON_KEYS, NodeIcon } from './icons';
import { api } from '../lib/api';
import { detectTech, similarity } from '../lib/analyze';
import type { NodeKind } from '../types';

const copy = (t: string, notify: (s: string) => void) => { navigator.clipboard?.writeText(t); notify('Copied'); };

export default function StepDetails() {
  const m = useActiveMap();
  const { ws, selIds, selEdgeIds, updateNode, updateEdge, deleteEdges, deleteNodes, duplicateNode, toggleDone, notify, linkKnowledge, openMap } = useStore();
  const [tab, setTab] = useState<'details' | 'related' | 'resources'>('details');
  const [editing, setEditing] = useState(true);
  const node = m?.nodes.find((n) => n.id === (selIds.length ? selIds[selIds.length - 1] : ''));
  const edge = m?.edges.find((e) => selEdgeIds.includes(e.id));

  const related = useMemo(() => {
    if (!node || !m) return { k: [], n: [] as { map: string; mapId: string; title: string; id: string }[] };
    const sig = node.data.title + ' ' + node.data.description + ' ' + node.data.commands.join(' ');
    const techs = node.data.techs.length ? node.data.techs : detectTech(sig);
    const k = ws.knowledge.map((x) => ({ x, s: similarity(sig, x.title + ' ' + x.body + ' ' + x.commands.join(' ')) + x.tech.filter((t) => techs.includes(t)).length * 0.25 })).filter((r) => r.s > 0.12).sort((a, b) => b.s - a.s).slice(0, 5).map((r) => r.x);
    const n = ws.maps.flatMap((mm) => mm.nodes.filter((o) => !(mm.id === m.id && o.id === node.id) && (o.data.kind === 'step') && similarity(sig, o.data.title + ' ' + o.data.commands.join(' ')) > 0.25).map((o) => ({ map: mm.name, mapId: mm.id, title: o.data.title, id: o.id }))).slice(0, 5);
    return { k, n };
  }, [node?.id, node?.data.title, node?.data.commands, ws.knowledge, ws.maps, m?.id]); // eslint-disable-line

  if (edge && !node) {
    const src = m?.nodes.find((n) => n.id === edge.source);
    return (
      <aside className="details"><div className="d-head"><h3>Connection</h3></div>
        <div className="d-body">
          <label className="lbl">Label {src?.data.kind === 'decision' && '(branch)'}</label>
          <input className="inp" value={String(edge.label ?? '')} placeholder="e.g. Yes / No" onChange={(e) => updateEdge(edge.id, { label: e.target.value || undefined })} />
          <p className="muted small">Drag either end of the arrow to reconnect it to another step.</p>
          <button className="btn danger" onClick={() => deleteEdges([edge.id])}><Trash2 size={15} /> Delete connection</button>
        </div></aside>
    );
  }
  if (!node) return <aside className="details"><div className="d-head"><h3>Step Details</h3></div><div className="d-body empty">Select a node on the canvas to view and edit its instructions, commands and links.</div></aside>;

  const d = node.data; const set = (p: Parameters<typeof updateNode>[1], key?: string) => updateNode(node.id, p, key ?? 'f' + node.id + Object.keys(p)[0]);
  const isFlow = d.kind === 'step' || d.kind === 'decision';
  const status = d.done ? ['Completed', 'ok'] : ['In progress', 'warn'];

  return (
    <aside className="details">
      <div className="d-tabs">
        {(['details', 'related', 'resources'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'details' ? 'Step Details' : t === 'related' ? 'Related' : 'Resources'}</button>)}
      </div>
      <div className="d-body">
        {tab === 'details' && (<>
          <div className="d-title">
            <span className="d-ico"><NodeIcon name={d.icon} size={30} /></span>
            <input className="inp title" value={d.title} onChange={(e) => set({ title: e.target.value })} />
            <button className="icon-btn" title={editing ? 'Preview' : 'Edit'} onClick={() => setEditing(!editing)}><Pencil size={15} /></button>
          </div>
          <div className="row2">
            <select className="inp" value={d.kind} onChange={(e) => set({ kind: e.target.value as NodeKind })}>
              {['step', 'decision', 'note', 'start', 'end'].map((k) => <option key={k}>{k}</option>)}
            </select>
            <select className="inp" value={d.icon} onChange={(e) => set({ icon: e.target.value })}>{ICON_KEYS.map((k) => <option key={k}>{k}</option>)}</select>
          </div>
          <textarea className="inp area" rows={3} placeholder="Short description…" value={d.description} readOnly={!editing} onChange={(e) => set({ description: e.target.value })} />

          {isFlow && (<>
            <h4>Instructions</h4>
            <ol className="instr">
              {d.instructions.map((it, i) => (
                <li key={i}><textarea className="inp inline" rows={1} value={it} onChange={(e) => set({ instructions: d.instructions.map((x, j) => (j === i ? e.target.value : x)) }, 'i' + node.id + i)} />
                  <button className="icon-btn" onClick={() => set({ instructions: d.instructions.filter((_, j) => j !== i) })}><X size={14} /></button></li>
              ))}
            </ol>
            <button className="btn ghost sm" onClick={() => set({ instructions: [...d.instructions, ''] })}><Plus size={14} /> Add instruction</button>

            <h4>Key Commands {d.commands.length > 0 && <button className="icon-btn" onClick={() => copy(d.commands.join('\n'), notify)} title="Copy all"><Copy size={14} /></button>}</h4>
            <textarea className="inp code" rows={Math.max(3, d.commands.length + 1)} spellCheck={false} placeholder="One command per line" value={d.commands.join('\n')} onChange={(e) => set({ commands: e.target.value.split('\n') })} />

            <h4>Code Snippet</h4>
            <input className="inp sm" placeholder="language (ts, py, bash…)" value={d.codeLang} onChange={(e) => set({ codeLang: e.target.value })} />
            <textarea className="inp code" rows={Math.max(4, d.code.split('\n').length + 1)} spellCheck={false} placeholder="Paste code here" value={d.code} onChange={(e) => set({ code: e.target.value })} />
          </>)}
          <div className="d-foot">
            {isFlow && <span className={`pill ${status[1]}`}><Check size={14} /> {status[0]}</span>}
            {d.kind === 'step' && <button className="btn" onClick={() => toggleDone(node.id)}>{d.done ? 'Reopen' : 'Mark done'}</button>}
            <button className="btn ghost" onClick={() => duplicateNode(node.id)}><Copy size={14} /> Duplicate</button>
            <button className="btn danger" onClick={() => deleteNodes([node.id])}><Trash2 size={14} /> Delete</button>
          </div>
        </>)}

        {tab === 'related' && (<>
          <h4>Knowledge Library</h4>
          {ws.knowledge.length === 0 && <p className="muted">No knowledge items yet.</p>}
          {related.k.length === 0 && ws.knowledge.length > 0 && <p className="muted">No close matches. Link any item below.</p>}
          {[...new Map([...related.k, ...d.knowledgeIds.map((id) => ws.knowledge.find((k) => k.id === id)).filter(Boolean) as typeof ws.knowledge].map((k) => [k.id, k])).values()].map((k) => {
            const on = d.knowledgeIds.includes(k.id);
            return <div className="rel" key={k.id}><div><b>{k.title}</b><div className="muted small">{k.tech.join(' · ') || k.kind}</div></div>
              <button className={`btn sm ${on ? '' : 'ghost'}`} onClick={() => linkKnowledge(node.id, k.id, !on)}><Link2 size={13} /> {on ? 'Linked' : 'Link'}</button></div>;
          })}
          <h4>Similar steps elsewhere</h4>
          {related.n.length === 0 && <p className="muted">None found.</p>}
          {related.n.map((r) => <div className="rel" key={r.mapId + r.id}><div><b>{r.title}</b><div className="muted small">in {r.map}</div></div><button className="btn sm ghost" onClick={() => { openMap(r.mapId); setTimeout(() => useStore.getState().select(r.id, true), 80); }}>Open</button></div>)}
        </>)}

        {tab === 'resources' && (<>
          <h4>Useful Links</h4>
          {d.links.map((l, i) => (
            <div className="linkrow" key={i}>
              <input className="inp sm" value={l.label} placeholder="Label" onChange={(e) => set({ links: d.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }, 'll' + node.id + i)} />
              <input className="inp sm" value={l.url} placeholder="https://…" onChange={(e) => set({ links: d.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) }, 'lu' + node.id + i)} />
              <button className="icon-btn" onClick={() => api.openExternal(l.url)}><ExternalLink size={14} /></button>
              <button className="icon-btn" onClick={() => set({ links: d.links.filter((_, j) => j !== i) })}><X size={14} /></button>
            </div>
          ))}
          <button className="btn ghost sm" onClick={() => set({ links: [...d.links, { label: '', url: 'https://' }] })}><Plus size={14} /> Add link</button>
          <h4>Technologies</h4>
          <input className="inp" placeholder="Comma separated, e.g. Git, Vercel" value={d.techs.join(', ')} onChange={(e) => set({ techs: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
          <h4>Linked knowledge</h4>
          {d.knowledgeIds.map((id) => ws.knowledge.find((k) => k.id === id)).filter(Boolean).map((k) => <div className="rel" key={k!.id}><b>{k!.title}</b><button className="btn sm ghost" onClick={() => useStore.getState().setModal({ type: 'knowledge', id: k!.id })}>View</button></div>)}
          {d.knowledgeIds.length === 0 && <p className="muted">None linked yet — use the Related tab.</p>}
        </>)}
      </div>
    </aside>
  );
}
