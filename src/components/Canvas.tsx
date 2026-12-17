import { useCallback, useEffect, useMemo } from 'react';
import { Background, BackgroundVariant, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, useViewport, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Diamond, Flag, LayoutGrid, Lock, LockOpen, MousePointer2, Play, Plus, Type } from 'lucide-react';
import StepNode from './StepNode';
import { useActiveMap, useStore } from '../lib/store';
import { SIZE, stepNumbers } from '../lib/layout';
import type { StepData } from '../types';

const nodeTypes = { devmap: StepNode };

function Inner() {
  const m = useActiveMap();
  const s = useStore();
  const rf = useReactFlow();

  const nums = useMemo(() => (m ? stepNumbers(m.nodes, m.edges) : {}), [m?.nodes, m?.edges]);
  const currentId = useMemo(() => {
    if (!m) return null;
    return Object.entries(nums).sort((a, b) => a[1] - b[1]).map(([id]) => m.nodes.find((n) => n.id === id)!).find((n) => !n.data.done)?.id ?? null;
  }, [m?.nodes, nums]);

  const nodes = useMemo(
    () => (m?.nodes ?? []).map((n) => ({ ...n, selected: s.selIds.includes(n.id), data: { ...n.data, _num: nums[n.id], _current: n.id === currentId } })) as Node<StepData>[],
    [m?.nodes, s.selIds, nums, currentId],
  );
  const edges = useMemo(
    () => (m?.edges ?? []).map((e) => ({ ...e, selected: s.selEdgeIds.includes(e.id), type: 'smoothstep', animated: false, markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 }, labelBgPadding: [8, 4] as [number, number], labelBgBorderRadius: 6 })) as Edge[],
    [m?.edges, s.selEdgeIds],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const list = m?.nodes ?? [];
      if (list.length > 9) { // long map: start where the work is, readable size
        const target = list.find((n) => n.id === currentId) ?? list[0]; const sz = SIZE[target.data.kind];
        rf.setCenter(target.position.x + sz.w / 2, target.position.y + sz.h / 2 + 130, { zoom: 0.9, duration: 350 });
      } else rf.fitView({ padding: 0.12, minZoom: 0.7, maxZoom: 1.1, duration: 350 });
    }, 80);
    return () => clearTimeout(t);
  }, [m?.id, rf]); // eslint-disable-line
  useEffect(() => {
    if (!s.focusTick) return;
    if (s.focusId) { const n = m?.nodes.find((x) => x.id === s.focusId); if (n) rf.setCenter(n.position.x + 120, n.position.y + 40, { zoom: Math.max(rf.getZoom(), 0.9), duration: 400 }); }
    else rf.fitView({ padding: 0.12, minZoom: 0.7, maxZoom: 1.1, duration: 400 });
  }, [s.focusTick]); // eslint-disable-line

  const onBeforeDelete = useCallback(async ({ nodes: ns, edges: es }: { nodes: Node[]; edges: Edge[] }) => {
    if (ns.length) s.deleteNodes(ns.map((n) => n.id)); else if (es.length) s.deleteEdges(es.map((e) => e.id));
    return false;
  }, [s.deleteNodes, s.deleteEdges]); // eslint-disable-line

  if (!m) return <div className="empty">No map selected. Create one from Quick Actions.</div>;
  const selected = s.selIds.length === 1 ? s.selIds[0] : undefined;
  const tool = (icon: React.ReactNode, title: string, fn: () => void) => <button className="tool" title={title} onClick={fn}>{icon}</button>;

  return (
    <div className={`canvas ${s.locked ? 'locked' : ''}`}>
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes}
        onNodesChange={s.onNodesChange as never} onEdgesChange={s.onEdgesChange}
        onConnect={s.onConnect} onReconnect={s.onReconnect} onNodeDragStart={s.onDragStart}
        onBeforeDelete={onBeforeDelete as never} deleteKeyCode={s.locked ? null : ['Backspace', 'Delete']}
        nodesDraggable={!s.locked} nodesConnectable={!s.locked} edgesReconnectable={!s.locked}
        onPaneClick={() => s.select(null)}
        fitView fitViewOptions={{ padding: 0.12, minZoom: 0.7, maxZoom: 1.1 }} minZoom={0.2} maxZoom={2} snapToGrid snapGrid={[10, 10]}
        proOptions={{ hideAttribution: true }} defaultEdgeOptions={{ type: 'smoothstep' }}
        selectionKeyCode="Shift" multiSelectionKeyCode={['Control', 'Meta']}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} />
      </ReactFlow>
      {s.locked && <div className="lockchip"><Lock size={12} /> Locked · drag to move around</div>}
      <div className="palette">
        <button className={`tool lock ${s.locked ? 'on' : ''}`} title={s.locked ? 'Unlock to move and connect steps' : 'Lock the map: drag freely, nothing moves'} onClick={() => s.setLocked(!s.locked)}>{s.locked ? <Lock size={18} /> : <LockOpen size={18} />}</button>
        {tool(<MousePointer2 size={18} />, 'Select / drag nodes', () => s.select(null))}
        {tool(<Plus size={18} />, 'Add step (after selected)', () => s.insertNode('step', selected))}
        {tool(<Diamond size={18} />, 'Add decision', () => s.insertNode('decision', selected))}
        {tool(<Type size={18} />, 'Add note', () => s.insertNode('note'))}
        {tool(<Play size={18} />, 'Add start', () => s.insertNode('start'))}
        {tool(<Flag size={18} />, 'Add finish', () => s.insertNode('end'))}
        {tool(<LayoutGrid size={18} />, 'Auto layout', s.relayout)}
      </div>
    </div>
  );
}

export function CanvasZoomBar() {
  const rf = useReactFlow(); const { zoom } = useViewport();
  return (
    <div className="zoombar">
      <button onClick={() => rf.zoomOut({ duration: 150 })}>−</button>
      <span>{Math.round(zoom * 100)}%</span>
      <button onClick={() => rf.zoomIn({ duration: 150 })}>+</button>
      <button onClick={() => rf.fitView({ padding: 0.12, minZoom: 0.7, maxZoom: 1.1, duration: 300 })} title="Fit view">⤢</button>
    </div>
  );
}

export default function Canvas() { return <Inner />; }
export { ReactFlowProvider };
