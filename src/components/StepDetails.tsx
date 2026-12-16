import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Check, Copy, ExternalLink, Link2, Plus, Trash2, X } from 'lucide-react';
import { useActiveMap, useStore } from '../lib/store';
import { ICON_KEYS, NodeIcon } from './icons';
import { api } from '../lib/api';
import { detectTech, similarity } from '../lib/analyze';
import { cmdsOf, shellKey, type Sh } from '../lib/cmds';
import type { NodeKind, StepCmd } from '../types';

const NEXT: Record<Sh, Sh> = { all: 'cmd', cmd: 'ps', ps: 'all' };
const TAG: Record<Sh, string> = { all: 'ALL', cmd: 'CMD', ps: 'PS' };

export default function StepDetails() {
  const m = useActiveMap();
  const { ws, selIds, selEdgeIds, updateNode, updateEdge, deleteEdges, deleteNodes, duplicateNode, toggleDone, notify, linkKnowledge, openMap, setSettings } = useStore();
  const [adv, setAdv] = useState(false);
  const node = m?.nodes.find((n) => n.id === (selIds.length ? selIds[selIds.length - 1] : ''));
  const edge = m?.edges.find((e) => selEdgeIds.includes(e.id));
  const shell = shellKey(ws.settings.shell);

  const related = useMemo(() => {
    if (!node || !m) return { k: [] as typeof ws.knowledge, n: [] as { map: string; mapId: string; title: string; id: string }[] };
    const sig = node.data.title + ' ' + node.data.description + ' ' + node.data.commands.join(' ');
    const techs = node.data.techs.length ? node.data.techs : detectTech(sig);
    const k = ws.knowledge.map((x) => ({ x, s: similarity(sig, x.title + ' ' + x.body + ' ' + x.commands.join(' ')) + x.tech.filter((t) => techs.includes(t)).length * 0.25 })).filter((r) => r.s > 0.12).sort((a, b) => b.s - a.s).slice(0, 5).map((r) => r.x);
    const n = ws.maps.flatMap((mm) => mm.nodes.filter((o) => !(mm.id === m.id && o.id === node.id) && o.data.kind === 'step' && similarity(sig, o.data.title + ' ' + o.data.commands.join(' ')) > 0.25).map((o) => ({ map: mm.name, mapId: mm.id, title: o.data.title, id: o.id }))).slice(0, 5);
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
  if (!node) return <aside className="details"><div className="d-head"><h3>Step</h3></div><div className="d-body empty">Click a step on the map to see the commands to type.</div></aside>;

  const d = node.data; const set = (p: Parameters<typeof updateNode>[1], key?: string) => updateNode(node.id, p, key ?? 'f' + node.id + Object.keys(p)[0]);
  const isFlow = d.kind === 'step' || d.kind === 'decision';
  const all = cmdsOf(d);
  const visible = all.map((c, i) => ({ c, i })).filter(({ c }) => c.shell === 'all' || c.shell === shell);
  const hidden = all.length - visible.length;
  const setCmds = (next: StepCmd[], key?: string) => set({ cmdList: next, commands: next.map((c) => c.text) }, key);
  const patchCmd = (i: number, p: Partial<StepCmd>, key?: string) => setCmds(all.map((c, j) => (j === i ? { ...c, ...p } : c)), key);
  const copy = (t: string) => { navigator.clipboard?.writeText(t); notify('Copied'); };

  return (
    <aside className="details">
      <div className="d-head"><h3>{d.kind === 'decision' ? 'Decision' : 'Step'}</h3>
        {isFlow && <div className="shseg" title="Which terminal do you use?"><button className={shell === 'cmd' ? 'on' : ''} onClick={() => setSettings({ shell: 'cmd' })}>CMD</button><button className={shell === 'ps' ? 'on' : ''} onClick={() => setSettings({ shell: 'powershell' })}>PowerShell</button></div>}</div>
      <div className="d-body">
        <div className="d-title">
          <span className="d-ico"><NodeIcon name={d.icon} size={22} /></span>
          <input className="inp title" value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <textarea className="inp area" rows={2} placeholder="What does this step do?" value={d.description} onChange={(e) => set({ description: e.target.value })} />

        {isFlow && (<>
          <h4>Commands {visible.length > 0 && <button className="icon-btn" title="Copy all" onClick={() => copy(visible.map(({ c }) => c.text).filter(Boolean).join('\n'))}><Copy size={14} /></button>}</h4>
          {visible.length === 0 && <p className="muted small">No commands yet. Add the first one below.</p>}
          {visible.map(({ c, i }) => (
            <div className="cmdrow" key={i}>
              <div className="cmd-main">
                <button className={`shtag ${c.shell}`} title="Which terminal is this command for? Click to change" onClick={() => patchCmd(i, { shell: NEXT[c.shell] })}>{TAG[c.shell]}</button>
                <input className="cmd-in" spellCheck={false} value={c.text} placeholder="type a command" onChange={(e) => patchCmd(i, { text: e.target.value }, 'c' + node.id + i)} />
                <button className="icon-btn" title="Copy" onClick={() => copy(c.text)}><Copy size={14} /></button>
                <button className="icon-btn" title="Remove" onClick={() => setCmds(all.filter((_, j) => j !== i))}><X size={14} /></button>
              </div>
              <div className="cmd-note"><span>#</span><input value={c.note} placeholder="add a note…" onChange={(e) => patchCmd(i, { note: e.target.value }, 'n' + node.id + i)} /></div>
            </div>
          ))}
          {hidden > 0 && <p className="muted small">{hidden} command{hidden > 1 ? 's' : ''} for {shell === 'cmd' ? 'PowerShell' : 'CMD'} hidden. Switch the toggle above to see {hidden > 1 ? 'them' : 'it'}.</p>}
          <button className="btn ghost sm" onClick={() => setCmds([...all, { text: '', note: '', shell: 'all' }])}><Plus size={14} /> Add command</button>
        </>)}

        <div className="d-foot">
          {d.kind === 'step' && <button className={`btn ${d.done ? '' : 'primary'}`} onClick={() => toggleDone(node.id)}><Check size={14} /> {d.done ? 'Done · reopen' : 'Mark done'}</button>}
          <button className="btn ghost" onClick={() => duplicateNode(node.id)}><Copy size={14} /> Duplicate</button>
          <button className="btn danger" onClick={() => deleteNodes([node.id])}><Trash2 size={14} /> Delete</button>
        </div>

        <button className="adv-toggle" onClick={() => setAdv(!adv)}>{adv ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Advanced</button>
        {adv && (<div className="adv">
          <div className="row2">
            <div><label className="lbl">Type</label><select className="inp" value={d.kind} onChange={(e) => set({ kind: e.target.value as NodeKind })}>{['step', 'decision', 'note', 'start', 'end'].map((k) => <option key={k}>{k}</option>)}</select></div>
            <div><label className="lbl">Icon</label><select className="inp" value={d.icon} onChange={(e) => set({ icon: e.target.value })}>{ICON_KEYS.map((k) => <option key={k}>{k}</option>)}</select></div>
          </div>
          {isFlow && (<>
            <h4>Instructions</h4>
            <ol className="instr">{d.instructions.map((it, i) => (
              <li key={i}><textarea className="inp inline" rows={1} value={it} onChange={(e) => set({ instructions: d.instructions.map((x, j) => (j === i ? e.target.value : x)) }, 'i' + node.id + i)} />
                <button className="icon-btn" onClick={() => set({ instructions: d.instructions.filter((_, j) => j !== i) })}><X size={14} /></button></li>
            ))}</ol>
            <button className="btn ghost sm" onClick={() => set({ instructions: [...d.instructions, ''] })}><Plus size={14} /> Add instruction</button>
            <h4>Code snippet</h4>
            <input className="inp sm" placeholder="language (ts, py, bash…)" value={d.codeLang} onChange={(e) => set({ codeLang: e.target.value })} />
            <textarea className="inp code" rows={Math.max(4, d.code.split('\n').length + 1)} spellCheck={false} placeholder="Paste code here" value={d.code} onChange={(e) => set({ code: e.target.value })} />
          </>)}
          <h4>Links</h4>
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
          <h4>Related knowledge</h4>
          {[...new Map([...related.k, ...(d.knowledgeIds.map((id) => ws.knowledge.find((k) => k.id === id)).filter(Boolean) as typeof ws.knowledge)].map((k) => [k.id, k])).values()].map((k) => {
            const on = d.knowledgeIds.includes(k.id);
            return <div className="rel" key={k.id}><div><b>{k.title}</b><div className="muted small">{k.tech.join(' · ') || k.kind}</div></div><button className={`btn sm ${on ? '' : 'ghost'}`} onClick={() => linkKnowledge(node.id, k.id, !on)}><Link2 size={13} /> {on ? 'Linked' : 'Link'}</button></div>;
          })}
          {related.n.map((r) => <div className="rel" key={r.mapId + r.id}><div><b>{r.title}</b><div className="muted small">similar step in {r.map}</div></div><button className="btn sm ghost" onClick={() => { openMap(r.mapId); setTimeout(() => useStore.getState().select(r.id, true), 80); }}>Open</button></div>)}
        </div>)}
      </div>
    </aside>
  );
}
