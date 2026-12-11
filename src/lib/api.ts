import type { DevmapAPI, Workspace } from '../types';
import { download } from './util';

const KEY = 'devmap-workspace';

// Desktop (Electron) uses the preload bridge; plain browser falls back to localStorage so the web build works too.
const web: DevmapAPI = {
  isDesktop: false,
  async load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Workspace | null; } catch { return null; } },
  async save(ws) { try { localStorage.setItem(KEY, JSON.stringify(ws)); return true; } catch { return false; } },
  openFiles() {
    return new Promise((resolve) => {
      const i = document.createElement('input'); i.type = 'file'; i.multiple = true;
      i.onchange = async () => resolve(await Promise.all(Array.from(i.files || []).map(async (f) => ({ name: f.name, text: await f.text() }))));
      i.click();
    });
  },
  async fetchUrl(url) {
    try { const r = await fetch(url); const t = await r.text(); return { ok: true, text: t.replace(/<[^>]+>/g, ' ').slice(0, 40000) }; }
    catch { return { ok: false, error: 'Browser blocked the request (CORS). Use the desktop app for URL import.' }; }
  },
  async saveFile(name, content) { download(name, content); return true; },
  openExternal(url) { window.open(url, '_blank', 'noopener'); },
  openDataFolder() {},
  win() {},
  ai: {
    async status(url) { try { const r = await fetch(url.replace(/\/+$/, '') + '/api/tags'); const j = await r.json(); return { ok: true, models: (j.models || []).map((m: { name: string }) => m.name) }; } catch { return { ok: false, models: [], error: 'Ollama not reachable' }; } },
    async generate(o) {
      try {
        const r = await fetch(o.url.replace(/\/+$/, '') + '/api/chat', { method: 'POST', body: JSON.stringify({ model: o.model, stream: false, format: o.json ? 'json' : undefined, messages: [{ role: 'system', content: o.system }, { role: 'user', content: o.prompt }] }) });
        const j = await r.json(); return { ok: true, text: j.message?.content || '' };
      } catch (e) { return { ok: false, error: String(e) }; }
    },
  },
  update: { async check() {}, install() {}, onStatus() {} },
  async version() { return 'web'; },
};

export const api: DevmapAPI = window.devmap ?? web;
