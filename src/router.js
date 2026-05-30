const express = require('express');
const router = express.Router();
const claude = require('./claude');
const ncm = require('./ncm');
const state = require('./state');
const tts = require('./tts');

// 测试端点：直接调用 Deepseek，不经过任何中间层
router.get('/test-deepseek', async (req, res) => {
  const axios = require('axios');
  console.log('[test] DEEPSEEK_API_KEY 长度:', (process.env.DEEPSEEK_API_KEY || '').length);
  try {
    const r = await axios.post('https://api.deepseek.com/chat/completions', {
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: '说一句你好' }],
    }, {
      headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
      timeout: 15000,
    });
    res.json({ ok: true, text: r.data.choices[0].message.content });
  } catch (e) {
    console.error('[test] 完整错误:', e);
    res.json({
      ok: false,
      message: e.message,
      code: e.code,
      status: e.response?.status,
      data: e.response?.data,
    });
  }
});

// GET /api/now — 当前播放状态
router.get('/now', (req, res) => {
  res.json(state.getNowPlaying() || { status: 'idle' });
});

// GET /api/taste — 最近播放记录
router.get('/taste', (req, res) => {
  res.json(state.getRecentPlays(20));
});

// POST /api/chat — 与 Tim 对话
router.post('/chat', async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'message 必填' });

  try {
    const response = await claude.think(message);
    state.addMessage('user', message);
    state.addMessage('assistant', response.say || '');

    let audioUrl = null;
    if (response.say) {
      try {
        audioUrl = await tts.synthesize(response.say);
      } catch (ttsErr) {
        console.error('[TTS 失败]', ttsErr.message);
      }
    }

    res.json({ ...response, audio: audioUrl });
  } catch (err) {
    console.error('[/api/chat]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/search — 搜索歌曲
router.post('/search', async (req, res) => {
  const { keyword } = req.body;
  if (!keyword) return res.status(400).json({ error: 'keyword 必填' });
  try {
    const results = await ncm.search(keyword);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/song-url/:id — 获取播放链接
router.get('/song-url/:id', async (req, res) => {
  try {
    const url = await ncm.getSongUrl(req.params.id);
    res.json({ url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/stream/:id — 通过 NCM 服务代理音频流
router.get('/stream/:id', async (req, res) => {
  try {
    const axios = require('axios');
    const NCM_BASE = process.env.NCM_API_BASE || 'http://localhost:3001';
    const resp = await axios.get(`${NCM_BASE}/stream/${req.params.id}`, {
      responseType: 'stream',
      timeout: 120000,
    });
    res.set('Content-Type', resp.headers['content-type'] || 'audio/mpeg');
    if (resp.headers['content-length']) res.set('Content-Length', resp.headers['content-length']);
    res.set('Accept-Ranges', 'bytes');
    // Detect expired VIP — notify frontend
    if (resp.headers['x-ncm-trial'] === '1') {
      console.warn('[stream] VIP cookie 可能已过期，返回试听片段');
      global.broadcast({ type: 'vip-expired' });
    }
    resp.data.on('error', (err) => {
      console.error('[stream proxy] 流中断:', err.message);
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    resp.data.pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/recommend — 主动推荐 10 首歌 + DJ 播报
router.post('/recommend', async (req, res) => {
  try {
    const recent = state.getRecentPlays(30);
    const response = await claude.recommend(recent);

    let audioUrl = null;
    if (response.say) {
      try {
        audioUrl = await tts.synthesize(response.say);
      } catch (ttsErr) {
        console.error('[TTS 失败]', ttsErr.message);
      }
    }

    const payload = { ...response, audio: audioUrl };
    // 同时通过 WebSocket 推给所有客户端
    global.broadcast({ type: 'recommend', ...payload });
    res.json(payload);
  } catch (err) {
    console.error('[/api/recommend]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/played — 记录播放
router.post('/played', (req, res) => {
  const { id, name, artist } = req.body;
  if (!id || !name) return res.status(400).json({ error: '缺少参数' });
  state.addPlay({ id, name, artist });
  state.setNowPlaying({ id, name, artist, playing: true });
  global.broadcast({ type: 'now-playing', data: { id, name, artist } });
  res.json({ ok: true });
});

// GET /api/weather — 当前天气
router.get('/weather', async (req, res) => {
  try {
    const weather = require('./weather');
    const data = await weather.getCurrent();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ====== 本地曲库 API ======

// GET /api/library — 搜索/浏览曲库
router.get('/library', (req, res) => {
  const { keyword, limit = 50, offset = 0 } = req.query;
  const result = state.searchLibrary(keyword, parseInt(limit), parseInt(offset));
  res.json(result);
});

// GET /api/library/stats — 曲库统计
router.get('/library/stats', (req, res) => {
  res.json(state.getLibraryStats());
});

// GET /api/library/random — 随机获取歌曲
router.get('/library/random', (req, res) => {
  const count = parseInt(req.query.count) || 10;
  const exclude = req.query.exclude ? req.query.exclude.split(',') : [];
  const songs = state.getRandomFromLibrary(count, exclude);
  res.json(songs);
});

module.exports = router;
