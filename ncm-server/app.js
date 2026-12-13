require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const ncmApi = require('NeteaseCloudMusicApi');
const { setCookie, getCookie } = require('./request');
const axios = require('axios');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── 扫码登录 ──
app.get('/qr-login', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Tender Night Radio — 网易云登录</title>
  <style>
    body { background:#0a0a0a; color:#dce8f0; font-family:monospace; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; margin:0; gap:20px; }
    h2 { letter-spacing:0.1em; font-size:16px; }
    #qr-img { width:200px; height:200px; background:#fff; border-radius:8px; }
    #status { font-size:13px; color:#7eb8d4; letter-spacing:0.05em; }
    button { background:#7eb8d4; border:none; padding:10px 24px; font-family:monospace; font-size:13px; cursor:pointer; border-radius:4px; margin-top:8px; }
  </style>
</head>
<body>
  <h2>扫码登录网易云音乐</h2>
  <img id="qr-img" src="" alt="loading..."/>
  <div id="status">正在生成二维码...</div>
  <button onclick="refresh()">刷新二维码</button>
  <script>
    let key = '';
    let pollTimer = null;

    async function refresh() {
      document.getElementById('status').textContent = '正在生成二维码...';
      clearInterval(pollTimer);
      const kr = await fetch('/qr-key').then(r=>r.json());
      key = kr.key;
      const qr = await fetch('/qr-create?key=' + key).then(r=>r.json());
      document.getElementById('qr-img').src = qr.img;
      document.getElementById('status').textContent = '请用网易云 App 扫码';
      poll();
    }

    function poll() {
      pollTimer = setInterval(async () => {
        const r = await fetch('/qr-check?key=' + key).then(r=>r.json());
        if (r.code === 803) {
          clearInterval(pollTimer);
          document.getElementById('status').textContent = '✓ 登录成功！可以关闭此页面了';
        } else if (r.code === 802) {
          document.getElementById('status').textContent = '已扫码，请在 App 上确认...';
        } else if (r.code === 800) {
          clearInterval(pollTimer);
          document.getElementById('status').textContent = '二维码已过期，请刷新';
        }
      }, 2000);
    }

    refresh();
  </script>
</body>
</html>`);
});

app.get('/qr-key', async (req, res) => {
  try {
    const r = await ncmApi.login_qr_key({ cookie: getCookie() });
    res.json({ key: r.body?.data?.unikey });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/qr-create', async (req, res) => {
  try {
    const { key } = req.query;
    const r = await ncmApi.login_qr_create({ key, qrimg: true, cookie: getCookie() });
    res.json({ img: r.body?.data?.qrimg, url: r.body?.data?.qrurl });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/qr-check', async (req, res) => {
  try {
    const { key } = req.query;
    const r = await ncmApi.login_qr_check({ key, cookie: getCookie() });
    if (r.body?.code === 803 && r.body?.cookie) {
      setCookie(r.body.cookie);
      console.log('[NCM] 扫码登录成功');
    }
    res.json({ code: r.body?.code, message: r.body?.message });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// 搜索（cloudsearch + 内存缓存 + 405 重试）
const searchCache = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.get('/search', async (req, res) => {
  const { keywords, limit = 10, type = 1 } = req.query;
  const key = `${keywords}|${limit}|${type}`;
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return res.json(hit.body);
  const run = async () => {
    // 旧版 /api/search 频繁触发 405「操作频繁」，改用 cloudsearch（/api/cloudsearch/pc）。
    const r = await ncmApi.cloudsearch({ keywords, limit: Number(limit), type: Number(type), cookie: getCookie() });
    const rows = r.body?.result?.songs || [];
    const songs = rows.map(s => ({
      id: String(s.id),
      name: s.name,
      artist: (s.ar || []).map(a => a.name).join(' / '),
      album: s.al?.name || '',
      duration: s.dt || 0,
    }));
    return { result: { songs } };
  };
  try {
    let body;
    try { body = await run(); }
    catch (e) {
      console.warn('[search] retry after', e.status || e.message);
      await sleep(1200);
      body = await run();
    }
    searchCache.set(key, { t: Date.now(), body });
    if (searchCache.size > 500) searchCache.delete(searchCache.keys().next().value);
    res.json(body);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message, code: e.body?.code });
  }
});

// 获取播放链接
// 注意：song_url_v1 对部分账号/网络会触发风控（code -460），
// 旧版 song_url 仍可用，因此优先走它，失败再回退 v1。
async function resolveSongUrl(id, level = 'standard') {
  try {
    const br = level === 'standard' ? 128000 : 320000;
    const r = await ncmApi.song_url({ id: Number(id), br, cookie: getCookie() });
    const d = r.body?.data?.[0];
    if (r.body?.code === 200 && d?.url) return r.body;
  } catch (e) {
    console.warn('[song-url] legacy failed:', e.message);
  }
  const r = await ncmApi.song_url_v1({ id: Number(id), level, cookie: getCookie() });
  return r.body;
}

app.get('/song/url/v1', async (req, res) => {
  try {
    const { id, level = 'higher' } = req.query;
    const body = await resolveSongUrl(id, level);
    res.json(body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// 代理音频流（浏览器直接播放），转发 Range 以支持拖动进度条
app.get('/stream/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const body = await resolveSongUrl(id, 'standard');
    const songData = body?.data?.[0];
    const url = songData?.url;
    if (!url) return res.status(404).json({ error: '无法获取播放链接' });
    // Flag trial songs via custom header so the main server can detect
    if (songData.freeTrialInfo || songData.payed === 0) {
      res.set('X-NCM-Trial', '1');
    }
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    const resp = await axios.get(url, {
      responseType: 'stream',
      timeout: 120000,
      headers,
      maxRedirects: 5,
      validateStatus: s => s >= 200 && s < 400,
    });
    res.status(resp.status === 206 ? 206 : 200);
    res.set('Content-Type', resp.headers['content-type'] || 'audio/mpeg');
    if (resp.headers['content-length']) res.set('Content-Length', resp.headers['content-length']);
    if (resp.headers['content-range']) res.set('Content-Range', resp.headers['content-range']);
    res.set('Accept-Ranges', 'bytes');
    resp.data.on('error', (err) => {
      console.error('[stream] 流中断:', err.message);
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    resp.data.pipe(res);
  } catch (e) {
    console.error('[stream] 错误:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// 获取歌词
app.get('/lyric', async (req, res) => {
  try {
    const { id } = req.query;
    const r = await ncmApi.lyric({ id: Number(id), cookie: getCookie() });
    res.json(r.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// 每日推荐
app.get('/recommend/songs', async (req, res) => {
  try {
    const r = await ncmApi.recommend_songs({ cookie: getCookie() });
    res.json(r.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// 手动设置 Cookie
app.post('/set-cookie', (req, res) => {
  const { cookie } = req.body;
  if (!cookie) return res.status(400).json({ error: 'cookie 必填' });
  setCookie(cookie);
  res.json({ ok: true });
});

app.get('/cookie-status', (req, res) => {
  const cookie = getCookie();
  res.json({ hasLogin: cookie.includes('MUSIC_U') });
});

const PORT = process.env.NCM_PORT || 3001;
app.listen(PORT, () => {
  const status = getCookie().includes('MUSIC_U') ? '已登录（Cookie 有效）' : '未登录，请访问 http://localhost:3001/qr-login 扫码';
  console.log(`NCM 服务运行中 → http://localhost:${PORT}`);
  console.log(`[NCM] ${status}`);
});
