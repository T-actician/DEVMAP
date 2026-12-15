import dagre from '@dagrejs/dagre';
import type { FlowEdge, FlowNode, NodeKind } from '../types';

export const SIZE: Record<NodeKind, { w: number; h: number }> = {
  start: { w: 170, h: 52 }, end: { w: 170, h: 52 }, step: { w: 260, h: 64 }, decision: { w: 190, h: 104 }, note: { w: 220, h: 64 },
};

export function autoLayout(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  if (!nodes.length) return nodes;
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', ranksep: 56, nodesep: 70, marginx: 20, marginy: 20 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: SIZE[n.data.kind].w, height: SIZE[n.data.kind].h }));
  edges.forEach((e) => { if (g.hasNode(e.source) && g.hasNode(e.target)) g.setEdge(e.source, e.target); });
  dagre.layout(g);
  return nodes.map((n) => {
    const p = g.node(n.id); const s = SIZE[n.data.kind];
    return { ...n, position: { x: Math.round(p.x - s.w / 2), y: Math.round(p.y - s.h / 2) } };
  });
}

/** Step numbering by flow order (BFS from start nodes / roots). Only 'step' nodes are numbered. */
export function stepNumbers(nodes: FlowNode[], edges: FlowEdge[]): Record<string, number> {
  const out: Record<string, number> = {};
  const indeg = new Map<string, number>(); nodes.forEach((n) => indeg.set(n.id, 0));
  edges.forEach((e) => indeg.set(e.target, (indeg.get(e.target) || 0) + 1));
  const starts = nodes.filter((n) => n.data.kind === 'start').map((n) => n.id);
  const roots = starts.length ? starts : nodes.filter((n) => !indeg.get(n.id)).map((n) => n.id);
  const seen = new Set<string>(); const q = [...roots]; const order: string[] = [];
  while (q.length) {
    const id = q.shift()!; if (seen.has(id)) continue; seen.add(id); order.push(id);
    edges.filter((e) => e.source === id).sort((a, b) => (a.sourceHandle === 'r' ? -1 : 0) - (b.sourceHandle === 'r' ? -1 : 0)).forEach((e) => q.push(e.target));
  }
  nodes.filter((n) => !seen.has(n.id)).sort((a, b) => a.position.y - b.position.y).forEach((n) => order.push(n.id));
  let i = 0;
  order.forEach((id) => { const n = nodes.find((x) => x.id === id); if (n && n.data.kind === 'step') out[id] = ++i; });
  return out;
}
