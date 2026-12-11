import type { FlowEdge, FlowNode, Knowledge, MapDoc, StepData, Workspace } from '../types';
import { blankStep } from './analyze';
import { now, uid } from './util';

const N = (id: string, x: number, y: number, d: Partial<StepData> & { kind: StepData['kind']; title: string }): FlowNode => ({ id, type: 'devmap', position: { x, y }, data: { ...blankStep(d.kind, d.title), ...d } });
const E = (s: string, t: string, label?: string, h?: string): FlowEdge => ({ id: uid(), source: s, target: t, label, sourceHandle: h });

export function seedWorkspace(): Workspace {
  const t = now();
  const nodes: FlowNode[] = [
    N('s', 285, 0, { kind: 'start', title: 'Start' }),
    N('a', 245, 110, { kind: 'step', title: 'Initialize Project (Next.js)', icon: 'laptop', done: true, techs: ['Next.js', 'npm'], description: 'Scaffold a new Next.js app with TypeScript and the App Router.', commands: ['npx create-next-app@latest my-app --typescript', 'cd my-app', 'npm run dev'], links: [{ label: 'Next.js Docs', url: 'https://nextjs.org/docs' }] }),
    N('b', 245, 235, { kind: 'step', title: 'Create GitHub Repository', icon: 'github', done: true, techs: ['Git', 'GitHub'], description: 'Put the project under version control and push to a new GitHub repo.', commands: ['git init', 'git add .', 'git commit -m "Initial commit"', 'gh repo create my-app --private --source=. --push'], links: [{ label: 'GitHub Docs', url: 'https://docs.github.com' }] }),
    N('c', 245, 360, { kind: 'step', title: 'Configure Supabase', icon: 'database', techs: ['Supabase'], description: 'Set up your Supabase project and add the required Edge Function to keep it active.', instructions: ['Go to https://supabase.com and create a new project.', 'Navigate to Edge Functions.', 'Create a function to ping uptime-robot:', 'Deploy the function and set up a cron job.'], code: "export async function handler(req) {\n  return new Response('OK', { status: 200 });\n}", codeLang: 'ts', commands: ['supabase functions deploy keep-alive', 'crontab -e   # Add uptime-robot schedule'], links: [{ label: 'Supabase Docs', url: 'https://supabase.com/docs' }, { label: 'Edge Functions', url: 'https://supabase.com/docs/guides/functions' }, { label: 'Uptime Robot', url: 'https://uptimerobot.com' }], knowledgeIds: ['k-supabase'] }),
    N('d', 275, 505, { kind: 'decision', title: 'Deploy?', icon: 'diamond', description: 'Deploy now, or keep developing locally first?' }),
    N('e', 20, 650, { kind: 'step', title: 'Setup Locally (Dev Mode)', icon: 'rocket', techs: ['Node.js'], description: 'Run everything locally against your Supabase project.', commands: ['npm run dev'] }),
    N('f', 520, 650, { kind: 'step', title: 'Deploy on Vercel', icon: 'cloud', techs: ['Vercel'], description: 'Import the GitHub repo into Vercel and add environment variables.', commands: ['npm i -g vercel', 'vercel link', 'vercel --prod'], links: [{ label: 'Vercel Docs', url: 'https://vercel.com/docs' }], knowledgeIds: ['k-vercel'] }),
    N('g', 285, 800, { kind: 'end', title: 'Finish' }),
  ];
  const edges = [E('s', 'a'), E('a', 'b'), E('b', 'c'), E('c', 'd'), E('d', 'f', 'Yes', 'r'), E('d', 'e', 'No', 'l'), E('e', 'g'), E('f', 'g')];
  const project: MapDoc = { id: 'p-nextjs', kind: 'project', name: 'Next.js + Supabase + Vercel', subtitle: 'Full Setup & Deployment Roadmap', version: 'v1.0', tags: ['Next.js', 'Supabase', 'Vercel'], favorite: true, nodes, edges, createdAt: t, updatedAt: t, versions: [] };

  const kn = (id: string, title: string, kind: Knowledge['kind'], tech: string[], body: string, commands: string[], links: Knowledge['links'] = []): Knowledge => ({ id, title, kind, body, commands, code: '', codeLang: '', links, tech, tags: [], favorite: false, createdAt: t, updatedAt: t });
  const knowledge = [
    kn('k-gh', 'GitHub Repository Creation', 'command', ['Git', 'GitHub'], 'Create a repo from the terminal and push your local project.', ['gh auth login', 'gh repo create my-app --private --source=. --push']),
    kn('k-supabase', 'Supabase Edge Functions', 'note', ['Supabase'], 'Create, serve and deploy Edge Functions. Use a scheduled ping to keep free projects active.', ['supabase functions new keep-alive', 'supabase functions deploy keep-alive'], [{ label: 'Docs', url: 'https://supabase.com/docs/guides/functions' }]),
    kn('k-vercel', 'Vercel Deployment Guide', 'note', ['Vercel'], 'Link the project, set env vars, deploy to production.', ['vercel link', 'vercel env add SUPABASE_URL', 'vercel --prod'], [{ label: 'Docs', url: 'https://vercel.com/docs' }]),
    kn('k-git', 'Common Git Commands', 'command', ['Git'], 'Everyday Git commands worth remembering.', ['git status', 'git log --oneline --graph', 'git switch -c feature/name', 'git stash push -m "wip"', 'git rebase -i HEAD~3', 'git reset --soft HEAD~1']),
  ];
  const wfNodes = [N('w1', 0, 0, { kind: 'start', title: 'Start' }), N('w2', 0, 110, { kind: 'step', title: 'Create branch', icon: 'git', techs: ['Git'], commands: ['git switch -c feature/name'] }), N('w3', 0, 220, { kind: 'step', title: 'Commit & push', icon: 'git', techs: ['Git'], commands: ['git add .', 'git commit -m "feat: ..."', 'git push -u origin HEAD'] }), N('w4', 0, 330, { kind: 'step', title: 'Open pull request', icon: 'github', techs: ['GitHub'], commands: ['gh pr create --fill'] }), N('w5', 0, 440, { kind: 'end', title: 'Finish' })];
  const wf: MapDoc = { id: 'w-git', kind: 'workflow', name: 'Git Feature Branch Flow', subtitle: 'Branch → commit → PR', version: 'v1.0', tags: ['Git', 'GitHub'], favorite: false, nodes: wfNodes, edges: [E('w1', 'w2'), E('w2', 'w3'), E('w3', 'w4'), E('w4', 'w5')], createdAt: t, updatedAt: t, versions: [] };
  return {
    schema: 1, knowledge, maps: [project, wf], activeMapId: project.id,
    activity: [{ id: uid(), text: 'Welcome to DEVMAP — sample project loaded', at: t, color: '#22c55e' }],
    settings: { theme: 'dark', autosave: true, useAI: false, ollamaUrl: 'http://127.0.0.1:11434', model: '' },
  };
}
