# DEVMAP — Your Intelligence, Mapped.
Local-first developer knowledge & workflow mapping. 100% free & open source. No accounts, API keys or telemetry.

## Run
```powershell
npm install
npm run dev      # Electron + hot reload
npm run web      # browser-only (localStorage)
npm run dist     # Windows installer in /release
```
## Release with auto-update
```powershell
npm version patch
git push --follow-tags     # GitHub Actions builds + publishes; installed apps self-update
```
Optional local AI: install Ollama, `ollama pull qwen2.5:3b`, enable in Settings. Everything works without it.
