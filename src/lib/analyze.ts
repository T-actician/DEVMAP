import type { FlowEdge, FlowNode, Knowledge, KnowledgeKind, MapDoc, StepData, StepLink, Workspace } from '../types';
import { uid, now } from './util';
import { autoLayout } from './layout';

// ---------------- technology dictionary (offline intelligence, no AI needed) ----------------
export const TECH: Record<string, { re: RegExp; icon: string; docs?: string }> = {
  Git: { re: /\bgit\b(?!hub|lab)/i, icon: 'git', docs: 'https://git-scm.com/doc' },
  GitHub: { re: /\bgithub\b|\bgh\s(repo|pr|auth)/i, icon: 'github', docs: 'https://docs.github.com' },
  GitLab: { re: /\bgitlab\b/i, icon: 'git' },
  Supabase: { re: /\bsupabase\b/i, icon: 'database', docs: 'https://supabase.com/docs' },
  Vercel: { re: /\bvercel\b/i, icon: 'cloud', docs: 'https://vercel.com/docs' },
  Netlify: { re: /\bnetlify\b/i, icon: 'cloud', docs: 'https://docs.netlify.com' },
  'Next.js': { re: /\bnext\.?js\b|\bnpx create-next-app/i, icon: 'laptop', docs: 'https://nextjs.org/docs' },
  React: { re: /\breact\b/i, icon: 'laptop', docs: 'https://react.dev' },
  Vue: { re: /\bvue(\.?js)?\b/i, icon: 'laptop' },
  Svelte: { re: /\bsvelte(kit)?\b/i, icon: 'laptop' },
  'Node.js': { re: /\bnode(\.?js)?\b/i, icon: 'package', docs: 'https://nodejs.org/docs' },
  npm: { re: /\bnpm\b|\bnpx\b/i, icon: 'package', docs: 'https://docs.npmjs.com' },
  pnpm: { re: /\bpnpm\b/i, icon: 'package' },
  Yarn: { re: /\byarn\b/i, icon: 'package' },
  Docker: { re: /\bdocker(-compose)?\b|\bdockerfile\b/i, icon: 'box', docs: 'https://docs.docker.com' },
  Kubernetes: { re: /\bkubernetes\b|\bkubectl\b|\bk8s\b/i, icon: 'box' },
  Python: { re: /\bpython3?\b|\bpip3?\b|\bvenv\b/i, icon: 'terminal', docs: 'https://docs.python.org' },
  PostgreSQL: { re: /\bpostgres(ql)?\b|\bpsql\b/i, icon: 'database' },
  MySQL: { re: /\bmysql\b/i, icon: 'database' },
  MongoDB: { re: /\bmongo(db)?\b/i, icon: 'database' },
  Redis: { re: /\bredis\b/i, icon: 'database' },
  SQLite: { re: /\bsqlite\b/i, icon: 'database' },
  TypeScript: { re: /\btypescript\b|\btsc\b/i, icon: 'file' },
  JavaScript: { re: /\bjavascript\b/i, icon: 'file' },
  Tailwind: { re: /\btailwind(css)?\b/i, icon: 'file' },
  Prisma: { re: /\bprisma\b/i, icon: 'database' },
  Firebase: { re: /\bfirebase\b/i, icon: 'database' },
  AWS: { re: /\baws\b|\bs3 bucket\b|\blambda\b/i, icon: 'cloud' },
  Cloudflare: { re: /\bcloudflare\b|\bwrangler\b/i, icon: 'cloud' },
  Linux: { re: /\blinux\b|\bubuntu\b|\bapt(-get)?\b|\bsudo\b/i, icon: 'terminal' },
  PowerShell: { re: /\bpowershell\b|\bps1\b/i, icon: 'terminal' },
  Electron: { re: /\belectron\b/i, icon: 'laptop' },
  Vite: { re: /\bvite\b/i, icon: 'rocket' },
  Nginx: { re: /\bnginx\b/i, icon: 'server' },
  Stripe: { re: /\bstripe\b/i, icon: 'cog' },
  Ollama: { re: /\bollama\b/i, icon: 'cog' },
  CMake: { re: /\bcmake\b/i, icon: 'cog' },
  Rust: { re: /\brust(up)?\b|\bcargo\b/i, icon: 'cog' },
  Go: { re: /\bgolang\b|\bgo (build|run|mod|install)\b/i, icon: 'cog' },
  'VS Code': { re: /\bvs ?code\b|\bvisual studio code\b/i, icon: 'file' },
};

export function detectTech(text: string): string[] {
  return Object.keys(TECH).filter((k) => TECH[k].re.test(text));
}

const CMD_RE = /^(git|gh|npm|npx|pnpm|yarn|docker|docker-compose|kubectl|supabase|vercel|netlify|firebase|pip3?|python3?|node|cd|mkdir|touch|cp|mv|rm|ls|cat|curl|wget|sudo|apt(-get)?|brew|choco|winget|cargo|rustup|go|code|ssh|scp|chmod|export|set|cmake|make|dotnet|flutter|prisma|crontab|heroku|ollama|wrangler|aws|source|echo|tsc|vite|electron-builder|set-content|add-content|new-item|get-childitem|remove-item|copy-item|move-item|test-path|invoke-webrequest|write-host|start-process)\b\s*\S*/i;
// PowerShell cmdlets (Verb-Noun, case-sensitive) and cmd.exe built-ins
const CMDLET_RE = /^[A-Z][a-z]+-[A-Z][A-Za-z]+\b/;
const CMDEXE_RE = /^(md|rd|dir|del|rmdir|cls|setx|findstr|explorer|xcopy|robocopy|tasklist|taskkill|ipconfig)\b\s*\S*/i;
const STOP = new Set('the and for with that this from your into then when what have will are you can not use how its set get has was but all any our out one new add run'.split(' '));

export function isCommandLine(line: string): boolean {
  const l = line.trim().replace(/^(\$|>|PS [^>]*>|#)\s+/, '');
  if (!l || l.length > 220) return false;
  if (!CMD_RE.test(l) && !CMDLET_RE.test(l) && !CMDEXE_RE.test(l)) return false;
  const words = l.split(/\s+/);
  if (words.length >= 3 && !/[-/\\.=$|&<>:"'@~%]/.test(l) && /\b(the|your|to|a|an|of|first|time|for|in|on|it|you|is|this|that|and|then)\b/i.test(l)) return false; // plain English, not a command
  if (words.length > 3 && /[.!?]$/.test(l) && !/[\\/=-]/.test(l)) return false; // prose sentence
  if (words.length > 14 && !/--|&&|\|/.test(l)) return false;
  return true;
}
const stripPrompt = (l: string) => l.trim().replace(/^(\$|>|PS [^>]*>)\s+/, '');

export interface AStep { title: string; description: string; commands: string[]; code: string; links: StepLink[]; techs: string[]; decision: boolean; instructions: string[] }
export interface Analysis {
  title: string; kind: KnowledgeKind; techs: string[]; commands: string[]; links: StepLink[]; deps: string[]; steps: AStep[]; body: string; code: string;
}

const URL_RE = /https?:\/\/[^\s)>\]"'`]+/g;
const linkOf = (u: string): StepLink => { const url = u.replace(/[.,;:]+$/, ''); try { return { label: new URL(url).hostname.replace(/^www\./, ''), url }; } catch { return { label: url, url }; } };
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => s.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
function mkTitle(s: string): string {
  let t = clean(s).replace(/^step\s*\d+[:.)-]?\s*/i, '');
  const cut = t.search(/[:.;]\s|\s[-–—]\s/); if (cut > 8) t = t.slice(0, cut);
  if (t.length > 58) t = t.slice(0, 56).replace(/\s+\S*$/, '') + '…';
  return sentence(t);
}

export function analyzeText(raw: string, hint?: string): Analysis {
  const fences: string[] = [];
  let text = raw.replace(/\r/g, '').replace(/```[\w+-]*\n([\s\S]*?)```/g, (_m, c) => { fences.push(c.trim()); return `\n§CODE${fences.length - 1}§\n`; });
  const lines = text.split('\n');
  const itemRe = /^\s*(?:\d+[.)]|[-*•]|step\s*\d+\s*[:.)-]?)\s+(.*\S)\s*$/i;
  const headRe = /^\s{0,3}#{1,4}\s+(.*\S)\s*$/;
  type Raw = { head: string; body: string[]; sub: string[] };
  const items: Raw[] = [];
  let cur: Raw | null = null; let docTitle = '';
  const startsList = lines.filter((l) => itemRe.test(l) && !/^\s{2,}/.test(l)).length;
  const headings = lines.filter((l) => headRe.test(l)).length;
  const structured = startsList >= 2 || headings >= 2;
  if (structured) {
    for (const l of lines) {
      const h = l.match(headRe);
      if (h && headings >= 2 && !docTitle && /^\s{0,3}#\s/.test(l) && !items.length) { docTitle = clean(h[1]); continue; }
      const m = h && headings >= 2 ? h : (/^\s{0,1}\S/.test(l) || /^\s{0,3}(?:\d+[.)]|[-*•])\s/.test(l)) ? l.match(itemRe) : null;
      const sub = !m && l.match(/^\s{2,}(?:[-*•]|\d+[.)])\s+(.*\S)/);
      if (m) { cur = { head: m[1], body: [], sub: [] }; items.push(cur); }
      else if (sub && cur) cur.sub.push(sub[1]);
      else if (l.trim()) { if (cur) cur.body.push(l.trim()); else if (!docTitle && l.trim().length < 80) docTitle = clean(l); }
    }
  } else {
    const nonEmpty = lines.filter((l) => l.trim());
    const allCmd = nonEmpty.length > 0 && nonEmpty.every((l) => isCommandLine(l) || /^§CODE\d+§$/.test(l.trim()) || /^#\s/.test(l.trim()));
    if (allCmd) {
      nonEmpty.forEach((l) => { if (isCommandLine(l)) items.push({ head: 'Run: ' + stripPrompt(l).slice(0, 48), body: [l], sub: [] }); else if (/^§CODE/.test(l.trim())) items.push({ head: 'Apply code snippet', body: [l.trim()], sub: [] }); });
    } else {
      const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      if (paras.length >= 2) paras.forEach((p) => { const ls = p.split('\n'); items.push({ head: ls[0], body: ls.slice(1), sub: [] }); });
      else if (paras.length === 1) {
        const ls = paras[0].split('\n');
        const sents = paras[0].split(/(?<=[.!?])\s+(?=[A-Z])/).filter((s) => s.length > 3);
        if (ls.length > 2 && ls.every((x) => isCommandLine(x))) ls.forEach((x) => items.push({ head: 'Run: ' + stripPrompt(x).slice(0, 48), body: [x], sub: [] }));
        else if (sents.length >= 2 && !isCommandLine(ls[0])) sents.forEach((s) => items.push({ head: s, body: [], sub: [] }));
        else items.push({ head: ls[0], body: ls.slice(1), sub: [] });
      }
    }
  }

  const steps: AStep[] = items.map((it) => {
    const blob = [it.head, ...it.body, ...it.sub].join('\n');
    const cmds: string[] = []; const codes: string[] = []; const prose: string[] = [];
    [it.head, ...it.body].forEach((l) => {
      const f = l.trim().match(/^§CODE(\d+)§$/);
      if (f) { const c = fences[+f[1]]; const cl = c.split('\n').filter(Boolean); if (cl.length && cl.every(isCommandLine)) cl.forEach((x) => cmds.push(stripPrompt(x))); else codes.push(c); }
      else if (isCommandLine(l)) cmds.push(stripPrompt(l));
      else prose.push(l.trim());
    });
    const tail = it.head.match(/:\s+(\S.*)$/); if (tail && isCommandLine(tail[1]) && !isCommandLine(it.head)) cmds.unshift(stripPrompt(tail[1]));
    (blob.match(/`([^`\n]{3,120})`/g) || []).forEach((m) => { const c = m.slice(1, -1); if (isCommandLine(c) && !cmds.includes(c)) cmds.push(c); });
    const head = isCommandLine(it.head) || /^§CODE/.test(it.head.trim()) ? it.head : it.head;
    const headIsCmd = isCommandLine(head);
    const title = headIsCmd ? 'Run: ' + stripPrompt(head).slice(0, 48) : /^§CODE/.test(head.trim()) ? 'Apply code snippet' : mkTitle(head);
    const links = (blob.match(URL_RE) || []).map(linkOf);
    const techs = detectTech(blob);
    const decision = /^\s*(if|check (if|whether)|decide|should (i|we)|is |are |does |do )/i.test(clean(head)) || /\?\s*$/.test(clean(head));
    const desc = prose.filter((p) => p !== it.head).join(' ');
    return { title: title || 'Step', description: headIsCmd ? '' : (clean(head).length > title.length + 3 && !title.endsWith('…') ? clean(head) : (title.endsWith('…') ? clean(head) : '')) + (desc ? (clean(head) ? ' ' : '') + desc : ''), commands: [...new Set(cmds)], code: codes.join('\n\n'), links, techs, decision, instructions: it.sub.map(clean) };
  }).filter((s) => s.title.trim());

  const allCmds = [...new Set(steps.flatMap((s) => s.commands))];
  const links = [...new Map((raw.match(URL_RE) || []).map(linkOf).map((l) => [l.url, l])).values()];
  const techs = detectTech(raw);
  const deps: string[] = [];
  (raw.match(/(?:npm|pnpm)\s+(?:i|install|add)\s+(?:-[-\w]+\s+)*([^\n&|;]+)/gi) || []).forEach((m) => m.replace(/^(?:npm|pnpm)\s+(?:i|install|add)\s+/i, '').split(/\s+/).filter((x) => x && !x.startsWith('-')).forEach((d) => deps.push(d)));
  (raw.match(/pip3?\s+install\s+([^\n&|;]+)/gi) || []).forEach((m) => m.replace(/^pip3?\s+install\s+/i, '').split(/\s+/).filter((x) => x && !x.startsWith('-')).forEach((d) => deps.push(d)));

  let kind: KnowledgeKind = 'note';
  const cmdLines = raw.split('\n').filter(isCommandLine).length; const total = raw.split('\n').filter((l) => l.trim()).length || 1;
  if (/\b(error|exception|fix|fixed|issue|solution|troubleshoot|failed|workaround)\b/i.test(raw)) kind = 'solution';
  else if (/\.env|config|yaml|yml|toml|settings|tsconfig|package\.json|\bkey\b/i.test(raw) && cmdLines / total < 0.5) kind = 'config';
  else if (cmdLines / total >= 0.5) kind = 'command';
  else if (fences.length && cmdLines === 0) kind = 'snippet';

  const first = raw.split('\n').map((l) => l.trim()).find((l) => l && !/^```/.test(l)) || '';
  let title = hint || docTitle || (first.length <= 70 && !isCommandLine(first) ? mkTitle(first.replace(/^#+\s*/, '')) : '');
  if (!title) title = techs.length ? `${techs.slice(0, 3).join(' + ')} ${kind === 'command' ? 'commands' : 'notes'}` : 'Untitled capture';
  return { title, kind, techs, commands: allCmds, links, deps: [...new Set(deps)], steps, body: raw.trim(), code: fences.join('\n\n') };
}

// ---------------- similarity: duplicates & relations ----------------
const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9_.\-\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function similarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0;
  let i = 0; A.forEach((x) => B.has(x) && i++);
  return i / (A.size + B.size - i);
}
export interface Match { type: 'knowledge' | 'workflow' | 'project'; id: string; title: string; score: number; dup: boolean }
export function findMatches(a: Analysis, ws: Workspace): Match[] {
  const sig = a.title + ' ' + a.body;
  const out: Match[] = [];
  const techOverlap = (t: string[]) => (a.techs.length ? t.filter((x) => a.techs.includes(x)).length / Math.max(a.techs.length, t.length || 1) : 0);
  ws.knowledge.forEach((k) => {
    const sim = similarity(sig, k.title + ' ' + k.body + ' ' + k.commands.join(' '));
    const cmdSame = a.commands.length > 0 && a.commands.every((c) => k.commands.includes(c));
    const score = Math.max(sim, cmdSame ? 0.9 : 0) * 0.75 + techOverlap(k.tech) * 0.25;
    if (score > 0.22) out.push({ type: 'knowledge', id: k.id, title: k.title, score, dup: sim > 0.55 || cmdSame });
  });
  ws.maps.forEach((m) => {
    const text = m.name + ' ' + m.nodes.map((n) => n.data.title + ' ' + n.data.description + ' ' + n.data.commands.join(' ')).join(' ');
    const mt = [...new Set(m.nodes.flatMap((n) => n.data.techs))];
    const score = similarity(sig, text) * 0.75 + techOverlap(mt) * 0.25;
    if (score > 0.22) out.push({ type: m.kind, id: m.id, title: m.name, score, dup: score > 0.6 });
  });
  return out.sort((x, y) => y.score - x.score).slice(0, 6);
}

// ---------------- build objects ----------------
export const blankStep = (kind: StepData['kind'], title = 'New step'): StepData => ({ kind, title, icon: kind === 'start' ? 'play' : kind === 'end' ? 'flag' : kind === 'decision' ? 'diamond' : kind === 'note' ? 'file' : 'terminal', description: '', instructions: [], commands: [], code: '', codeLang: '', links: [], done: false, techs: [], knowledgeIds: [] });

export function iconFor(techs: string[], hasCmd: boolean): string {
  for (const t of techs) if (TECH[t]) return TECH[t].icon;
  return hasCmd ? 'terminal' : 'file';
}

export function buildGraph(a: Analysis): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const mk = (data: StepData): FlowNode => ({ id: uid(), type: 'devmap', position: { x: 0, y: 0 }, data });
  const start = mk({ ...blankStep('start', 'Start') });
  const end = mk({ ...blankStep('end', 'Finish') });
  const mid = a.steps.map((s) => mk({
    ...blankStep(s.decision ? 'decision' : 'step', s.decision ? s.title.replace(/[?]+$/, '') + '?' : s.title),
    icon: s.decision ? 'diamond' : iconFor(s.techs, s.commands.length > 0), description: s.description, instructions: s.instructions, commands: s.commands, code: s.code, links: s.links, techs: s.techs,
  }));
  const seq = [start, ...mid, end]; const edges: FlowEdge[] = [];
  const edge = (s: string, t: string, label?: string, h?: string): FlowEdge => ({ id: uid(), source: s, target: t, sourceHandle: h, label });
  seq.forEach((n, i) => {
    if (i === seq.length - 1) return;
    if (n.data.kind === 'decision') { edges.push(edge(n.id, seq[i + 1].id, 'Yes', 'r')); edges.push(edge(n.id, end.id, 'No', 'l')); }
    else edges.push(edge(n.id, seq[i + 1].id));
  });
  return { nodes: autoLayout(seq, edges), edges };
}

export function toKnowledge(a: Analysis, source?: string): Knowledge {
  return { id: uid(), title: a.title, kind: a.kind, body: a.body.slice(0, 20000), commands: a.commands, code: a.code, codeLang: '', links: a.links, tech: a.techs, tags: [], favorite: false, source, createdAt: now(), updatedAt: now() };
}

export function toMap(a: Analysis, kind: 'workflow' | 'project'): MapDoc {
  const g = buildGraph(a);
  return { id: uid(), kind, name: a.title, subtitle: a.techs.slice(0, 4).join(' · ') || 'Captured workflow', version: 'v1.0', tags: a.techs.slice(0, 4), favorite: false, nodes: g.nodes, edges: g.edges, createdAt: now(), updatedAt: now(), versions: [] };
}
