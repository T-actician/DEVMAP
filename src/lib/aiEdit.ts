import type { Analysis } from './analyze';
import { analyzeText } from './analyze';
import { api } from './api';
import type { FlowNode, FlowEdge, NodeKind, Settings } from '../types';

export interface Op { op: 'add' | 'update' | 'delete' | 'connect' | 'done'; title?: string; description?: string; commands?: string[]; kind?: NodeKind; after?: string; before?: string; target?: string; from?: string; to?: string; label?: string; value?: boolean }

const q = (s: string) => s.replace(/^["'“”]+|["'“”]+$/g, '').trim();

/** Works with NO AI: understands common edit phrases. */
export function parseCommand(input: string): Op[] {
  const t = input.trim(); let m: RegExpMatchArray | null;
  if ((m = t.match(/^(?:add|insert|create)\s+(?:a\s+|an\s+|new\s+)?(step|decision|note)?\s*(?:called|named|:)?\s*(.+?)\s+(after|before)\s+(.+)$/i)))
    return [{ op: 'add', kind: (m[1]?.toLowerCase() as NodeKind) || 'step', title: q(m[2]), [m[3].toLowerCase() === 'after' ? 'after' : 'before']: q(m[4]) } as Op];
  if ((m = t.match(/^(?:add|insert|create)\s+(?:a\s+|an\s+|new\s+)?(step|decision|note)?\s*(?:called|named|:)?\s*(.+)$/i)))
    return [{ op: 'add', kind: (m[1]?.toLowerCase() as NodeKind) || 'step', title: q(m[2]) }];
  if ((m = t.match(/^(?:delete|remove)\s+(?:the\s+)?(?:step\s+)?(.+)$/i))) return [{ op: 'delete', target: q(m[1]) }];
  if ((m = t.match(/^rename\s+(?:step\s+)?(.+?)\s+(?:to|as)\s+(.+)$/i))) return [{ op: 'update', target: q(m[1]), title: q(m[2]) }];
  if ((m = t.match(/^(?:mark|set)\s+(?:step\s+)?(.+?)\s+(?:as\s+)?(done|complete|completed|finished|not done|incomplete|undone)$/i))) return [{ op: 'done', target: q(m[1]), value: !/not|incomplete|undone/i.test(m[2]) }];
  if ((m = t.match(/^connect\s+(?:step\s+)?(.+?)\s+to\s+(.+)$/i))) return [{ op: 'connect', from: q(m[1]), to: q(m[2]) }];
  return [];
}

const SYS = `You edit a developer workflow diagram. Reply with ONLY JSON: {"ops":[...]}.
Each op is one of:
{"op":"add","title":"...","description":"...","commands":["..."],"kind":"step|decision|note","after":"<existing step title or number>"}
{"op":"update","target":"<step title or number>","title":"...","description":"...","commands":["..."]}
{"op":"delete","target":"<step title or number>"}
{"op":"connect","from":"<step>","to":"<step>","label":"optional"}
{"op":"done","target":"<step>","value":true}
Use the exact existing step titles. Keep commands real and minimal.`;

export async function aiOps(instruction: string, nodes: FlowNode[], edges: FlowEdge[], s: Settings): Promise<{ ops: Op[]; error?: string }> {
  const list = nodes.map((n) => `- ${n.data.title} [${n.data.kind}]${n.data.commands.length ? ' cmds: ' + n.data.commands.join(' ; ') : ''}`).join('\n');
  const flow = edges.map((e) => `${nodes.find((n) => n.id === e.source)?.data.title} -> ${nodes.find((n) => n.id === e.target)?.data.title}${e.label ? ` (${e.label})` : ''}`).join('\n');
  const r = await api.ai.generate({ url: s.ollamaUrl, model: s.model, system: SYS, prompt: `Steps:\n${list}\n\nFlow:\n${flow}\n\nRequest: ${instruction}`, json: true });
  if (!r.ok) return { ops: [], error: r.error };
  try { const j = JSON.parse(r.text || '{}'); return { ops: Array.isArray(j.ops) ? j.ops : [] }; } catch { return { ops: [], error: 'The model returned invalid JSON. Try rephrasing.' }; }
}

const ASYS = `Convert developer notes into a workflow. Reply with ONLY JSON:
{"title":"...","kind":"command|note|config|solution|snippet","techs":["Git"],"steps":[{"title":"short imperative title","description":"one sentence","commands":["exact command"],"links":["https://..."],"decision":false}]}
Keep steps in logical order. Mark a step decision=true only if it is a yes/no branch.`;

export async function aiAnalyze(text: string, s: Settings): Promise<Analysis | null> {
  const base = analyzeText(text);
  const r = await api.ai.generate({ url: s.ollamaUrl, model: s.model, system: ASYS, prompt: text.slice(0, 12000), json: true });
  if (!r.ok || !r.text) return null;
  try {
    const j = JSON.parse(r.text);
    if (!Array.isArray(j.steps) || !j.steps.length) return null;
    return {
      ...base, title: j.title || base.title, kind: j.kind || base.kind, techs: [...new Set([...(j.techs || []), ...base.techs])],
      steps: j.steps.map((st: { title?: string; description?: string; commands?: string[]; links?: string[]; decision?: boolean }) => ({
        title: String(st.title || 'Step').slice(0, 70), description: st.description || '', commands: (st.commands || []).map(String), code: '', decision: !!st.decision, instructions: [], techs: [],
        links: (st.links || []).map((u) => { try { return { label: new URL(u).hostname.replace(/^www\./, ''), url: u }; } catch { return { label: u, url: u }; } }),
      })),
    };
  } catch { return null; }
}
