# Tim'Radio — Personal AI Radio Station

## Project Overview
Tim'Radio is a personal AI-powered radio station that curates music based on user taste, time of day, weather, and mood. It features an AI DJ that tells stories about songs, TTS voice broadcasts, and a starfield particle visualizer UI.

## Architecture
- **Main Server**: Node.js Express + WebSocket (port 3000)
- **NCM Server**: Separate Node.js service for NetEase Cloud Music API (port 3001)
- **Frontend**: Vanilla HTML/CSS/JS PWA (no framework), served from `/pwa/`
- **Auto-start**: macOS launchd (LaunchAgents) for both services

## Key Directory Structure
```
tim-radio/
  server.js          — Main Express server + WebSocket
  start.sh           — Quick start script (both servers)
  start-server.sh    — Shell wrapper (sources proxy env)
  pwa/
    index.html       — Frontend with Canvas starfield + particle fireworks
    style.css        — Deep blue/ice-blue theme (Playfair Display + DM Sans)
    app.js           — All frontend logic: Canvas renderer, audio, WS, TTS, queue
    sw.js            — Service worker (caching disabled)
  src/
    router.js        — API routes (/chat, /recommend, /search, /stream, /weather, /library)
    claude.js        — Deepseek AI DJ (think + recommend functions)
    tts.js           — Fish Audio TTS with undici ProxyAgent
    weather.js       — OpenWeather API integration
    ncm.js           — NetEase Cloud Music client
    state.js         — SQLite DB (better-sqlite3) for plays, messages, prefs, library
  ncm-server/
    app.js           — NCM API server with QR login, stream proxy, NeteaseCloudMusicApi package
    request.js       — weapi crypto + cookie persistence
  user/
    taste.md         — User music preferences and favorite artists
    routines.md      — Daily routines
    mood-rules.md    — Mood-based music rules
  cache/tts/         — MD5-hashed TTS audio cache
  .env               — All API keys and config (not committed)
```

## API Keys & Services
- **Deepseek** (AI DJ brain): `DEEPSEEK_API_KEY` in .env
- **Fish Audio** (TTS voice): `FISH_AUDIO_API_KEY` + `FISH_AUDIO_VOICE_ID` in .env
- **OpenWeather**: `OPENWEATHER_API_KEY` in .env
- **NetEase Cloud Music**: QR login, cookie saved to `.ncm_cookie`

## Critical Technical Details

### Proxy (China users)
If behind a firewall, external API calls (Deepseek, Fish Audio, OpenWeather) need a proxy.
- **Deepseek/OpenWeather**: Use `https-proxy-agent` with axios
- **Fish Audio TTS**: Use `undici` ProxyAgent (axios proxy doesn't work for Fish Audio)
- Configure proxy in `start-server.sh` or set `HTTP_PROXY`/`HTTPS_PROXY` env vars

### Chrome Autoplay Policy
- First page load: TTS and music cannot auto-play without user gesture
- Solution: Save `pendingTTSUrl` on first recommend, play it when user clicks Play button
- After first interaction, `userHasInteracted = true` enables all auto-play
- TTS uses separate `new Audio()` object; music uses main `<audio>` element

### Music Streaming
- Songs stream through: Browser → main server `/api/stream/:id` → NCM server `/stream/:id` → NetEase CDN
- NCM server uses `NeteaseCloudMusicApi` npm package
- VIP detection: NCM server sets `X-NCM-Trial: 1` header on trial songs
- Cookie expiry = 30s trial fragments; re-login at `http://localhost:3001/qr-login`

### Auto-Recommend System
- On page load: auto-request first batch of 10 songs after 1.5s
- When queue has ≤2 songs remaining: auto-request next batch
- Each batch: Deepseek generates 10 songs + DJ story
- DJ prompt includes: user taste, time of day, weather, recently played (avoid repeats)

### Canvas Visualizer
- Full-page Canvas: starfield (140 stars) + firework particles (200) + nebula blobs
- Energy driven by Web Audio API `AnalyserNode` (real music frequency data, not simulated beat)
- Connected via `createMediaElementSource(audio)` on first play

## Common Operations
```bash
# Quick start
./start.sh

# Or start individually
node ncm-server/app.js &
node server.js

# Check NCM login status
curl -s http://localhost:3001/cookie-status

# Re-login NCM (when cookie expires)
# Open http://localhost:3001/qr-login in browser

# Test recommend API
curl -s -X POST http://localhost:3000/api/recommend | python3 -m json.tool
```
