/* ============================================================
   TENDER NIGHT RADIO — SIGNAL 2.0
   Vanilla SPA. No framework. One audio element.
   ============================================================ */
(() => {
'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem('timradio.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('timradio.' + k, JSON.stringify(v)); } catch {} },
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const fmt = (sec) => {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
const clockOf = (ts) => {
  const d = new Date(ts * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const durOf = (item) => {
  const d = item?.duration;
  if (typeof d === 'number') return d > 10000 ? Math.round(d / 1000) : d;
  if (typeof d === 'string') {
    if (/^\d+$/.test(d)) { const n = Number(d); return n > 10000 ? Math.round(n / 1000) : n; }
    const m = d.match(/^(\d+):(\d+)$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
  }
  return 0;
};
const artOf = (item) => {
  if (!item) return '';
  return item.cover || (S.covers.get(String(item.id))?.cover) || '';
};
const initialOf = (item) => (item?.name || '·').trim().slice(0, 1) || '·';

const PROG = [
  { h: 0, n: '静音时刻', s: '无播报 · 纯音乐' },
  { h: 6, n: '晨间序曲', s: '轻钢琴 · 环境' },
  { h: 9, n: '上午工位', s: '华语 · 独立' },
  { h: 12, n: '午后沙发', s: '轻爵士 · 城市流行' },
  { h: 14, n: '下午茶', s: '民谣 · 器乐' },
  { h: 18, n: '晚风练习', s: '轻爵士 · 城市流行' },
  { h: 21, n: '深夜来信', s: '华语 · 民谣 · 钢琴' },
];

const S = {
  queue: [], idx: -1, current: null,
  playing: false, loading: false, busy: false,
  history: [], messages: [], stats: null, weather: null,
  covers: new Map(), coverPending: new Set(),
  lastSay: '', lastSayAt: 0, spoken: new Set(),
  lastRecommendAt: 0,
  speak: ls.get('speak', true), auto: ls.get('auto', true), volume: clamp(ls.get('vol', 0.62), 0, 1),
  view: 'now',
  lib: { offset: 0, query: '', total: 0, songs: [], loading: false, on: false },
  logLoaded: false,
  sheetOpen: false,
  lyric: [],
  lyricAt: -1,
  libBusy: false,
};

const audio = new Audio();
audio.preload = 'auto';
audio.volume = S.volume;

/* ---------------- ui plumbing ---------------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}

function note(text, at = Date.now()) {
  S.lastSay = text || '';
  S.lastSayAt = at;
  $('#note').textContent = text || '电台已就绪。按播放开始，或者告诉 DJ 你想听什么。';
  const d = new Date(at);
  $('#noteTime').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function titleClass(name = '') {
  const len = [...String(name)].length;
  return len > 14 ? 'title-3' : len > 8 ? 'title-2' : 'title-1';
}

/* ---------------- clock / weather / programme ---------------- */
function tickClock() {
  const d = new Date();
  $('#clock').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  renderProgramme(d.getHours());
}
let lastHour = -1;
function renderProgramme(hour = new Date().getHours()) {
  if (hour === lastHour) return;
  lastHour = hour;
  let i = 0;
  for (let k = 0; k < PROG.length; k++) if (hour >= PROG[k].h) i = k;
  const cur = PROG[i], next = PROG[(i + 1) % PROG.length];
  const prev = PROG[(i - 1 + PROG.length) % PROG.length];
  const fmtH = (h) => `${String(h).padStart(2, '0')}:00`;
  $('#progTop').innerHTML = `${esc(cur.n)} <b>${fmtH(cur.h)} — ${fmtH(next.h)}</b>`;
  $('#progList').innerHTML = [
    { ...prev, cls: '' },
    { ...cur, cls: 'current' },
    { ...next, cls: '' },
  ].map(p => `<div class="slot ${p.cls}"><time>${fmtH(p.h)}</time><div class="sn">${esc(p.n)}<small>${p.cls === 'current' ? '正在播出 · ' : ''}${esc(p.s)}</small></div></div>`).join('');
}
async function loadWeather() {
  try {
    const w = await api('/api/weather');
    S.weather = w;
    const city = w.city || '佛山';
    const temp = Math.round(Number(w.temp) || 0);
    const hum = Number(w.humidity) || 0;
    const feels = Math.round(Number(w.feels_like) || temp);
    const wind = Number(w.wind) || 0;
    $('#wx').innerHTML = `<span class="city">${esc(city.toUpperCase())}</span> <b>${esc(w.description || '—')} · ${temp}°C</b>`;
    const byId = (id) => document.getElementById(id);
    const night = String(w.icon || '').endsWith('n');
    if (byId('wxCity')) byId('wxCity').textContent = `${city} · FOSHAN`;
    if (byId('wxTemp')) byId('wxTemp').textContent = temp;
    if (byId('wxCond')) byId('wxCond').textContent = `${w.description || '—'} / ${night ? 'NIGHT' : 'CLOUDY'}`;
    if (byId('wxHum')) byId('wxHum').textContent = `${hum}%`;
    if (byId('wxWind')) byId('wxWind').textContent = `${wind.toFixed(1)} m/s`;
    if (byId('wxFeels')) byId('wxFeels').textContent = `${feels}°`;
    if (byId('wxGauge')) { byId('wxGauge').style.setProperty('--wx', String(Math.max(0.08, Math.min(1, temp / 40)))); byId('wxGauge').classList.toggle('night', night); }
    const hh = new Date().getHours();
    const greet = hh < 5 ? '夜深了' : hh < 11 ? '早上好' : hh < 14 ? '中午好' : hh < 18 ? '下午好' : hh < 23 ? '晚上好' : '夜深了';
    if (byId('aiGreeting')) byId('aiGreeting').textContent = `${greet}。今天${w.description || '—'}，湿度 ${hum}%，适合一点慢的。想听什么？`;
  } catch {
    $('#wx').innerHTML = 'FOSHAN <b>—</b>';
  }
}

/* ---------------- views ---------------- */
function route() {
  const hash = location.hash.replace(/^#\/?/, '') || 'now';
  const view = ['now', 'queue', 'library', 'log', 'settings'].includes(hash) ? hash : 'now';
  S.view = view;
  $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === view));
  $('#footer').style.display = '';
  const content = $('#content'); if (content) content.scrollTop = 0;
  if (view === 'queue') renderQueueFull();
  if (view === 'library' && !S.lib.on) { S.lib.on = true; loadLibrary(true); }
  if (view === 'log' && !S.logLoaded) loadLog();
  if (view === 'settings') renderSettings();
  renderMini();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
window.addEventListener('hashchange', route);

/* ---------------- now playing ---------------- */
function current() { return S.current; }

function renderNow() {
  const s = current();
  const title = s?.name || '等待调频';
  const artist = s?.artist || '—';
  const album = s?.album || '';
  const cover = artOf(s);

  const t = $('#title');
  t.textContent = title;
  t.className = titleClass(title);
  $('#artist').textContent = artist;
  $('#album').textContent = album ? `— ${album}` : '';
  $('#capArtist').textContent = artist && album ? `${artist} — ${album}` : (artist || 'TENDER NIGHT RADIO');
  $('#capNo').textContent = s ? `NO. ${String((S.idx >= 0 ? S.idx : 0) + 1).padStart(3, '0')}` : 'NO. 001';
  $('#credits').textContent = s
    ? `专辑 · ${album || '私人电台'} · ${S.playing ? 'LIVE' : 'PAUSED'}`
    : "TENDER NIGHT RADIO · 私人电台 · FM 108.0";

  const art = $('.cover');
  const img = $('#cover');
  if (cover) {
    art.classList.remove('no-cover');
    img.src = cover;
    img.alt = `${title} — ${artist}`;
  } else {
    art.classList.add('no-cover');
    img.removeAttribute('src');
    $('#artFallback span').textContent = initialOf(s);
  }

  const dur = audio.duration || durOf(s);
  $('#dur').textContent = dur ? fmt(dur) : '0:00';
  if ($('#nowDur')) $('#nowDur').textContent = dur ? fmt(dur) : '0:00';
  $('#lyricsBtn').hidden = !s;
  renderPlayIcon();
  document.title = s ? `${s.name} · ${s.artist} — Tender Night Radio` : "Tender Night Radio · 私人电台";
  renderMini();
  updateMediaSession();
}

function renderPlayIcon() {
  const btn = $('#play');
  const use = $('#play use');
  use.setAttribute('href', S.playing ? '#i-pause' : '#i-play');
  btn.setAttribute('aria-label', S.playing ? '暂停' : '播放');
  btn.classList.toggle('loading', S.loading);
  document.body.classList.toggle('playing', S.playing);
  const mini = $('#miniPlay use');
  mini.setAttribute('href', S.playing ? '#i-pause' : '#i-play');
}

function setProgress(cur, dur) {
  const p = dur ? clamp(cur / dur, 0, 1) : 0;
  $('#fill').style.width = `${p * 100}%`;
  $('#knob').style.left = `${p * 100}%`;
  if ($('#nowFill')) $('#nowFill').style.width = `${p * 100}%`;
  if ($('#nowKnob')) $('#nowKnob').style.left = `${p * 100}%`;
  $('#cur').textContent = fmt(cur);
  $('#dur').textContent = dur ? fmt(dur) : '0:00';
  if ($('#nowCur')) $('#nowCur').textContent = fmt(cur);
  if ($('#nowDur')) $('#nowDur').textContent = dur ? fmt(dur) : '0:00';
  const seek = $('#seek');
  if (seek) {
    if (dur) seek.max = String(dur);
    if (document.activeElement !== seek) seek.value = String(cur);
  }
  if (S.sheetOpen) syncLyrics(cur);
}

/* ---------------- queue ---------------- */
function upcoming() {
  if (S.idx < 0) return S.queue.map((s, i) => ({ s, i }));
  return S.queue.slice(S.idx + 1).map((s, k) => ({ s, i: S.idx + 1 + k }));
}

function queueMeta() {
  const list = upcoming();
  const total = list.reduce((n, { s }) => n + durOf(s), 0);
  return `${list.length} TRACKS${total ? ` · ${Math.round(total / 60)} MIN` : ''}`;
}

function coverStyle(item, cls = 'thumb') {
  const url = artOf(item);
  return `<div class="${cls}"${url ? ` style="background-image:url('${esc(url)}')"` : ''}>${url ? '' : `<span>${esc(initialOf(item))}</span>`}</div>`;
}

function trackHtml(item, i, n, opts = {}) {
  const isCur = i === S.idx;
  const dur = durOf(item);
  return `<li class="track${isCur ? ' current' : ''}" data-i="${i}" data-act="play">
    <span class="no">${String(n).padStart(2, '0')}</span>
    ${coverStyle(item)}
    <div class="tinfo"><div class="tn">${esc(item.name || '—')}${isCur && opts.now ? '<span class="nowtag">NOW</span>' : ''}</div><div class="ta">${esc(item.artist || '—')}${item.album ? ` · ${esc(item.album)}` : ''}</div></div>
    <span class="dur">${dur ? fmt(dur) : '—'}</span>
    ${opts.remove ? `<button class="rm" data-act="rm" data-i="${i}" aria-label="移除"><svg><use href="#i-close"/></svg></button>` : ''}
  </li>`;
}

function renderQueue() {
  const list = upcoming();
  $('#queue').innerHTML = list.slice(0, 6).map(({ s, i }, k) => trackHtml(s, i, k + 1, { remove: true })).join('')
    || `<li class="queue-empty">队列空了。按「再排一批」，让 DJ 继续。</li>`;
  $('#qmeta').textContent = queueMeta();
  $('#libCount').textContent = S.stats ? S.stats.total.toLocaleString('en-US') : '—';
  $('#updated').textContent = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  if (S.view === 'queue') renderQueueFull();
  saveQueue();
}

function renderQueueFull() {
  const total = S.queue.length;
  const dur = S.queue.reduce((n, s) => n + durOf(s), 0);
  $('#queueSub').textContent = total ? `${total} 首待播 · 约 ${Math.round(dur / 60)} 分钟` : '队列是空的。';
  $('#queueTotal').textContent = total;
  $('#queueDur').textContent = total ? `总时长 ${fmt(dur)}` : '—';
  $('#queueEmpty').hidden = total > 0;
  $('#queueFull').innerHTML = S.queue.map((s, i) => trackHtml(s, i, i + 1, { remove: true, now: true })).join('');
  $('#queueFull').style.display = total ? '' : 'none';
}

function saveQueue() {
  ls.set('queue', { q: S.queue, i: S.idx, t: Date.now() });
}

async function ensureCovers(items) {
  const ids = [...new Set(items.map(it => String(it?.id || '')).filter(id => id && !S.covers.has(id) && !S.coverPending.has(id)))].slice(0, 80);
  if (!ids.length) return;
  ids.forEach(id => S.coverPending.add(id));
  try {
    const data = await api(`/api/covers?ids=${encodeURIComponent(ids.join(','))}`);
    for (const [id, meta] of Object.entries(data || {})) {
      if (!meta) continue;
      S.covers.set(String(id), meta);
      for (const item of [...S.queue, S.current, ...S.history, ...S.lib.songs]) {
        if (item && String(item.id) === String(id)) {
          if (!item.cover && meta.cover) item.cover = meta.cover;
          if (!item.album && meta.album) item.album = meta.album;
          if (!item.artist && meta.artist) item.artist = meta.artist;
          if (!durOf(item) && meta.duration) item.duration = meta.duration;
        }
      }
    }
  } catch (e) {
    console.warn('covers', e.message);
  } finally {
    ids.forEach(id => S.coverPending.delete(id));
  }
  renderNow(); renderQueue(); renderRecent(); if (S.lib.on) renderLibrary(); if (S.view === 'log') renderLog();
}

/* ---------------- recent ---------------- */
function renderRecent() {
  const rows = S.history.slice(0, 4);
  const list = $('#recentList');
  if (!list) return;
  list.innerHTML = rows.length ? rows.map((r, i) => `
    <div class="ri" data-ri="${i}">
      <div class="th">${r.cover ? `<img src="${esc(r.cover)}" alt="" loading="lazy">` : `<span>${esc(initialOf(r))}</span>`}</div>
      <div class="tx"><div class="tn">${esc(r.name || r.song_name || '—')}</div><div class="tm">${clockOf(r.at || r.played_at || 0)}</div></div>
    </div>`).join('') : '<div class="empty" style="grid-column:1/-1">还没有播出记录</div>';
}

/* ---------------- programme ---------------- */
function renderStats() {
  if (!S.stats) return;
  $('#libCount').textContent = S.stats.total.toLocaleString('en-US');
  const st = $('#libStats');
  if (st) {
    st.innerHTML = [
      [S.stats.total, '歌曲'],
      [S.stats.artists, '艺人'],
      [S.stats.albums, '专辑'],
      [S.stats.plays, '播放'],
    ].map(([v, k]) => `<div class="stat"><b>${Number(v || 0).toLocaleString('en-US')}</b><span>${k}</span></div>`).join('');
  }
  const chips = $('#artistChips');
  if (chips) {
    chips.innerHTML = (S.stats.topArtists || []).slice(0, 10).map(a => `<button class="chip" data-artist="${esc(a.artist)}">${esc(a.artist)} <em>${a.cnt}</em></button>`).join('');
  }
}

/* ---------------- mini player ---------------- */
function renderMini() {
  const s = current();
  const mini = $('#mini');
  if (!s || S.view === 'now') { mini.classList.remove('on'); return; }
  mini.classList.add('on');
  $('#miniTitle').textContent = s.name || '—';
  $('#miniArtist').textContent = s.artist || '—';
  const img = $('#miniCover');
  const cover = artOf(s);
  if (cover) { img.src = cover; img.style.display = ''; } else img.style.display = 'none';
  const use = $('#miniPlay use');
  use.setAttribute('href', S.playing ? '#i-pause' : '#i-play');
}

/* ---------------- audio ---------------- */
async function resolveUrl(item) {
  const data = await api(`/api/song-url/${encodeURIComponent(item.id)}`);
  if (!data.url) throw new Error('没有播放链接');
  return String(data.url).replace(/^http:\/\//, 'https://');
}

let playToken = 0;
async function playIndex(i, { autoplay = true } = {}) {
  const item = S.queue[i];
  if (!item) return;
  const token = ++playToken;
  S.idx = i;
  S.current = item;
  S.loading = true;
  renderNow(); renderQueue(); saveQueue();
  let url;
  try {
    url = await resolveUrl(item);
  } catch (e) {
    url = `/api/stream/${encodeURIComponent(item.id)}`;
  }
  if (token !== playToken) return;
  audio.src = url;
  audio.load();
  if (autoplay) {
    try {
      await audio.play();
    } catch (e) {
      // Autoplay blocked or stream failed: fall back to the local proxy once.
      if (!String(audio.src).includes('/api/stream/')) {
        audio.src = `/api/stream/${encodeURIComponent(item.id)}`;
        try { await audio.play(); } catch (e2) { toast('播放失败，换一首试试'); }
      }
    }
  }
  S.loading = false;
  renderNow();
  if (token === playToken) {
    api('/api/played', {
      method: 'POST',
      body: { id: item.id, name: item.name, artist: item.artist, album: item.album || '', duration: durOf(item) },
    }).catch(() => {});
    prefetchNext();
    maybeAutoRecommend();
  }
}

let prefetchFor = '';
function prefetchNext() {
  const next = S.queue[S.idx + 1];
  if (!next || prefetchFor === String(next.id)) return;
  prefetchFor = String(next.id);
  fetch(`/api/song-url/${encodeURIComponent(next.id)}`).catch(() => {});
}

function togglePlay() {
  if (!current()) {
    if (S.queue.length) playIndex(0);
    else fetchRecommend({ replace: true, autoplay: true });
    return;
  }
  if (audio.paused) {
    if (!audio.src) { playIndex(S.idx >= 0 ? S.idx : 0); return; }
    audio.play().then(() => {
      if (S.lastSay && !S.spoken.has(S.lastSay)) speak(S.lastSay);
    }).catch(() => toast('无法播放，检查网络或曲库'));
  } else {
    audio.pause();
  }
}

function playNext(auto = false) {
  if (!S.queue.length) { if (auto) fetchRecommend({ replace: true, autoplay: true }); return; }
  const next = S.idx + 1;
  if (next < S.queue.length) playIndex(next);
  else if (auto) {
    fetchRecommend({ replace: true, autoplay: true });
  } else playIndex(0);
}
function playPrev() {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  if (!S.queue.length) return;
  const prev = S.idx > 0 ? S.idx - 1 : S.queue.length - 1;
  playIndex(prev);
}

function maybeAutoRecommend() {
  if (!S.auto) return;
  const left = S.queue.length - (S.idx + 1);
  if (left <= 2 && !S.busy) fetchRecommend({ replace: false, autoplay: false, silent: true });
}

/* ---------------- TTS ---------------- */
let ttsAudio = null;
async function speak(text) {
  if (!S.speak || !text || !S.speakReady) return;
  const key = text.slice(0, 80);
  if (S.spoken.has(key)) return;
  S.spoken.add(key);
  try {
    const { audio: url } = await api('/api/tts', { method: 'POST', body: { text } });
    if (!url) return;
    if (!ttsAudio) ttsAudio = new Audio();
    ttsAudio.src = url;
    ttsAudio.volume = 1;
    const baseVol = S.volume;
    audio.volume = baseVol * 0.22;
    ttsAudio.onended = () => { audio.volume = baseVol; };
    ttsAudio.onerror = () => { audio.volume = baseVol; };
    await ttsAudio.play().catch(() => { audio.volume = baseVol; });
  } catch (e) {
    console.warn('tts', e.message);
  }
}

/* ---------------- recommend / resolve ---------------- */
function mapSong(x) {
  if (!x) return null;
  return {
    id: String(x.id || x.song_id),
    name: x.name || x.song_name || '',
    artist: x.artist || '',
    album: x.album || '',
    duration: x.duration || 0,
    cover: x.cover || '',
    source: x.source || '',
  };
}

async function resolveNames(names) {
  const list = (names || []).map(n => typeof n === 'string' ? n : (n.name ? `${n.name} - ${n.artist}` : '')).filter(Boolean);
  if (!list.length) return [];
  try {
    const rows = await api('/api/resolve', { method: 'POST', body: { names: list } });
    return (rows || []).map(mapSong).filter(Boolean);
  } catch (e) {
    console.warn('resolve', e.message);
    return [];
  }
}

async function fetchRecommend({ replace = false, autoplay = false, silent = false } = {}) {
  if (S.busy) return;
  S.busy = true;
  S.lastRecommendAt = Date.now();
  try {
    if (!silent) toast('DJ 正在排歌…', 1600);
    const data = await api('/api/recommend', { method: 'POST', body: {} });
    const items = (Array.isArray(data.items) && data.items.length) ? data.items : await resolveNames(data.play);
    if (!items.length) { toast('没有排到歌，再试一次'); return; }
    if (replace) {
      S.queue = items;
      S.idx = -1;
      S.current = null;
    } else {
      const seen = new Set(S.queue.map(s => String(s.id)));
      S.queue.push(...items.filter(s => !seen.has(String(s.id))));
    }
    note(data.say || '');
    if (S.view === 'now') { /* keep layout stable */ }
    if (replace && !current()) {
      S.idx = 0; S.current = S.queue[0];
    } else if (!current()) {
      S.idx = 0; S.current = S.queue[0];
    }
    renderNow(); renderQueue(); renderQueueFull(); saveQueue();
    ensureCovers([...S.queue, ...S.history]);
    if (replace && autoplay) playIndex(0);
    if (S.speak && S.speakReady) speak(data.say || '');
    if (!silent) toast(`已排入 ${items.length} 首`, 1800);
    if (S.view === 'queue') renderQueueFull();
  } catch (e) {
    console.error(e);
    toast(`推荐失败：${e.message}`);
  } finally {
    S.busy = false;
  }
}

/* ---------------- chat ---------------- */
let chatBusy = false;
async function sendChat(text) {
  text = String(text || '').trim();
  if (!text || chatBusy) return;
  chatBusy = true;
  const input = $('#askInput');
  if (input) input.value = '';
  note('DJ 正在想…', Date.now());
  try {
    const data = await api('/api/chat', { method: 'POST', body: { message: text } });
    if (data.say) { note(data.say); speak(data.say); if ($('#aiGreeting')) $('#aiGreeting').textContent = data.say; }
    const items = (Array.isArray(data.items) && data.items.length) ? data.items : await resolveNames(data.play);
    if (items.length) {
      const ids = new Set(items.map(s => String(s.id)));
      if (current() && ids.has(String(current().id))) {
        S.queue.splice(S.idx + 1, 0, ...items.filter(s => String(s.id) !== String(current().id)));
      } else {
        S.queue = S.queue.filter(s => !ids.has(String(s.id)));
        S.queue.splice(Math.max(0, S.idx + 1), 0, ...items);
      }
      renderQueue(); renderQueueFull(); saveQueue();
      ensureCovers(items);
      if (!current()) { S.idx = 0; S.current = S.queue[0]; renderNow(); }
      toast(`DJ 把 ${items.map(s => s.name).join('、')} 排在下一首`, 2600);
    }
    S.messages.push({ role: 'user', content: text, created_at: Date.now() / 1000 });
    if (data.say) S.messages.push({ role: 'assistant', content: data.say, created_at: Date.now() / 1000 });
    if (S.view === 'log') renderLog();
  } catch (e) {
    note(`我没听清：${e.message}`);
  } finally {
    chatBusy = false;
  }
}

/* ---------------- library ---------------- */
function mapLib(row) {
  return { id: String(row.song_id), name: row.song_name, artist: row.artist, album: row.album || '', duration: row.duration || 0, cover: '' };
}

async function loadLibrary(reset) {
  if (S.libBusy) return;
  S.libBusy = true;
  if (reset) { S.lib.offset = 0; S.lib.songs = []; S.lib.total = 0; }
  const q = S.lib.query;
  const url = `/api/library?limit=40&offset=${S.lib.offset}${q ? `&keyword=${encodeURIComponent(q)}` : ''}`;
  try {
    const data = await api(url);
    const rows = (data.songs || []).map(mapLib);
    const seen = new Set(S.lib.songs.map(s => s.id));
    S.lib.songs.push(...rows.filter(s => !seen.has(s.id)));
    S.lib.total = data.total || S.lib.songs.length;
    S.lib.offset += rows.length;
    renderLibrary();
    ensureCovers(S.lib.songs);
  } catch (e) {
    toast(`曲库读取失败：${e.message}`);
  } finally {
    S.libBusy = false;
  }
}

function renderLibrary() {
  const list = $('#libList');
  if (!list) return;
  const q = S.lib.query;
  $('#libTitle').textContent = q ? `“${q}” 的结果` : '2,052 首，装得下所有情绪';
  $('#libSub').textContent = q ? `${S.lib.total} 个匹配` : '按歌名、艺人或专辑搜索。';
  $('#libEmpty').hidden = S.lib.songs.length > 0;
  list.innerHTML = S.lib.songs.map((s, i) => trackHtml(s, -1, i + 1)).join('');
  // Library rows carry no queue index; use a separate data attribute.
  $$('.lib-list .track', list.closest('section')).forEach((el, i) => { el.dataset.lib = String(i); delete el.dataset.i; });
  $('#libMeta').textContent = `SHOWING ${S.lib.songs.length} / ${S.lib.total}`;
  $('#libMore').style.display = S.lib.songs.length >= S.lib.total ? 'none' : '';
}

/* ---------------- log ---------------- */
async function loadLog() {
  S.logLoaded = true;
  try {
    const [hist, msgs] = await Promise.all([
      api('/api/history?limit=80').catch(() => []),
      api('/api/messages?limit=60').catch(() => []),
    ]);
    S.history = (hist || []).map(r => ({ id: String(r.song_id), name: r.song_name, artist: r.artist, at: r.played_at, source: r.source }));
    S.messages = Array.isArray(msgs) ? msgs : [];
    renderLog();
    renderRecent();
    ensureCovers(S.history);
  } catch (e) {
    toast(`记录读取失败：${e.message}`);
  }
}

function renderLog() {
  const list = $('#logList');
  if (!list) return;
  list.innerHTML = S.history.map((r, i) => `<li class="track" data-act="log" data-i="${i}">
    <span class="no">${r.at ? clockOf(r.at) : '—'}</span>
    ${coverStyle(r)}
    <div class="tinfo"><div class="tn">${esc(r.name || '—')}</div><div class="ta">${esc(r.artist || '—')}</div></div>
    <span class="dur">${esc(r.source === 'ncm' ? 'NCM' : (r.source || 'PLAY'))}</span>
  </li>`).join('') || `<li class="empty"><p>还没有播出记录。</p></li>`;
  const chat = $('#chatLog');
  chat.innerHTML = S.messages.map(m => `<div class="bubble ${m.role === 'user' ? 'me' : ''}">
    <div class="meta">${m.role === 'user' ? 'YOU' : 'DJ · AI DJ'}${m.created_at ? ` · ${clockOf(m.created_at)}` : ''}</div>
    <p>${esc(m.content || '')}</p>
  </div>`).join('') || `<div class="bubble"><div class="meta">DJ · AI DJ</div><p>还没有说过话。</p></div>`;
}

/* ---------------- settings ---------------- */
function renderSettings() {
  if (!S.stats) return;
  $('#setLib').textContent = Number(S.stats.total || 0).toLocaleString('en-US');
  $('#setPlays').textContent = Number(S.stats.plays || 0).toLocaleString('en-US');
  $('#setSpeak').checked = S.speak;
  $('#setAuto').checked = S.auto;
  const aiState = $('#aiState'); if (aiState) aiState.textContent = S.speak ? 'ON' : 'OFF';
  const aiCtl = $('#aiCtl'); if (aiCtl) aiCtl.classList.toggle('off', !S.speak);
  const deckAi = $('#ttsToggle'); if (deckAi) deckAi.checked = S.speak;
  $('#setVol').value = Math.round(S.volume * 100);
  $('#setVolVal').textContent = Math.round(S.volume * 100);
  const login = $('#loginLink');
  if (login) login.href = `${location.protocol}//${location.hostname}:3001/qr-login`;
}

/* ---------------- media session ---------------- */
function updateMediaSession() {
  if (!('mediaSession' in navigator) || !current()) return;
  const s = current();
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.name || '',
      artist: s.artist || '',
      album: s.album || "Tender Night Radio",
      artwork: artOf(s) ? [{ src: artOf(s), sizes: '320x320', type: 'image/jpeg' }] : [],
    });
  } catch {}
}

/* ---------------- websocket ---------------- */
let ws = null;
function connectWS() {
  try {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    ws.onclose = () => setTimeout(connectWS, 4000);
    ws.onerror = () => {};
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === 'now-playing' && m.data && m.data.playing !== false) {
        const d = m.data;
        if (current() && String(current().id) === String(d.id)) return;
        const item = mapSong(d);
        if (!S.queue.some(s => String(s.id) === String(d.id))) S.queue.unshift(item);
        S.current = item;
        renderNow(); renderQueue();
      }
      if (m.type === 'recommend' && Date.now() - S.lastRecommendAt > 15000) {
        note(m.say || S.lastSay);
        resolveNames(m.play).then(items => {
          if (!items.length) return;
          const seen = new Set(S.queue.map(s => String(s.id)));
          S.queue.push(...items.filter(s => !seen.has(String(s.id))));
          renderQueue(); renderQueueFull(); saveQueue(); ensureCovers(items);
          toast(`DJ 从另一台设备排了 ${items.length} 首`, 2400);
        });
      }
      if (m.type === 'vip-expired') {
        toast('网易云登录可能过期了，去设置里重新登录', 4200);
      }
    };
  } catch {}
}

/* ---------------- lyrics ---------------- */
function parseLrc(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/);
    if (!m) continue;
    const t = Number(m[1]) * 60 + Number(m[2]) + Number('0.' + (m[3] || 0));
    const content = (m[4] || '').trim();
    if (!content) continue;
    if (/^(作词|作曲|编曲|制作人?|出品|监制|词|曲)\s*[:：]/.test(content)) continue;
    out.push({ t, text: content });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function openLyrics() {
  const s = current();
  if (!s) return;
  $('#lyricsSheet').hidden = false;
  S.sheetOpen = true;
  $('#lyricsSong').textContent = `${s.name || ''}${s.artist ? ` · ${s.artist}` : ''}`;
  $('#lyricsBody').innerHTML = `<div class="lyr cur">正在载入歌词…</div>`;
  try {
    const data = await api(`/api/lyrics/${encodeURIComponent(s.id)}`);
    S.lyric = parseLrc(data.lyric);
    if (!S.lyric.length) { $('#lyricsBody').innerHTML = `<div class="lyr cur">这首歌没有歌词。</div>`; return; }
    $('#lyricsBody').innerHTML = S.lyric.map((l, i) => `<div class="lyr" data-i="${i}">${esc(l.text)}</div>`).join('');
    S.lyricAt = -1;
    syncLyrics(audio.currentTime);
  } catch (e) {
    $('#lyricsBody').innerHTML = `<div class="lyr cur">歌词加载失败：${esc(e.message)}</div>`;
  }
}

function syncLyrics(t) {
  if (!S.sheetOpen || !S.lyric.length) return;
  let idx = -1;
  for (let i = 0; i < S.lyric.length; i++) if (t >= S.lyric[i].t - 0.25) idx = i;
  if (idx < 0 && S.lyric.length) idx = 0;
  if (idx === S.lyricAt) return;
  S.lyricAt = idx;
  $$('#lyricsBody .lyr').forEach((el, i) => {
    el.classList.toggle('cur', i === idx);
    if (i === idx) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

/* ---------------- VU ---------------- */
function initVU() {
  const vu = $('#vu');
  if (!vu || vu.children.length) return;
  vu.innerHTML = Array.from({ length: 64 }, () => '<i></i>').join('');
}
let vuRaf;
function animateVU() {
  cancelAnimationFrame(vuRaf);
  const bars = $$('#vu i');
  if (!bars.length) return;
  let t = 0;
  bars.forEach(b => { if (!b.style.height) b.style.height = '4px'; });
  const loop = () => {
    t += 0.05;
    bars.forEach((b, i) => {
      const live = S.playing;
      const wave = 0.62 + 0.38 * Math.sin(t * 0.8 + i * 0.05);
      const base = live ? 0.22 + 0.72 * Math.abs(Math.sin(t * 1.7 + i * 0.42)) * wave : 0.14 + 0.10 * Math.abs(Math.sin(t * 0.9 + i * 0.7));
      const h = clamp(base * 100, 8, 96);
      b.style.height = `${h}%`;
      b.className = h > 82 ? 'hot' : h > 55 ? 'on' : '';
    });
    vuRaf = requestAnimationFrame(loop);
  };
  loop();
}

/* ---------------- events ---------------- */
function bind() {
  $('#play').addEventListener('click', () => {
    S.speakReady = true;
    togglePlay();
  });
  $('#miniPlay').addEventListener('click', () => { S.speakReady = true; togglePlay(); });
  $('#next').addEventListener('click', () => playNext());
  $('#miniNext').addEventListener('click', () => playNext());
  $('#prev').addEventListener('click', playPrev);

  audio.addEventListener('play', () => { S.playing = true; renderNow(); });
  audio.addEventListener('pause', () => { S.playing = false; renderNow(); });
  audio.addEventListener('ended', () => { S.playing = false; playNext(true); });
  audio.addEventListener('timeupdate', () => setProgress(audio.currentTime, audio.duration || durOf(current())));
  audio.addEventListener('loadedmetadata', () => setProgress(audio.currentTime, audio.duration || durOf(current())));
  audio.addEventListener('error', () => {
    if (audio.src && !audio.src.includes('/api/stream/') && current()) {
      audio.src = `/api/stream/${encodeURIComponent(current().id)}`;
      audio.play().catch(() => {});
    }
  });

  $('#seek').addEventListener('input', (e) => {
    const dur = audio.duration || durOf(current());
    if (dur) { audio.currentTime = Number(e.target.value); setProgress(audio.currentTime, dur); }
  });

  let lastVol = S.volume > 0 ? S.volume : 0.62;
  const setVol = (v) => {
    S.volume = clamp(v, 0, 1);
    audio.volume = S.volume;
    ls.set('vol', S.volume);
    const pct = Math.round(S.volume * 100);
    const vv = $('#volVal'); if (vv) vv.textContent = pct;
    const vd = $('#volDeckVal'); if (vd) vd.textContent = pct;
    const vr = $('#volRange'); if (vr) vr.value = pct;
    const sv = $('#setVol'); if (sv) sv.value = pct;
    const svv = $('#setVolVal'); if (svv) svv.textContent = pct;
    const spk = $('#muteBtn');
    if (spk) {
      spk.classList.toggle('muted', S.volume === 0);
      const use = spk.querySelector('use');
      if (use) use.setAttribute('href', S.volume === 0 ? '#i-mute' : '#i-vol');
      spk.title = S.volume === 0 ? '取消静音' : '静音';
    }
  };
  setVol(S.volume);
  const volRange = $('#volRange');
  if (volRange) volRange.addEventListener('input', (e) => setVol(Number(e.target.value) / 100));
  const muteBtn = $('#muteBtn');
  if (muteBtn) muteBtn.addEventListener('click', () => {
    if (S.volume > 0) { lastVol = S.volume; setVol(0); }
    else setVol(lastVol || 0.62);
  });

  const syncAi = () => {
    const on = !!S.speak;
    const t = $('#ttsToggle'); if (t) t.checked = on;
    const sp = $('#setSpeak'); if (sp) sp.checked = on;
    const st = $('#aiState'); if (st) st.textContent = on ? 'ON' : 'OFF';
    const ctl = $('#aiCtl'); if (ctl) ctl.classList.toggle('off', !on);
  };
  const setSpeakState = (on) => {
    S.speak = !!on;
    ls.set('speak', S.speak);
    syncAi();
    if (S.speak) { S.speakReady = true; speak(S.lastSay || '语音播报已开启。'); }
  };
  syncAi();
  const ttsToggle = $('#ttsToggle');
  if (ttsToggle) ttsToggle.addEventListener('change', (e) => setSpeakState(e.target.checked));

  const deckBatch = $('#deckBatch');
  if (deckBatch) deckBatch.addEventListener('click', () => { if (!S.busy) fetchRecommend({}); });

  $('#askForm').addEventListener('submit', (e) => { e.preventDefault(); sendChat($('#askInput').value); });
  $('#moods').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mood]'); if (!b) return;
    $$('.mood').forEach(m => m.classList.toggle('on', m === b));
    setTimeout(() => b.classList.remove('on'), 1800);
    sendChat(`我现在想听「${b.dataset.mood}」一点的感觉，给我排几首。`);
  });

  $('#tuner').addEventListener('click', () => {
    S.speakReady = true;
    fetchRecommend({ replace: true, autoplay: S.playing, silent: false });
    toast('正在重新调频…', 1500);
  });

  $('#moreBtn').addEventListener('click', () => fetchRecommend({}));
  $('#queueMore').addEventListener('click', () => fetchRecommend({}));
  $('#queueEmptyBtn').addEventListener('click', () => fetchRecommend({ replace: true, autoplay: true }));
  $('#queueClear').addEventListener('click', () => {
    S.queue = []; S.idx = -1; S.current = null;
    audio.pause(); audio.removeAttribute('src'); audio.load();
    renderNow(); renderQueue(); renderQueueFull(); saveQueue();
    toast('队列已清空');
  });

  $('#queue').addEventListener('click', onTrackClick);
  $('#queueFull').addEventListener('click', onTrackClick);
  $('#libList').addEventListener('click', (e) => {
    const row = e.target.closest('.track'); if (!row) return;
    const item = S.lib.songs[Number(row.dataset.lib)];
    if (!item) return;
    S.queue.push(item);
    renderQueue(); saveQueue();
    playIndex(S.queue.length - 1);
  });

  $('#libSearch').addEventListener('input', (e) => {
    clearTimeout(window.__libT);
    window.__libT = setTimeout(() => { S.lib.query = e.target.value.trim(); loadLibrary(true); }, 280);
  });
  $('#libMore').addEventListener('click', () => loadLibrary(false));
  $('#artistChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-artist]'); if (!b) return;
    S.lib.query = b.dataset.artist; $('#libSearch').value = S.lib.query; loadLibrary(true);
  });
  $('#logRefresh').addEventListener('click', () => loadLog());
  $('#logList').addEventListener('click', (e) => {
    const row = e.target.closest('.track'); if (!row) return;
    const item = S.history[Number(row.dataset.i)];
    if (!item) return;
    S.queue.push(item); playIndex(S.queue.length - 1);
  });

  $('#lyricsBtn').addEventListener('click', openLyrics);
  $('#lyricsClose').addEventListener('click', () => { S.sheetOpen = false; $('#lyricsSheet').hidden = true; });
  $('#lyricsSheet').addEventListener('click', (e) => { if (e.target.id === 'lyricsSheet') { S.sheetOpen = false; e.currentTarget.hidden = true; } });

  $('#setSpeak').addEventListener('change', e => setSpeakState(e.target.checked));
  $('#setAuto').addEventListener('change', e => { S.auto = e.target.checked; ls.set('auto', S.auto); });
  $('#setVol').addEventListener('input', e => setVol(Number(e.target.value) / 100));
  $('#setRefresh').addEventListener('click', async () => {
    await Promise.all([loadStats(), loadHistory(), loadWeather()]);
    toast('数据已刷新');
  });

  $$('[data-nav]').forEach(a => a.addEventListener('click', () => { if (S.view === 'now' && a.dataset.nav !== 'now') renderMini(); }));

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input,textarea')) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); S.speakReady = true; togglePlay(); }
    else if (e.key === 'ArrowRight') playNext();
    else if (e.key === 'ArrowLeft') playPrev();
    else if (e.key === '/') { e.preventDefault(); $('#askInput').focus(); }
    else if (e.key === 'Escape') { if (S.sheetOpen) { S.sheetOpen = false; $('#lyricsSheet').hidden = true; } }
  });
}

function onTrackClick(e) {
  const rm = e.target.closest('[data-act="rm"]');
  const row = e.target.closest('.track');
  if (!row) return;
  const i = Number(row.dataset.i);
  if (rm) {
    e.stopPropagation();
    if (i === S.idx) return;
    S.queue.splice(i, 1);
    if (i < S.idx) S.idx--;
    renderQueue(); renderQueueFull(); saveQueue();
    return;
  }
  if (Number.isInteger(i) && i >= 0) playIndex(i);
}

/* ---------------- boot ---------------- */
async function loadStats() {
  try { S.stats = await api('/api/library/stats'); renderStats(); renderSettings(); renderQueue(); }
  catch (e) { console.warn('stats', e.message); }
}
async function loadHistory() {
  try {
    const rows = await api('/api/history?limit=30');
    S.history = (rows || []).map(r => ({ id: String(r.song_id), name: r.song_name, artist: r.artist, at: r.played_at, source: r.source }));
    renderRecent();
    ensureCovers(S.history);
  } catch {}
}
async function loadNow() {
  try {
    const data = await api('/api/now');
    if (data && data.status !== 'idle' && data.id) {
      S.current = mapSong(data);
      if (!S.queue.some(s => String(s.id) === String(S.current.id))) S.queue.unshift(S.current);
      S.idx = S.queue.findIndex(s => String(s.id) === String(S.current.id));
      renderNow();
    }
  } catch {}
}

async function boot() {
  bind();
  initVU();
  route();
  tickClock();
  setInterval(tickClock, 15000);

  // Restore the last queue (refreshing the page should not restart the show).
  const saved = ls.get('queue', null);
  if (saved && Array.isArray(saved.q) && Date.now() - (saved.t || 0) < 12 * 3600e3 && saved.q.length) {
    S.queue = saved.q.filter(Boolean).map(mapSong).filter(s => s && s.id);
    S.idx = clamp(Number(saved.i) ?? -1, -1, S.queue.length - 1);
    S.current = S.queue[S.idx] || S.queue[0] || null;
    if (!S.current) S.idx = -1;
  }

  await Promise.all([loadNow(), loadStats(), loadHistory(), loadWeather()]);
  if (!S.current && S.queue.length) { S.current = S.queue[0]; S.idx = 0; }
  renderNow(); renderQueue(); renderQueueFull();
  if (S.queue.length) ensureCovers([...S.queue, ...S.history]);
  animateVU();
  connectWS();

  if (S.queue.length < 2) {
    // First visit / only a restored current song: let the DJ tune in.
    await fetchRecommend({ replace: true, autoplay: false, silent: true });
  }
}

document.addEventListener('DOMContentLoaded', boot);
})();
