import MiniSearch from 'minisearch';
import type { Workspace } from '../types';

export interface Hit { kind: 'knowledge' | 'workflow' | 'project' | 'step'; id: string; mapId?: string; title: string; snippet: string; tech: string[]; favorite: boolean; score: number }

export function buildIndex(ws: Workspace) {
  const docs: (Hit & { text: string; k: string })[] = [];
  ws.knowledge.forEach((k) => docs.push({ k: 'k' + k.id, kind: 'knowledge', id: k.id, title: k.title, snippet: k.body.slice(0, 140), tech: k.tech, favorite: k.favorite, score: 0, text: [k.body, k.commands.join(' '), k.code, k.tags.join(' '), k.tech.join(' ')].join(' ') }));
  ws.maps.forEach((m) => {
    const mt = [...new Set(m.nodes.flatMap((n) => n.data.techs))];
    docs.push({ k: 'm' + m.id, kind: m.kind, id: m.id, title: m.name, snippet: m.subtitle, tech: mt, favorite: m.favorite, score: 0, text: [m.subtitle, m.tags.join(' '), mt.join(' ')].join(' ') });
    m.nodes.forEach((n) => { if (n.data.kind === 'step' || n.data.kind === 'decision') docs.push({ k: 'n' + n.id + m.id, kind: 'step', id: n.id, mapId: m.id, title: n.data.title, snippet: `in ${m.name}`, tech: n.data.techs, favorite: false, score: 0, text: [n.data.description, n.data.commands.join(' '), n.data.code, n.data.instructions.join(' '), n.data.techs.join(' ')].join(' ') }); });
  });
  const ms = new MiniSearch<(typeof docs)[number]>({ idField: 'k', fields: ['title', 'text'], storeFields: ['kind', 'id', 'mapId', 'title', 'snippet', 'tech', 'favorite'], searchOptions: { boost: { title: 3 }, prefix: true, fuzzy: 0.2 } });
  ms.addAll(docs);
  return ms;
}
export function runSearch(ms: MiniSearch, q: string): Hit[] {
  if (!q.trim()) return [];
  return ms.search(q).slice(0, 60).map((r) => ({ kind: r.kind, id: r.id, mapId: r.mapId, title: r.title, snippet: r.snippet, tech: r.tech, favorite: r.favorite, score: r.score }));
}
