const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = !!process.env.DEVMAP_DEV;
let win = null;
const dataFile = () => path.join(app.getPath('userData'), 'devmap-workspace.json');

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1100, minHeight: 700,
    frame: false, backgroundColor: '#070b17', show: false,
    title: 'DEVMAP',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  if (isDev) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

const single = app.requestSingleInstanceLock();
if (!single) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { createWindow(); setupUpdater(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}

// ---------- storage (local-first, atomic writes + backup) ----------
ipcMain.handle('ws:load', () => {
  for (const f of [dataFile(), dataFile() + '.bak']) {
    try { if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* try backup */ }
  }
  return null;
});
ipcMain.handle('ws:save', (_e, ws) => {
  try {
    const f = dataFile(); const tmp = f + '.tmp';
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(ws));
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
    fs.renameSync(tmp, f);
    return true;
  } catch (e) { console.error('save failed', e); return false; }
});

// ---------- file import (txt, md, code, docx, pdf) ----------
ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Documents & code', extensions: ['pdf', 'docx', 'txt', 'md', 'markdown', 'json', 'yml', 'yaml', 'toml', 'env', 'sh', 'ps1', 'bat', 'js', 'jsx', 'ts', 'tsx', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'cs', 'html', 'css', 'sql'] }, { name: 'All files', extensions: ['*'] }],
  });
  if (r.canceled) return [];
  const out = [];
  for (const p of r.filePaths) {
    const name = path.basename(p); const ext = path.extname(p).toLowerCase();
    try {
      if (ext === '.pdf') {
        const { PDFParse } = require('pdf-parse');
        const parser = new PDFParse({ data: new Uint8Array(fs.readFileSync(p)) });
        const res = await parser.getText(); await parser.destroy?.();
        out.push({ name, text: res.text || '' });
      } else if (ext === '.docx') {
        const mammoth = require('mammoth');
        const res = await mammoth.extractRawText({ path: p });
        out.push({ name, text: res.value || '' });
      } else if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'].includes(ext)) {
        out.push({ name, text: `[Image: ${name}]\n(OCR is not bundled to keep DEVMAP 100% offline. Add a description or paste the text from the image.)` });
      } else {
        out.push({ name, text: fs.readFileSync(p, 'utf8') });
      }
    } catch (e) { out.push({ name, text: `[Could not read ${name}: ${e.message}]` }); }
  }
  return out;
});

// ---------- URL import (docs pages -> text with code blocks preserved) ----------
function htmlToText(html) {
  let h = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, '').replace(/<footer[\s\S]*?<\/footer>/gi, '');
  h = h.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, c) => '\n```\n' + c.replace(/<[^>]+>/g, '') + '\n```\n');
  h = h.replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, l, c) => '\n' + '#'.repeat(+l) + ' ' + c.replace(/<[^>]+>/g, '') + '\n');
  h = h.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c) => '\n- ' + c.replace(/<[^>]+>/g, ''));
  h = h.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, c) => c.replace(/<[^>]+>/g, '') + (/^https?:/.test(href) ? ` (${href})` : ''));
  h = h.replace(/<(br|\/p|\/div|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  const ent = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
  h = h.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ent[m]);
  return h.replace(/\n{3,}/g, '\n\n').trim();
}
ipcMain.handle('url:fetch', async (_e, url) => {
  try {
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'URL must start with http:// or https://' };
    const res = await fetch(url, { headers: { 'User-Agent': 'DEVMAP/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
    const html = await res.text();
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim();
    return { ok: true, text: htmlToText(html).slice(0, 60000), title };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('file:save', async (_e, name, content) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, content, 'utf8'); return true;
});
ipcMain.on('open:external', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });
ipcMain.on('open:data', () => shell.openPath(app.getPath('userData')));
ipcMain.on('win', (_e, a) => {
  if (!win) return;
  if (a === 'min') win.minimize();
  else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (a === 'close') win.close();
});
ipcMain.handle('app:version', () => app.getVersion());

// ---------- optional local AI via Ollama (no keys, no cloud) ----------
const clean = (u) => String(u || 'http://127.0.0.1:11434').replace(/\/+$/, '');
ipcMain.handle('ai:status', async (_e, url) => {
  try {
    const r = await fetch(clean(url) + '/api/tags', { signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    return { ok: true, models: (j.models || []).map((m) => m.name) };
  } catch (e) { return { ok: false, models: [], error: 'Ollama not reachable' }; }
});
ipcMain.handle('ai:generate', async (_e, o) => {
  try {
    const r = await fetch(clean(o.url) + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: o.model, stream: false, format: o.json ? 'json' : undefined, messages: [{ role: 'system', content: o.system }, { role: 'user', content: o.prompt }], options: { temperature: 0.2 } }),
      signal: AbortSignal.timeout(180000),
    });
    if (!r.ok) return { ok: false, error: 'Ollama HTTP ' + r.status };
    const j = await r.json();
    return { ok: true, text: j.message?.content || '' };
  } catch (e) { return { ok: false, error: e.message }; }
});

// ---------- auto-update (GitHub Releases, free) ----------
function setupUpdater() {
  const send = (s) => win && !win.isDestroyed() && win.webContents.send('update:status', s);
  if (!app.isPackaged) { ipcMain.handle('update:check', () => send({ state: 'dev', info: 'Updates are disabled in development.' })); ipcMain.on('update:install', () => {}); return; }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }));
  autoUpdater.on('update-available', (i) => send({ state: 'available', info: i.version }));
  autoUpdater.on('update-not-available', () => send({ state: 'latest' }));
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => send({ state: 'ready', info: i.version }));
  autoUpdater.on('error', (e) => send({ state: 'error', info: String(e && e.message || e) }));
  ipcMain.handle('update:check', () => autoUpdater.checkForUpdates().catch(() => {}));
  ipcMain.on('update:install', () => autoUpdater.quitAndInstall());
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 4000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 4 * 60 * 60 * 1000);
}
