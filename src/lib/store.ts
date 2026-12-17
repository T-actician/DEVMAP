import { create } from 'zustand';
import { applyEdgeChanges, applyNodeChanges, reconnectEdge, type Connection, type EdgeChange, type NodeChange } from '@xyflow/react';
import type { Activity, FlowEdge, FlowNode, Knowledge, MapDoc, NodeKind, Page, Settings, StepData, Workspace } from '../types';
import { api } from './api';
import { sampleContent, seedWorkspace } from './seed';
import { autoLayout, SIZE, stepNumbers } from './layout';
import { blankStep, toKnowledge, toMap, type Analysis } from './analyze';
import { clone, now, uid } from './util';
import type { Op } from './aiEdit';

type Snap = { mapId: string; nodes: FlowNode[]; edges: FlowEdge[] };
export type Modal = null | { type: 'capture'; mode?: 'paste' | 'url' } | { type: 'history' } | { type: 'knowledge'; id: string | null } | { type: 'assemble' } | { type: 'mapinfo' } | { type: 'insertWf' };

// ---------------- pure graph helpers ----------------
export function graphInsert(nodes: FlowNode[], edges: FlowEdge[], node: FlowNode, o: { afterId?: string; beforeId?: string }) {
  const h = SIZE[node.data.kind].h + 56;
  let ns = nodes; let es = edges; const nn = { ...node };
  if (o.afterId) {
    const a = nodes.find((n) => n.id === o.afterId);
    if (a) {
      nn.position = { x: a.position.x, y: a.position.y + SIZE[a.data.kind].h + 56 };
      ns = nodes.map((n) => (n.position.y > a.position.y + 1 ? { ...n, position: { ...n.position, y: n.position.y + h } } : n));
      const out = edges.find((e) => e.source === a.id);
      if (out) es = [...edges.filter((e) => e.id !== out.id), { ...out, id: uid(), target: nn.id }, { id: uid(), source: nn.id, target: out.target }];
      else es = [...edges, { id: uid(), source: a.id, target: nn.id }];
    }
  } else if (o.beforeId) {
    const t = nodes.find((n) => n.id === o.beforeId);
    if (t) {
      nn.position = { x: t.position.x, y: t.position.y };
      ns = nodes.map((n) => (n.position.y >= t.position.y ? { ...n, position: { ...n.position, y: n.position.y + h } } : n));
      const inc = edges.find((e) => e.target === t.id);
      if (inc) es = [...edges.filter((e) => e.id !== inc.id), { ...inc, id: uid(), target: nn.id }, { id: uid(), source: nn.id, target: t.id }];
    }
  }
  return { nodes: [...ns, nn], edges: es };
}

export function graphDelete(nodes: FlowNode[], edges: FlowEdge[], ids: string[]) {
  let es = edges;
  ids.forEach((id) => {
    const inc = es.filter((e) => e.target === id); const out = es.filter((e) => e.source === id);
    es = es.filter((e) => e.source !== id && e.target !== id);
    if (out.length === 1 && inc.length >= 1) inc.forEach((i) => { if (i.source !== out[0].target && !es.some((e) => e.source === i.source && e.target === out[0].target)) es = [...es, { ...i, id: uid(), target: out[0].target }]; });
  });
  return { nodes: nodes.filter((n) => !ids.includes(n.id)), edges: es };
}

/** Copy a map's inner steps (without start/end) with fresh ids, returning entry/exit points for chaining. */
export function segmentOf(m: MapDoc) {
  const keep = m.nodes.filter((n) => n.data.kind !== 'start' && n.data.kind !== 'end');
  const idmap = new Map(keep.map((n) => [n.id, uid()]));
  const nodes: FlowNode[] = keep.map((n) => ({ ...clone(n), id: idmap.get(n.id)!, selected: false, data: { ...clone(n.data), done: false } }));
  const edges: FlowEdge[] = m.edges.filter((e) => idmap.has(e.source) && idmap.has(e.target)).map((e) => ({ ...clone(e), id: uid(), source: idmap.get(e.source)!, target: idmap.get(e.target)! }));
  const kinds = new Map(m.nodes.map((n) => [n.id, n.data.kind]));
  const entries = keep.filter((n) => !m.edges.some((e) => e.target === n.id && idmap.has(e.source))).map((n) => idmap.get(n.id)!);
  const exits = keep.filter((n) => !m.edges.some((e) => e.source === n.id && idmap.has(e.target)) || m.edges.some((e) => e.source === n.id && kinds.get(e.target) === 'end')).map((n) => idmap.get(n.id)!);
  return { nodes, edges, entries, exits };
}

function resolve(nodes: FlowNode[], edges: FlowEdge[], ref?: string): FlowNode | undefined {
  if (!ref) return undefined;
  const r = ref.trim().toLowerCase(); const num = r.match(/^(?:step\s*)?#?(\d+)$/);
  if (num) { const nums = stepNumbers(nodes, edges); return nodes.find((n) => nums[n.id] === +num[1]); }
  return nodes.find((n) => n.data.title.toLowerCase() === r) || nodes.find((n) => n.data.title.toLowerCase().includes(r)) || nodes.find((n) => r.includes(n.data.title.toLowerCase()));
}

const sameGraph = (a: { nodes: FlowNode[]; edges: FlowEdge[] }, b: { nodes: FlowNode[]; edges: FlowEdge[] }) =>
  JSON.stringify([a.nodes.map((n) => [n.id, n.position, n.data]), a.edges.map((e) => [e.source, e.target, e.label])]) === JSON.stringify([b.nodes.map((n) => [n.id, n.position, n.data]), b.edges.map((e) => [e.source, e.target, e.label])]);

export interface ConfirmReq { title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void }

interface State {
  locked: boolean; setLocked(b: boolean): void;
  confirmReq: ConfirmReq | null; ask(r: ConfirmReq): void; closeConfirm(): void;
  ws: Workspace; loaded: boolean; page: Page; query: string; tab: 'map' | 'workflow' | 'knowledge';
  selIds: string[]; selEdgeIds: string[]; past: Snap[]; future: Snap[]; lastEdit: { key: string; t: number };
  saveStatus: 'saved' | 'saving'; modal: Modal; aiOpen: boolean; toast: string | null; focusId: string | null; focusTick: number;
  update: { state: string; info?: string; percent?: number };
  init(): Promise<void>; setPage(p: Page): void; setQuery(q: string): void; setTab(t: State['tab']): void; setModal(m: Modal): void; setAi(o: boolean): void; notify(t: string): void;
  openMap(id: string): void; select(id: string | null, focus?: boolean): void;
  onNodesChange(c: NodeChange<FlowNode>[]): void; onEdgesChange(c: EdgeChange[]): void; onConnect(c: Connection): void; onReconnect(old: FlowEdge, c: Connection): void; onDragStart(): void;
  updateNode(id: string, patch: Partial<StepData>, key?: string): void; updateEdge(id: string, patch: Partial<FlowEdge>): void;
  insertNode(kind: NodeKind, afterId?: string): void; deleteNodes(ids: string[]): void; deleteEdges(ids: string[]): void; duplicateNode(id: string): void; toggleDone(id: string): void; relayout(): void;
  undo(): void; redo(): void; saveVersion(label: string, force?: boolean): boolean; restoreVersion(id: string): void; deleteVersion(id: string): void;
  applyOps(ops: Op[]): string[];
  newMap(kind: 'workflow' | 'project', name?: string): void; duplicateMap(id: string): void; deleteMap(id: string): void; updateMap(id: string, p: Partial<MapDoc>): void; favMap(id: string): void;
  assemble(name: string, wfIds: string[], kIds: string[]): void; insertWorkflow(wfId: string): void;
  saveKnowledge(k: Knowledge): void; deleteKnowledge(id: string): void; favKnowledge(id: string): void; linkKnowledge(nodeId: string, kid: string, on: boolean): void;
  capture(a: Analysis, o: { knowledge: boolean; map: 'none' | 'workflow' | 'project' | 'append'; source?: string }): void;
  resetWorkspace(): void; loadSample(): void;
  setSettings(p: Partial<Settings>): void; importWorkspace(ws: Workspace): void; log(text: string, color?: string): void;
}

export const useStore = create<State>((set, get) => {
  const activeId = () => get().ws.activeMapId;
  const getMap = () => get().ws.maps.find((m) => m.id === activeId()) || null;
  const patchWs = (f: (ws: Workspace) => Workspace) => set((s) => ({ ws: f(s.ws) }));
  const patchMap = (id: string, f: (m: MapDoc) => MapDoc, touch = true) => patchWs((ws) => ({ ...ws, maps: ws.maps.map((m) => (m.id === id ? { ...f(m), updatedAt: touch ? now() : m.updatedAt } : m)) }));
  const setGraph = (nodes: FlowNode[], edges: FlowEdge[], touch = true) => { const id = activeId(); if (id) patchMap(id, (m) => ({ ...m, nodes, edges }), touch); };
  const pushHistory = () => { const m = getMap(); if (!m) return; set((s) => ({ past: [...s.past.slice(-99), { mapId: m.id, nodes: m.nodes, edges: m.edges }], future: [] })); };
  const addLog = (text: string, color = '#3b82f6') => patchWs((ws) => ({ ...ws, activity: [{ id: uid(), text, at: now(), color } as Activity, ...ws.activity].slice(0, 60) }));
  const makeNode = (kind: NodeKind, title: string, extra: Partial<StepData> = {}): FlowNode => ({ id: uid(), type: 'devmap', position: { x: 0, y: 0 }, data: { ...blankStep(kind, title), ...extra } });
  const defaultTitle: Record<NodeKind, string> = { start: 'Start', end: 'Finish', step: 'New step', decision: 'Decision?', note: 'Note' };

  return {
    locked: false, setLocked: (locked) => set({ locked }),
    confirmReq: null, ask: (r) => set({ confirmReq: r }), closeConfirm: () => set({ confirmReq: null }),
    ws: seedWorkspace(), loaded: false, page: 'dashboard', query: '', tab: 'map', selIds: [], selEdgeIds: [], past: [], future: [], lastEdit: { key: '', t: 0 },
    saveStatus: 'saved', modal: null, aiOpen: false, toast: null, focusId: null, focusTick: 0, update: { state: 'idle' },

    async init() {
      const saved = await api.load();
      const ws = saved && saved.schema === 1 ? saved : seedWorkspace();
      ws.settings = { ...seedWorkspace().settings, ...ws.settings };
      if (!ws.maps.find((m) => m.id === ws.activeMapId)) ws.activeMapId = ws.maps.find((m) => m.kind === 'project')?.id ?? ws.maps[0]?.id ?? null;
      set({ ws, loaded: true });
      api.update.onStatus((u) => set({ update: u }));
    },
    setPage: (page) => set({ page }), setQuery: (query) => set({ query }), setTab: (tab) => set({ tab }), setModal: (modal) => set({ modal }), setAi: (aiOpen) => set({ aiOpen }),
    notify(t) { set({ toast: t }); setTimeout(() => get().toast === t && set({ toast: null }), 3200); },
    log: (t, c) => addLog(t, c),
    openMap(id) { patchWs((ws) => ({ ...ws, activeMapId: id })); set({ page: 'dashboard', past: [], future: [], selIds: [], selEdgeIds: [], tab: 'map' }); },
    select(id, focus) { set({ selIds: id ? [id] : [], selEdgeIds: [], focusId: focus ? id : get().focusId, focusTick: focus ? get().focusTick + 1 : get().focusTick }); },

    onNodesChange(changes) {
      const m = getMap(); if (!m) return;
      const sel = changes.filter((c) => c.type === 'select') as Extract<NodeChange<FlowNode>, { type: 'select' }>[];
      if (sel.length) { const ids = new Set(get().selIds); sel.forEach((c) => (c.selected ? ids.add(c.id) : ids.delete(c.id))); set({ selIds: [...ids] }); }
      const rest = changes.filter((c) => c.type !== 'select' && c.type !== 'remove');
      if (!rest.length) return;
      const dragEnd = rest.some((c) => c.type === 'position' && c.dragging === false);
      setGraph(applyNodeChanges(rest, m.nodes), m.edges, dragEnd);
    },
    onEdgesChange(changes) {
      const m = getMap(); if (!m) return;
      const sel = changes.filter((c) => c.type === 'select') as Extract<EdgeChange, { type: 'select' }>[];
      if (sel.length) { const ids = new Set(get().selEdgeIds); sel.forEach((c) => (c.selected ? ids.add(c.id) : ids.delete(c.id))); set({ selEdgeIds: [...ids] }); }
    },
    onDragStart() { pushHistory(); },
    onConnect(c) {
      const m = getMap(); if (!m || !c.source || !c.target || c.source === c.target) return;
      if (m.edges.some((e) => e.source === c.source && e.target === c.target && e.sourceHandle === c.sourceHandle)) return;
      pushHistory();
      const src = m.nodes.find((n) => n.id === c.source);
      const label = src?.data.kind === 'decision' ? (c.sourceHandle === 'r' ? 'Yes' : c.sourceHandle === 'l' ? 'No' : undefined) : undefined;
      setGraph(m.nodes, [...m.edges, { id: uid(), source: c.source, target: c.target, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle, label }]);
    },
    onReconnect(old, c) { const m = getMap(); if (!m) return; pushHistory(); setGraph(m.nodes, reconnectEdge(old, c, m.edges)); },

    updateNode(id, patch, key) {
      const m = getMap(); if (!m) return;
      const { lastEdit } = get(); const co = key && lastEdit.key === key && Date.now() - lastEdit.t < 1500;
      if (!co) pushHistory(); set({ lastEdit: { key: key || '', t: Date.now() } });
      setGraph(m.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)), m.edges);
    },
    updateEdge(id, patch) { const m = getMap(); if (!m) return; pushHistory(); setGraph(m.nodes, m.edges.map((e) => (e.id === id ? { ...e, ...patch } : e))); },
    insertNode(kind, afterId) {
      const m = getMap(); if (!m) return; pushHistory();
      const n = makeNode(kind, defaultTitle[kind]);
      let after = afterId;
      if (!after && kind !== 'note') { const end = m.nodes.find((x) => x.data.kind === 'end'); const inc = end && m.edges.find((e) => e.target === end.id); after = inc?.source; }
      let g;
      if (after && kind !== 'note') g = graphInsert(m.nodes, m.edges, n, { afterId: after });
      else { const maxY = Math.max(0, ...m.nodes.map((x) => x.position.y)); n.position = { x: m.nodes[0]?.position.x ?? 0, y: maxY + 120 }; g = { nodes: [...m.nodes, n], edges: m.edges }; }
      setGraph(g.nodes, g.edges); get().select(n.id, true);
    },
    deleteNodes(ids) { const m = getMap(); if (!m || !ids.length) return; pushHistory(); const g = graphDelete(m.nodes, m.edges, ids); setGraph(g.nodes, g.edges); set({ selIds: [] }); },
    deleteEdges(ids) { const m = getMap(); if (!m) return; pushHistory(); setGraph(m.nodes, m.edges.filter((e) => !ids.includes(e.id))); set({ selEdgeIds: [] }); },
    duplicateNode(id) {
      const m = getMap(); const n = m?.nodes.find((x) => x.id === id); if (!m || !n) return; pushHistory();
      const c: FlowNode = { ...clone(n), id: uid(), selected: false, position: { x: n.position.x + 50, y: n.position.y + 50 }, data: { ...clone(n.data), done: false, title: n.data.title } };
      setGraph([...m.nodes, c], m.edges); get().select(c.id, true);
    },
    toggleDone(id) { const m = getMap(); const n = m?.nodes.find((x) => x.id === id); if (!n) return; get().updateNode(id, { done: !n.data.done }); addLog(`${n.data.done ? 'Reopened' : 'Completed'}: ${n.data.title}`, n.data.done ? '#f59e0b' : '#22c55e'); },
    relayout() { const m = getMap(); if (!m) return; pushHistory(); setGraph(autoLayout(m.nodes, m.edges), m.edges); set({ focusTick: get().focusTick + 1, focusId: null }); },

    undo() {
      const { past, future } = get(); const m = getMap(); const snap = past[past.length - 1]; if (!m || !snap || snap.mapId !== m.id) return;
      set({ past: past.slice(0, -1), future: [...future, { mapId: m.id, nodes: m.nodes, edges: m.edges }] }); setGraph(snap.nodes, snap.edges);
    },
    redo() {
      const { past, future } = get(); const m = getMap(); const snap = future[future.length - 1]; if (!m || !snap || snap.mapId !== m.id) return;
      set({ future: future.slice(0, -1), past: [...past, { mapId: m.id, nodes: m.nodes, edges: m.edges }] }); setGraph(snap.nodes, snap.edges);
    },
    saveVersion(label, force) {
      const m = getMap(); if (!m) return false;
      if (!force && m.versions[0] && sameGraph(m.versions[0], m)) return false;
      patchMap(m.id, (x) => ({ ...x, versions: [{ id: uid(), at: now(), label, nodes: clone(x.nodes), edges: clone(x.edges) }, ...x.versions].slice(0, 40) }), false);
      return true;
    },
    restoreVersion(id) {
      const m = getMap(); const v = m?.versions.find((x) => x.id === id); if (!m || !v) return;
      get().saveVersion('Before restore', true); pushHistory(); setGraph(clone(v.nodes), clone(v.edges)); set({ selIds: [] });
      addLog(`Restored version of ${m.name}`, '#f59e0b'); get().notify('Version restored');
    },
    deleteVersion(id) { const m = getMap(); if (m) patchMap(m.id, (x) => ({ ...x, versions: x.versions.filter((v) => v.id !== id) }), false); },

    applyOps(ops) {
      const m = getMap(); const log: string[] = []; if (!m || !ops.length) return log;
      get().saveVersion('Before AI edit'); pushHistory();
      let nodes = m.nodes; let edges = m.edges;
      for (const op of ops) {
        try {
          if (op.op === 'add') {
            const kind = (['step', 'decision', 'note'].includes(op.kind || '') ? op.kind : 'step') as NodeKind;
            const n = makeNode(kind, op.title || 'New step', { description: op.description || '', commands: op.commands || [] });
            const aft = resolve(nodes, edges, op.after); const bef = resolve(nodes, edges, op.before);
            let afterId = aft?.id;
            if (!aft && !bef) { const end = nodes.find((x) => x.data.kind === 'end'); afterId = end && edges.find((e) => e.target === end.id)?.source; }
            const g = graphInsert(nodes, edges, n, { afterId, beforeId: bef?.id }); nodes = g.nodes; edges = g.edges; log.push(`Added "${n.data.title}"`);
          } else if (op.op === 'update') {
            const t = resolve(nodes, edges, op.target); if (!t) { log.push(`Not found: ${op.target}`); continue; }
            nodes = nodes.map((n) => (n.id === t.id ? { ...n, data: { ...n.data, ...(op.title ? { title: op.title } : {}), ...(op.description ? { description: op.description } : {}), ...(op.commands ? { commands: op.commands } : {}) } } : n)); log.push(`Updated "${t.data.title}"`);
          } else if (op.op === 'delete') {
            const t = resolve(nodes, edges, op.target); if (!t) { log.push(`Not found: ${op.target}`); continue; }
            const g = graphDelete(nodes, edges, [t.id]); nodes = g.nodes; edges = g.edges; log.push(`Deleted "${t.data.title}"`);
          } else if (op.op === 'connect') {
            const a = resolve(nodes, edges, op.from); const b = resolve(nodes, edges, op.to);
            if (!a || !b) { log.push('Could not find both steps to connect'); continue; }
            edges = [...edges, { id: uid(), source: a.id, target: b.id, label: op.label }]; log.push(`Connected "${a.data.title}" → "${b.data.title}"`);
          } else if (op.op === 'done') {
            const t = resolve(nodes, edges, op.target); if (!t) { log.push(`Not found: ${op.target}`); continue; }
            nodes = nodes.map((n) => (n.id === t.id ? { ...n, data: { ...n.data, done: op.value !== false } } : n)); log.push(`${op.value === false ? 'Reopened' : 'Completed'} "${t.data.title}"`);
          }
        } catch { log.push('Skipped an invalid operation'); }
      }
      setGraph(nodes, edges); addLog(`AI edit on ${m.name}: ${log.length} change(s)`, '#a855f7'); return log;
    },

    newMap(kind, name) {
      const s = makeNode('start', 'Start'); const e = makeNode('end', 'Finish');
      const edges = [{ id: uid(), source: s.id, target: e.id }];
      const m: MapDoc = { id: uid(), kind, name: name || (kind === 'project' ? 'New Project Map' : 'New Workflow'), subtitle: 'Describe this map', version: 'v1.0', tags: [], favorite: false, nodes: autoLayout([s, e], edges), edges, createdAt: now(), updatedAt: now(), versions: [] };
      patchWs((ws) => ({ ...ws, maps: [m, ...ws.maps], activeMapId: m.id })); set({ page: 'dashboard', past: [], future: [], selIds: [], tab: 'map' }); addLog(`Created ${kind}: ${m.name}`, '#3b82f6');
    },
    duplicateMap(id) {
      const m = get().ws.maps.find((x) => x.id === id); if (!m) return;
      const c: MapDoc = { ...clone(m), id: uid(), name: m.name + ' (copy)', versions: [], favorite: false, createdAt: now(), updatedAt: now() };
      patchWs((ws) => ({ ...ws, maps: [c, ...ws.maps] })); addLog(`Duplicated ${m.name}`); get().notify('Duplicated');
    },
    deleteMap(id) {
      const m = get().ws.maps.find((x) => x.id === id); if (!m) return;
      patchWs((ws) => { const maps = ws.maps.filter((x) => x.id !== id); return { ...ws, maps, activeMapId: ws.activeMapId === id ? (maps.find((x) => x.kind === 'project') || maps[0])?.id ?? null : ws.activeMapId }; });
      set({ past: [], future: [], selIds: [] }); addLog(`Deleted ${m.name}`, '#ef4444');
    },
    updateMap(id, p) { patchMap(id, (m) => ({ ...m, ...p })); },
    favMap(id) { patchMap(id, (m) => ({ ...m, favorite: !m.favorite }), false); },

    assemble(name, wfIds, kIds) {
      const { maps, knowledge } = get().ws;
      const s = makeNode('start', 'Start'); const e = makeNode('end', 'Finish');
      let nodes: FlowNode[] = [s]; let edges: FlowEdge[] = []; let tails = [s.id];
      const link = (from: string[], to: string[]) => from.forEach((f) => to.forEach((t) => edges.push({ id: uid(), source: f, target: t })));
      wfIds.forEach((id) => { const w = maps.find((x) => x.id === id); if (!w) return; const seg = segmentOf(w); if (!seg.nodes.length) return; nodes = [...nodes, ...seg.nodes]; edges = [...edges, ...seg.edges]; link(tails, seg.entries); tails = seg.exits; });
      kIds.forEach((id) => { const k = knowledge.find((x) => x.id === id); if (!k) return; const n = makeNode('step', k.title, { description: k.body.slice(0, 300), commands: k.commands, code: k.code, codeLang: k.codeLang, links: k.links, techs: k.tech, knowledgeIds: [k.id], icon: k.commands.length ? 'terminal' : 'file' }); nodes.push(n); link(tails, [n.id]); tails = [n.id]; });
      nodes.push(e); link(tails, [e.id]);
      const techs = [...new Set(nodes.flatMap((n) => n.data.techs))];
      const m: MapDoc = { id: uid(), kind: 'project', name: name || 'Assembled Project', subtitle: 'Assembled from workflows & knowledge', version: 'v1.0', tags: techs.slice(0, 5), favorite: false, nodes: autoLayout(nodes, edges), edges, createdAt: now(), updatedAt: now(), versions: [] };
      patchWs((ws) => ({ ...ws, maps: [m, ...ws.maps], activeMapId: m.id })); set({ page: 'dashboard', past: [], future: [], selIds: [], tab: 'map' }); addLog(`Assembled project: ${m.name}`, '#a855f7');
    },
    insertWorkflow(wfId) {
      const m = getMap(); const w = get().ws.maps.find((x) => x.id === wfId); if (!m || !w) return;
      get().saveVersion('Before inserting workflow'); pushHistory();
      const seg = segmentOf(w); if (!seg.nodes.length) return;
      const end = m.nodes.find((n) => n.data.kind === 'end'); let edges = m.edges; let nodes = [...m.nodes, ...seg.nodes]; edges = [...edges, ...seg.edges];
      if (end) { const inc = edges.filter((e) => e.target === end.id && !seg.nodes.some((n) => n.id === e.source)); edges = edges.filter((e) => !inc.includes(e)); inc.forEach((i) => seg.entries.forEach((t) => edges.push({ ...i, id: uid(), target: t }))); seg.exits.forEach((x) => edges.push({ id: uid(), source: x, target: end.id })); }
      setGraph(autoLayout(nodes, edges), edges); addLog(`Inserted workflow ${w.name} into ${m.name}`, '#a855f7'); get().notify('Workflow inserted');
    },

    saveKnowledge(k) { patchWs((ws) => ({ ...ws, knowledge: ws.knowledge.some((x) => x.id === k.id) ? ws.knowledge.map((x) => (x.id === k.id ? { ...k, updatedAt: now() } : x)) : [k, ...ws.knowledge] })); addLog(`Saved knowledge: ${k.title}`, '#3b82f6'); },
    deleteKnowledge(id) { patchWs((ws) => ({ ...ws, knowledge: ws.knowledge.filter((k) => k.id !== id) })); },
    favKnowledge(id) { patchWs((ws) => ({ ...ws, knowledge: ws.knowledge.map((k) => (k.id === id ? { ...k, favorite: !k.favorite } : k)) })); },
    linkKnowledge(nodeId, kid, on) { const m = getMap(); const n = m?.nodes.find((x) => x.id === nodeId); if (!n) return; get().updateNode(nodeId, { knowledgeIds: on ? [...new Set([...n.data.knowledgeIds, kid])] : n.data.knowledgeIds.filter((i) => i !== kid) }); },

    capture(a, o) {
      if (o.knowledge) { const k = toKnowledge(a, o.source); patchWs((ws) => ({ ...ws, knowledge: [k, ...ws.knowledge] })); addLog(`Added knowledge: ${k.title}`, '#3b82f6'); }
      if (o.map === 'workflow' || o.map === 'project') {
        const m = toMap(a, o.map); patchWs((ws) => ({ ...ws, maps: [m, ...ws.maps], activeMapId: m.id })); set({ page: 'dashboard', past: [], future: [], selIds: [], tab: 'map' }); addLog(`Created ${o.map}: ${m.name}`, '#22c55e');
      } else if (o.map === 'append') {
        const cur = getMap(); if (!cur) return; const tmp = toMap(a, 'workflow'); get().saveVersion('Before append'); pushHistory();
        const seg = segmentOf(tmp); const end = cur.nodes.find((n) => n.data.kind === 'end'); let edges = [...cur.edges, ...seg.edges]; const nodes = [...cur.nodes, ...seg.nodes];
        if (end) { const inc = edges.filter((e) => e.target === end.id && !seg.nodes.some((n) => n.id === e.source)); edges = edges.filter((e) => !inc.includes(e)); inc.forEach((i) => seg.entries.forEach((t) => edges.push({ ...i, id: uid(), target: t }))); seg.exits.forEach((x) => edges.push({ id: uid(), source: x, target: end.id })); }
        setGraph(autoLayout(nodes, edges), edges); set({ page: 'dashboard', tab: 'map' }); addLog(`Appended ${seg.nodes.length} step(s) to ${cur.name}`, '#22c55e');
      }
    },
    resetWorkspace() {
      const settings = get().ws.settings;
      set({ ws: { schema: 1, knowledge: [], maps: [], activity: [], settings, activeMapId: null }, past: [], future: [], selIds: [], selEdgeIds: [], page: 'dashboard', tab: 'map', modal: null });
      get().notify('All data cleared');
    },
    loadSample() {
      const { maps, knowledge } = sampleContent();
      patchWs((ws) => ({ ...ws, maps: [...maps, ...ws.maps], knowledge: [...knowledge, ...ws.knowledge], activeMapId: maps[0].id }));
      set({ page: 'dashboard', tab: 'map', past: [], future: [], selIds: [], selEdgeIds: [] }); addLog('Loaded the beginner guide', '#27e16b'); get().notify('Beginner guide added');
    },
    setSettings(p) { patchWs((ws) => ({ ...ws, settings: { ...ws.settings, ...p } })); },
    importWorkspace(ws) { if (ws && ws.schema === 1) { ws.settings = { ...seedWorkspace().settings, ...ws.settings }; set({ ws, past: [], future: [], selIds: [] }); get().notify('Workspace imported'); } else get().notify('Invalid workspace file'); },
  };
});

export const useActiveMap = () => useStore((s) => s.ws.maps.find((m) => m.id === s.ws.activeMapId) ?? null);

export function progressOf(m: MapDoc) {
  const steps = m.nodes.filter((n) => n.data.kind === 'step'); const done = steps.filter((n) => n.data.done).length;
  return { done, total: steps.length, pct: steps.length ? Math.round((done / steps.length) * 100) : 0 };
}

// ---- autosave (local-first, debounced) ----
let timer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (!s.loaded) return;
  if (s.ws.settings.theme !== prev.ws.settings.theme || !prev.loaded) document.documentElement.dataset.theme = s.ws.settings.theme;
  if (s.ws === prev.ws) return;
  if (!s.ws.settings.autosave) return;
  useStore.setState({ saveStatus: 'saving' });
  clearTimeout(timer);
  timer = setTimeout(async () => { await api.save(useStore.getState().ws); useStore.setState({ saveStatus: 'saved' }); }, 700);
});
export async function saveNow() { clearTimeout(timer); useStore.setState({ saveStatus: 'saving' }); await api.save(useStore.getState().ws); useStore.setState({ saveStatus: 'saved' }); }
