import { useEffect, useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { useActiveMap, useStore } from '../lib/store';
import { aiOps, parseCommand } from '../lib/aiEdit';
import { api } from '../lib/api';

export default function AIPanel() {
  const { aiOpen, setAi, ws, applyOps, setSettings } = useStore();
  const m = useActiveMap();
  const [input, setInput] = useState(''); const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ me?: string; bot?: string[] }[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; models: string[] }>({ ok: false, models: [] });
  const s = ws.settings;

  useEffect(() => { if (aiOpen) api.ai.status(s.ollamaUrl).then((r) => { setStatus(r); if (r.ok && !s.model && r.models[0]) setSettings({ model: r.models[0] }); }); }, [aiOpen]); // eslint-disable-line
  if (!aiOpen) return null;
  const aiReady = s.useAI && status.ok && !!s.model;

  const run = async () => {
    const text = input.trim(); if (!text || !m) return; setInput(''); setBusy(true);
    let ops = parseCommand(text); let note = '';
    if (!ops.length) {
      if (aiReady) { const r = await aiOps(text, m.nodes, m.edges, s); ops = r.ops; if (r.error) note = r.error; }
      else note = 'I didn’t understand that without AI. Try: “add step Run tests after Build”, “delete step Deploy”, “rename X to Y”, “mark 2 as done”, “connect A to B”. Or enable local AI (Ollama) in Settings for free-form requests.';
    }
    const res = ops.length ? applyOps(ops) : [];
    setLog((l) => [...l, { me: text, bot: res.length ? res : [note || 'No changes were made.'] }]); setBusy(false);
  };

  return (
    <aside className="ai-panel">
      <header><h3><Sparkles size={16} /> AI Assistant</h3><button className="icon-btn" onClick={() => setAi(false)}><X size={16} /></button></header>
      <div className={`ai-status ${aiReady ? 'on' : ''}`}><Bot size={14} /> {aiReady ? `Local AI: ${s.model}` : s.useAI ? (status.ok ? 'Pick a model in Settings' : 'Ollama not detected — rule-based mode') : 'Rule-based mode (AI off) — works offline'}</div>
      <div className="ai-log">
        {log.length === 0 && <p className="muted small">Describe a change to “{m?.name}”.<br /><br />Examples:<br />• add step Run tests after Initialize Project<br />• rename Configure Supabase to Set up database<br />• delete step 3 · mark 1 as done<br />• connect Setup Locally to Deploy on Vercel</p>}
        {log.map((e, i) => <div key={i}><div className="bubble me">{e.me}</div>{e.bot?.map((b, j) => <div className="bubble bot" key={j}>{b}</div>)}</div>)}
        <p className="muted small">Every AI edit saves a version first — use Undo (Ctrl+Z) to revert.</p>
      </div>
      <div className="ai-in"><input className="inp" placeholder="Describe a change…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} /><button className="btn primary" disabled={busy} onClick={run}><Send size={15} /></button></div>
    </aside>
  );
}
