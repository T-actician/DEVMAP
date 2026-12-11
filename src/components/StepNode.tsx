import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Check, Pencil } from 'lucide-react';
import type { StepData } from '../types';
import { NodeIcon } from './icons';
import { useStore } from '../lib/store';

type Props = NodeProps<Node<StepData & { _num?: number; _current?: boolean }, 'devmap'>>;

export default function StepNode({ id, data, selected }: Props) {
  const toggle = useStore((s) => s.toggleDone);
  const k = data.kind;
  const cls = ['dm-node', `k-${k}`, data.done ? 'is-done' : '', data._current ? 'is-current' : '', selected ? 'is-selected' : ''].join(' ');
  return (
    <div className={cls}>
      {k !== 'start' && <Handle id="t" type="target" position={Position.Top} />}
      {k === 'decision' ? (
        <>
          <div className="dm-diamond"><span>{data.title}</span></div>
          <Handle id="l" type="source" position={Position.Left} />
          <Handle id="r" type="source" position={Position.Right} />
          <Handle id="b" type="source" position={Position.Bottom} />
        </>
      ) : (
        <>
          <div className="dm-row">
            {k === 'step' && <span className="dm-num">{data._num}</span>}
            {(k === 'step' || k === 'start' || k === 'end') && <span className="dm-ico"><NodeIcon name={data.icon} size={k === 'step' ? 24 : 18} /></span>}
            <span className="dm-title">{data.title}</span>
            {k === 'step' && (
              <button className={`dm-check ${data.done ? 'on' : ''}`} title={data.done ? 'Mark as not done' : 'Mark as done'} onClick={(e) => { e.stopPropagation(); toggle(id); }}>
                {data.done ? <Check size={14} strokeWidth={3} /> : selected || data._current ? <Pencil size={13} /> : null}
              </button>
            )}
          </div>
          {k !== 'end' && <Handle id="b" type="source" position={Position.Bottom} />}
        </>
      )}
    </div>
  );
}
