# Tender Night Radio · Signal 2.0

[中文](README.md) · [English](README.en.md)

> Your own private AI radio station. FM 108.0, broadcasting around the clock.

**Tender Night Radio** is a personal music radio station hosted by an AI DJ: it reads your routine, local weather, and music library to pick tracks, write and voice interstitials, tell the stories behind songs, and log every broadcast into a browsable program guide.

**Signal 2.0** is a full redesign: the project was renamed to **Tender Night Radio**, shifting from a starfield-and-cards layout to a tactile **broadcast console** with album art, listening history, lyrics, search, conversational requests, and a dedicated mobile layout. It also fixes streaming reliability, duplicate recommendations, and missing cover art.

![Now Playing](docs/screenshots/now-desktop.jpg)

---

## What's New in Signal 2.0

- **Brand & Entry**: Officially renamed **Tender Night Radio**; AI chat entry unified as **TALK TO DJ**.
- **Broadcast Console**: Weather gauge, current record, program schedule, spectrum/VU meter, queue, recent plays, and AI chat unified on one screen.
- **Working Controls**: Volume slider with mute and persistence, AI voiceover toggle synced with settings, and `Shuffle More` to append fresh tracks.
- **Conversational AI DJ**: Ask for an artist or mood and the DJ queues the track next with a short reply.
- **Dedicated Mobile Layout**: Compact top weather bar, prioritized AI section, vertical stack, persistent bottom deck, and 5 navigation tabs.
- **macOS Desktop App**: Native Swift + WKWebView shell (universal `arm64 + x86_64`) with menu bar, About window, and offline launcher page.
- **Core Fixes**: `song_url` fallback + HTTP `Range` passthrough for streaming; scored `resolveNames` matching to eliminate empty/duplicate recommendations; batched cover art caching with initial-letter fallback.

### Screenshots

| Desktop | Mobile |
| --- | --- |
| ![Queue](docs/screenshots/queue-desktop.jpg) | ![Now mobile](docs/screenshots/now-mobile.jpg) |
| ![Library](docs/screenshots/library-desktop.jpg) | ![Queue mobile](docs/screenshots/queue-mobile.jpg) |
| ![Log](docs/screenshots/log-desktop.jpg) | ![Library mobile](docs/screenshots/library-mobile.jpg) |
| ![Settings](docs/screenshots/settings-desktop.jpg) | ![Settings mobile](docs/screenshots/settings-mobile.jpg) |

Lyrics view:

![Lyrics](docs/screenshots/lyrics.jpg)

---

## Before & After

| Dimension | Before | Signal 2.0 |
| --- | --- | --- |
| Visuals | Dark blue starfield, particles, centered card | Near-black console, amber signal lamps, Swiss grid, real album art |
| Navigation | 3 tabs (player / queue / profile) | 5 views (Now / Queue / Library / Log / Settings) with `#/queue` deep links |
| Playback | Play button + progress | Album deck, tuning scale, live VU, volume, AI voice toggle, mini player |
| Library | None | 2,000+ local tracks with search, stats, artist tags & instant play |
| Lyrics | None | Fullscreen LRC lyrics view with line-by-line highlighting |
| Streaming | VIP 30s truncation / playback failures | `song_url` fallback + `Range` passthrough + clear VIP preview notice |
| Recommendations | Occasional empty/duplicate sets | Unified server-side `resolveNames` scoring, deduplication & local fallback |

---

## Quick Start

Requirements: **Node.js 20+**, `npm`, a NetEase Cloud Music account (QR login), and optional API keys for DeepSeek, Fish Audio, and OpenWeather (the app degrades gracefully when omitted).

```bash
git clone https://github.com/TimCheung-jx/tim-radio.git
cd tim-radio

# 1) Main server dependencies
npm install

# 2) NetEase Cloud Music proxy dependencies
cd ncm-server && npm install && cd ..

# 3) Configure environment
cp .env.example .env
# Edit .env with DEEPSEEK_API_KEY / FISH_AUDIO_* / OPENWEATHER_* etc.

# 4) Start NCM API proxy (terminal 1)
cd ncm-server && node app.js
# Visit http://localhost:3001/qr-login to scan and sign in

# 5) Start the radio server (terminal 2)
PORT=3002 node server.js
# Open http://localhost:3002
```

Or use the npm scripts:

```bash
npm run start:ncm   # terminal 1
npm start           # terminal 2 (default port 3000; override with PORT)
```

> Your NetEase session cookie is saved locally in `.ncm_cookie`. Re-scan the QR code if VIP tracks revert to 30-second previews.

---

## Architecture

```text
Browser (PWA, vanilla JS)
   │  fetch /api/*        │  WebSocket
   ▼                      ▼
server.js  Express + ws  ── src/router.js
   │                         ├─ claude.js     DeepSeek: recommendations / chat / DJ scripts
   │                         ├─ tts.js        Fish Audio TTS with disk cache
   │                         ├─ weather.js    OpenWeather
   │                         ├─ ncm.js        NetEase Cloud Music client
   │                         ├─ covers.js     Batch cover / metadata cache
   │                         └─ state.js      better-sqlite3: playback, messages, preferences
   ▼
ncm-server/app.js  (NeteaseCloudMusicApi proxy + QR login + audio stream proxy)
   ▼
NetEase CDN
```

### Key API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/now` | Now playing, schedule, weather, library stats |
| POST | `/api/recommend` | Generate curated tracks + DJ copy |
| POST | `/api/chat` | Conversational song requests (`say` + `items`) |
| POST | `/api/resolve` | Resolve `"Title - Artist"` to a playable track |
| GET | `/api/song-url/:id` | Resolve stream URL (`song_url` with v1 fallback) |
| GET | `/api/stream/:id` | Proxy audio stream with `Range` support for seeking |
| GET | `/api/covers?ids=` | Batch cover art / album / duration lookup |
| GET | `/api/history` | Broadcast play history |
| GET | `/api/messages` | DJ conversation log |
| GET | `/api/lyrics/:id` | LRC lyrics |
| POST | `/api/tts` | On-demand TTS synthesis (cached) |
| GET | `/api/library` | Paginated / searchable music library |
| GET | `/api/library/stats` | Library stats and artist tags |

### Frontend Structure

```text
pwa/
  index.html      5 views + lyrics overlay + request desk + bottom nav
  style.css       Design tokens, console layout, breakpoints (1399 / 900)
  app.js          State, API, WebSocket, audio, VU meter, lyrics, queue, shortcuts
  manifest.json   PWA manifest
  sw.js           Minimal offline shell
```

Desktop shortcuts: `Space` play/pause, `←` / `→` previous/next, `/` focus request input.

---

## Configuration

Common `.env` variables:

```ini
PORT=3002              # Main server port
NCM_PORT=3001          # NCM proxy port (must differ from PORT)
NCM_API_BASE=http://localhost:3001

DEEPSEEK_API_KEY=...
FISH_AUDIO_API_KEY=...
FISH_AUDIO_VOICE_ID=...
OPENWEATHER_API_KEY=...
OPENWEATHER_CITY=Foshan
OPENWEATHER_LANG=zh_cn
```

- **DeepSeek** powers DJ commentary and track curation (falls back to local recommendations without a key).
- **Fish Audio** powers voice synthesis (text-only without a key).
- If external APIs require a proxy, set `HTTPS_PROXY` / `HTTP_PROXY` and add `localhost` / `127.0.0.1` to `NO_PROXY`.

---

## Design

The **Signal** design language models a late-night broadcast console on a strict Swiss grid: near-black canvas `#07080a`, bone-white text `#ede7db`, and amber signal accent `#e8a13c` reserved for active states. See [docs/DESIGN.md](docs/DESIGN.md) for full details (in Chinese).

---

## macOS Desktop App

`desktop/` provides a native Swift + WKWebView wrapper so you can run Signal 2.0 as a standalone macOS app:

```bash
cd desktop
./build.sh          # Requires Xcode Command Line Tools
```

Builds a universal (`arm64 + x86_64`) `Tender Night Radio.app`, `.zip`, and `.dmg` in `app-macos/dist/`. See [desktop/README.md](desktop/README.md) for details.

## Known Limitations

- NetEase Cloud Music requires QR login; VIP tracks fall back to 30-second previews without a valid cookie.
- Browser autoplay policies require an initial user gesture before playback and TTS can auto-advance.
- Lyrics are line-synced LRC text (no word-by-word karaoke scrolling yet).
- Single-user local radio station (no multi-user authentication).
- Never commit `.env`, `.ncm_cookie`, `tim.db`, or `logs/`.

## License

Please refer to the repository maintainer before redistributing (no `LICENSE` file is currently attached).
