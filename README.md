# Tim'Radio 🎶

> A personal AI-powered radio station with an AI DJ that curates music, tells stories, and reads the weather — all wrapped in a starfield particle visualizer.
>
> 一个私人 AI 电台，AI DJ 会根据你的口味选歌、讲歌曲故事、播报天气 —— 配合星空粒子烟花可视化效果。

![Node.js](https://img.shields.io/badge/Node.js-18+-green) ![License](https://img.shields.io/badge/License-MIT-blue)

[English](#what-is-timradio) | [中文](#什么是-timradio)

---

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

---

## 什么是 Tim'Radio？

Tim'Radio 是一个运行在本地的私人 AI 电台。它了解你的音乐品味，感知时间和天气，为你量身推荐歌单。AI DJ 会用真人般的语音讲述歌曲背后的创作故事和趣闻轶事。

### 功能特点

- **AI DJ** — 基于 Deepseek 的智能 DJ，根据你的口味、时段和天气推荐歌曲，并讲述歌曲故事
- **语音播报** — Fish Audio 语音合成，让 DJ 拥有真实的声音
- **音乐串流** — 网易云音乐集成，扫码登录即可使用
- **星空可视化** — Canvas 粒子烟花系统，基于 Web Audio API 实时响应音乐频率
- **自动推荐** — 歌单快播完时自动请求下一批推荐
- **天气感知** — 根据当前天气调整推荐风格
- **PWA 应用** — 可安装到桌面和手机，像原生 App 一样使用
- **VIP 检测** — 自动检测网易云 VIP 登录是否过期

---

## Architecture / 系统架构

```
Browser (PWA)  ←WebSocket→  Main Server (:3000)  →  NCM Server (:3001)
                                  ↓                       ↓
                             Deepseek API            NetEase CDN
                             Fish Audio TTS
                             OpenWeather API
```

- **Main Server / 主服务** — Node.js Express + WebSocket, handles AI, TTS, weather, and serves the PWA
- **NCM Server / 音乐服务** — Separate service for NetEase Cloud Music API (search, stream, QR login)
- **Frontend / 前端** — Vanilla HTML/CSS/JS with Canvas particle system, no framework

---

## Prerequisites / 前置要求

- **Node.js** 18+
- **NetEase Cloud Music** account (VIP recommended for full songs) / 网易云音乐账号（推荐 VIP，否则只能试听 30 秒）
- The following API keys (all free tier available) / 以下 API 密钥（均有免费额度）：

| Service / 服务 | Purpose / 用途 | Where to Get / 获取地址 |
|---------|---------|--------------|
| **Deepseek** | AI DJ brain / AI DJ 大脑 | [platform.deepseek.com](https://platform.deepseek.com) |
| **Fish Audio** | TTS voice / 语音合成 | [fish.audio](https://fish.audio) |
| **OpenWeather** | Weather data / 天气数据 | [openweathermap.org](https://openweathermap.org/api) |
| **Feishu/Lark** *(optional / 可选)* | Calendar / 日历集成 | [open.feishu.cn](https://open.feishu.cn) |

---

## Quick Start / 快速开始

### 1. Clone / 克隆

```bash
git clone https://github.com/TimCheung-jx/tim-radio.git
cd tim-radio
```

### 2. Install Dependencies / 安装依赖

```bash
# Main server / 主服务
npm install

# NCM server / 音乐服务
cd ncm-server && npm install && cd ..
```

### 3. Configure Environment / 配置环境变量

```bash
cp .env.example .env
```

Edit `.env` and fill in your API keys / 编辑 `.env` 填入你的 API 密钥：

```env
DEEPSEEK_API_KEY=your_deepseek_api_key
FISH_AUDIO_API_KEY=your_fish_audio_api_key
FISH_AUDIO_VOICE_ID=your_voice_id
OPENWEATHER_API_KEY=your_openweather_api_key
OPENWEATHER_CITY=YourCity
```

### 4. Login to NetEase Cloud Music / 登录网易云音乐

```bash
# Start NCM server first / 先启动音乐服务
node ncm-server/app.js
```

Open `http://localhost:3001/qr-login` in your browser and scan the QR code with the NetEase Cloud Music app.

打开 `http://localhost:3001/qr-login`，用网易云音乐 App 扫码登录。

### 5. Start / 启动

```bash
# Start both servers / 启动两个服务
./start.sh

# Or start individually / 或分别启动
node ncm-server/app.js &
node server.js
```

Open `http://localhost:3000` in your browser. / 浏览器打开 `http://localhost:3000`。

### 6. Install as PWA / 安装为应用（可选）

- **Desktop / 桌面**: Click the install icon in Chrome's address bar / 点击 Chrome 地址栏的安装图标
- **iPhone**: Open in Safari → Share → "Add to Home Screen" / Safari 打开 → 分享 → "添加到主屏幕"
- **Android**: Chrome will prompt to install automatically / Chrome 会自动提示安装

---

## Customize Your DJ / 个性化你的 DJ

Edit the files in `user/` to personalize / 编辑 `user/` 目录下的文件来个性化：

- **`taste.md`** — Your favorite artists, genres, and music preferences / 你喜欢的艺术家、风格和音乐偏好
- **`routines.md`** — Your daily schedule (so the DJ knows when you're working, relaxing, etc.) / 你的日常作息（让 DJ 知道你什么时候工作、休息）
- **`mood-rules.md`** — Rules for mood-based music selection / 情绪与音乐的对应规则

---

## Proxy Setup (China Users) / 代理设置（中国用户）

If you're behind the GFW, uncomment and configure the proxy in `start-server.sh`:

如果你在中国大陆，需要在 `start-server.sh` 中取消注释并配置代理：

```bash
export HTTP_PROXY=http://127.0.0.1:your_proxy_port
export HTTPS_PROXY=http://127.0.0.1:your_proxy_port
```

---

## Auto-Start on macOS / macOS 开机自启

Create LaunchAgent plists to start both servers on boot. See `CLAUDE.md` for details.

创建 LaunchAgent plist 实现开机自启，详见 `CLAUDE.md`。

---

## API Keys Explained / API 密钥说明

| Key / 密钥 | Required / 必需 | Notes / 说明 |
|-----|----------|-------|
| `DEEPSEEK_API_KEY` | Yes / 是 | Powers the AI DJ. ~$0.001 per recommendation / 驱动 AI DJ，每次推荐约 ¥0.007 |
| `FISH_AUDIO_API_KEY` | Yes / 是 | TTS voice. Free tier available / 语音合成，有免费额度 |
| `FISH_AUDIO_VOICE_ID` | Yes / 是 | Choose a voice at [fish.audio](https://fish.audio) / 在 Fish Audio 选择一个声音 |
| `OPENWEATHER_API_KEY` | Yes / 是 | Free tier: 1000 calls/day / 免费版每天 1000 次调用 |
| `FEISHU_APP_ID` | No / 否 | Only for Feishu calendar integration / 仅用于飞书日历集成 |
| `FEISHU_APP_SECRET` | No / 否 | Only for Feishu calendar integration / 仅用于飞书日历集成 |

---

## Tech Stack / 技术栈

- **Backend / 后端**: Node.js, Express, WebSocket (ws), better-sqlite3
- **Frontend / 前端**: Vanilla HTML/CSS/JS, Canvas API, Web Audio API
- **AI**: Deepseek Chat API (JSON mode)
- **TTS**: Fish Audio API
- **Music / 音乐**: NeteaseCloudMusicApi (npm package)
- **Weather / 天气**: OpenWeather API

---

## License / 许可证

MIT
