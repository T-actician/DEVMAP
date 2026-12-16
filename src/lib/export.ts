import type { MapDoc } from '../types';
import { stepNumbers } from './layout';
import { cmdsOf } from './cmds';

export function toMarkdown(m: MapDoc): string {
  const nums = stepNumbers(m.nodes, m.edges);
  const ordered = [...m.nodes].sort((a, b) => (nums[a.id] ?? 999) - (nums[b.id] ?? 999) || a.position.y - b.position.y);
  let out = `# ${m.name}\n\n_${m.subtitle}_  ·  ${m.version}\n\n`;
  ordered.filter((n) => n.data.kind === 'step' || n.data.kind === 'decision').forEach((n) => {
    out += `## ${nums[n.id] ? nums[n.id] + '. ' : ''}${n.data.title}${n.data.done ? ' ✅' : ''}\n\n`;
    if (n.data.description) out += n.data.description + '\n\n';
    n.data.instructions.forEach((i, k) => (out += `${k + 1}. ${i}\n`)); if (n.data.instructions.length) out += '\n';
    const cl = cmdsOf(n.data).filter((c) => c.text.trim());
    if (cl.length) out += '```bash\n' + cl.map((c) => { const tag = [c.shell === 'cmd' ? 'CMD' : c.shell === 'ps' ? 'PowerShell' : '', c.note].filter(Boolean).join(' · '); return tag ? `${c.text}   # ${tag}` : c.text; }).join('\n') + '\n```\n\n';
    if (n.data.code) out += '```' + (n.data.codeLang || '') + '\n' + n.data.code + '\n```\n\n';
    n.data.links.forEach((l) => (out += `- [${l.label}](${l.url})\n`)); if (n.data.links.length) out += '\n';
  });
  return out;
}

export function toMermaid(m: MapDoc): string {
  const esc = (s: string) => s.replace(/["\n]/g, ' ');
  let out = 'flowchart TD\n';
  m.nodes.forEach((n) => {
    const t = esc(n.data.title);
    out += n.data.kind === 'decision' ? `  ${'n' + n.id}{"${t}"}\n` : n.data.kind === 'start' || n.data.kind === 'end' ? `  ${'n' + n.id}(["${t}"])\n` : `  ${'n' + n.id}["${t}"]\n`;
  });
  m.edges.forEach((e) => (out += `  n${e.source} -->${e.label ? `|${esc(String(e.label))}|` : ''} n${e.target}\n`));
  return out;
}
