# Tim'Radio 🎶

> A personal AI-powered radio station with an AI DJ that curates music, tells stories, and reads the weather — all wrapped in a starfield particle visualizer.

![Node.js](https://img.shields.io/badge/Node.js-18+-green) ![License](https://img.shields.io/badge/License-MIT-blue)

## What is Tim'Radio?

Tim'Radio is a self-hosted AI radio station that runs on your local machine. It learns your music taste, checks the time and weather, and curates playlists just for you. An AI DJ introduces songs with creative stories and anecdotes, speaking through text-to-speech voice synthesis.

### Features

- **AI DJ** — Deepseek-powered DJ that recommends songs based on your taste, time of day, and weather, with stories about the music
- **TTS Voice** — Fish Audio text-to-speech gives the DJ a real voice
- **Music Streaming** — NetEase Cloud Music integration with QR code login
- **Starfield Visualizer** — Canvas-based particle firework system driven by real-time audio frequency analysis (Web Audio API)
- **Auto-Recommend** — Automatically queues new songs when the playlist runs low
- **Weather-Aware** — Adjusts recommendations based on current weather
- **PWA** — Installable on desktop and mobile as a standalone app
- **VIP Detection** — Automatically detects when your NetEase VIP cookie expires

## Screenshots

The UI features a deep-space starfield theme with ice-blue accents, an animated firework particle core that pulses with the music, and pill-shaped controls.

## Architecture

```
Browser (PWA)  ←WebSocket→  Main Server (:3000)  →  NCM Server (:3001)
                                  ↓                       ↓
                             Deepseek API            NetEase CDN
                             Fish Audio TTS
                             OpenWeather API
```

- **Main Server** — Node.js Express + WebSocket, handles AI, TTS, weather, and serves the PWA
- **NCM Server** — Separate service for NetEase Cloud Music API (search, stream, QR login)
- **Frontend** — Vanilla HTML/CSS/JS with Canvas particle system, no framework

## Prerequisites

- **Node.js** 18+
- **NetEase Cloud Music** account (VIP recommended for full songs)
- The following API keys (all free tier available):

| Service | Purpose | Where to Get |
|---------|---------|--------------|
| **Deepseek** | AI DJ brain | [platform.deepseek.com](https://platform.deepseek.com) |
| **Fish Audio** | TTS voice synthesis | [fish.audio](https://fish.audio) |
| **OpenWeather** | Weather data | [openweathermap.org](https://openweathermap.org/api) |
| **Feishu/Lark** *(optional)* | Calendar integration | [open.feishu.cn](https://open.feishu.cn) |

## Quick Start

### 1. Clone

```bash
git clone https://github.com/TimCheung-jx/tim-radio.git
cd tim-radio
```

### 2. Install Dependencies

```bash
# Main server
npm install

# NCM server
cd ncm-server && npm install && cd ..
```

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and fill in your API keys:

```env
DEEPSEEK_API_KEY=your_deepseek_api_key
FISH_AUDIO_API_KEY=your_fish_audio_api_key
FISH_AUDIO_VOICE_ID=your_voice_id
OPENWEATHER_API_KEY=your_openweather_api_key
OPENWEATHER_CITY=YourCity
```

### 4. Login to NetEase Cloud Music

```bash
# Start NCM server first
node ncm-server/app.js
```

Open `http://localhost:3001/qr-login` in your browser and scan the QR code with the NetEase Cloud Music app.

### 5. Start

```bash
# Start both servers
./start.sh

# Or start individually
node ncm-server/app.js &
node server.js
```

Open `http://localhost:3000` in your browser.

### 6. Install as PWA (optional)

- **Desktop**: Click the install icon in Chrome's address bar
- **iPhone**: Open in Safari → Share → "Add to Home Screen"
- **Android**: Chrome will prompt to install automatically

## Customize Your DJ

Edit the files in `user/` to personalize:

- **`taste.md`** — Your favorite artists, genres, and music preferences
- **`routines.md`** — Your daily schedule (so the DJ knows when you're working, relaxing, etc.)
- **`mood-rules.md`** — Rules for mood-based music selection

## Proxy Setup (China Users)

If you're behind the GFW, uncomment and configure the proxy in `start-server.sh`:

```bash
export HTTP_PROXY=http://127.0.0.1:your_proxy_port
export HTTPS_PROXY=http://127.0.0.1:your_proxy_port
```

## Auto-Start on macOS

Create LaunchAgent plists to start both servers on boot. See `CLAUDE.md` for details.

## API Keys Explained

| Key | Required | Notes |
|-----|----------|-------|
| `DEEPSEEK_API_KEY` | Yes | Powers the AI DJ. ~$0.001 per recommendation |
| `FISH_AUDIO_API_KEY` | Yes | TTS voice. Free tier available |
| `FISH_AUDIO_VOICE_ID` | Yes | Choose a voice at [fish.audio](https://fish.audio) |
| `OPENWEATHER_API_KEY` | Yes | Free tier: 1000 calls/day |
| `FEISHU_APP_ID` | No | Only for Feishu calendar integration |
| `FEISHU_APP_SECRET` | No | Only for Feishu calendar integration |

## Tech Stack

- **Backend**: Node.js, Express, WebSocket (ws), better-sqlite3
- **Frontend**: Vanilla HTML/CSS/JS, Canvas API, Web Audio API
- **AI**: Deepseek Chat API (JSON mode)
- **TTS**: Fish Audio API
- **Music**: NeteaseCloudMusicApi (npm package)
- **Weather**: OpenWeather API

## License

MIT
