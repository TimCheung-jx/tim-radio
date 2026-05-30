(() => {
  // ── DOM refs ──
  const audio       = document.getElementById('audio');
  const btnPlay     = document.getElementById('btn-play');
  const btnPrev     = document.getElementById('btn-prev');
  const btnNext     = document.getElementById('btn-next');
  const songName    = document.getElementById('song-name');
  const artistName  = document.getElementById('artist-name');
  const progressFill = document.getElementById('progress-fill');
  const timeCurrent  = document.getElementById('time-current');
  const timeTotal    = document.getElementById('time-total');
  const progressBar  = document.getElementById('progress-bar');
  const djSayWrap   = document.getElementById('dj-say-wrap');
  const djSay       = document.getElementById('dj-say');
  const chatInput   = document.getElementById('chat-input');
  const chatSend    = document.getElementById('chat-send');
  const queueList   = document.getElementById('queue-list');
  const queueCount  = document.getElementById('queue-count');
  // historyList removed — Profile is now DJ intro page
  const onAirBadge  = document.getElementById('on-air-badge');
  const playTxt     = document.getElementById('play-txt');
  const mc          = document.getElementById('mainCanvas');
  const shell       = document.getElementById('shell');

  let queue = [];
  let currentIndex = -1;
  let isPlaying = false;
  let djTimer = null;
  let ttsActive = false;
  let pendingSongIndex = -1;
  let recommendPending = false;
  let userHasInteracted = false; // true after first user gesture
  let pendingTTSUrl = null; // saved TTS url from before first interaction

  // ══════════════════════════════════════════
  //  Canvas — Starfield + Firework Particles
  // ══════════════════════════════════════════
  const W = shell.offsetWidth || 380;
  const H = shell.offsetHeight || 820;
  const dpr = window.devicePixelRatio || 1;
  mc.width = W * dpr; mc.height = H * dpr;
  mc.style.width = W + 'px'; mc.style.height = H + 'px';
  const ctx = mc.getContext('2d');
  ctx.scale(dpr, dpr);

  let energy = 0.04;

  // ── Web Audio API — real-time frequency analysis ──
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let audioSourceConnected = false;

  function ensureAudioContext() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;
    freqData = new Uint8Array(analyser.frequencyBinCount);
  }

  function connectAudioSource() {
    if (audioSourceConnected) return;
    try {
      ensureAudioContext();
      const source = audioCtx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      audioSourceConnected = true;
    } catch (e) { console.warn('[AudioCtx]', e.message); }
  }

  function getAudioEnergy() {
    if (!analyser || !freqData) return 0;
    analyser.getByteFrequencyData(freqData);
    // weighted average: bass has more weight
    let sum = 0, weight = 0;
    const len = freqData.length;
    for (let i = 0; i < len; i++) {
      const w = 1 - (i / len) * 0.7; // bass bins get higher weight
      sum += freqData[i] * w;
      weight += w;
    }
    return (sum / weight) / 255; // normalized 0-1
  }

  // Stars
  const stars = Array.from({length: 140}, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: Math.random() * 1.1 + 0.3,
    a: Math.random() * 0.5 + 0.12,
    twinkleSpeed: 0.5 + Math.random() * 2,
    twinkleOffset: Math.random() * Math.PI * 2
  }));

  // Firework particles
  const PARTICLE_COUNT = 200;
  const particles = Array.from({length: PARTICLE_COUNT}, () => ({
    angle: Math.random() * Math.PI * 2,
    baseR: 20 + Math.random() * 65,
    speed: 0.3 + Math.random() * 0.7,
    size: 0.8 + Math.random() * 2.5,
    hue: 190 + Math.random() * 40,
    life: Math.random() * Math.PI * 2,
    trail: []
  }));

  // Nebula blobs
  const blobs = [
    { ox: 0.2, oy: 0.15, r: 0.28, c: [15, 30, 80, 0.16] },
    { ox: 0.8, oy: 0.55, r: 0.22, c: [10, 50, 100, 0.10] },
    { ox: 0.5, oy: 0.80, r: 0.25, c: [20, 40, 90, 0.08] },
  ];

  const vizCX = W / 2;
  const vizCY = 180;

  // Main render loop
  function draw() {
    const t = Date.now() / 1000;
    const realEnergy = isPlaying ? getAudioEnergy() : 0;
    const targetEnergy = isPlaying ? Math.max(0.08, realEnergy) : 0.04;
    energy += (targetEnergy - energy) * 0.18;

    ctx.fillStyle = '#06091a';
    ctx.fillRect(0, 0, W, H);

    // Nebula
    blobs.forEach(b => {
      const g = ctx.createRadialGradient(b.ox * W, b.oy * H, 0, b.ox * W, b.oy * H, b.r * H);
      g.addColorStop(0, `rgba(${b.c.join(',')})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });

    // Stars
    stars.forEach(s => {
      const twinkle = 0.6 + 0.4 * Math.sin(t * s.twinkleSpeed + s.twinkleOffset);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(160,210,240,${(s.a * twinkle).toFixed(2)})`;
      ctx.fill();
    });

    // Core outer glow
    const glowR = 25 + energy * 50;
    const cg = ctx.createRadialGradient(vizCX, vizCY, 0, vizCX, vizCY, glowR);
    cg.addColorStop(0, `rgba(110,193,228,${(0.2 + energy * 0.35).toFixed(2)})`);
    cg.addColorStop(0.5, `rgba(50,130,200,${(0.06 + energy * 0.12).toFixed(2)})`);
    cg.addColorStop(1, 'rgba(6,9,26,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(vizCX, vizCY, glowR, 0, Math.PI * 2); ctx.fill();

    // Core ball
    const coreR = 5 + energy * 9;
    const cg2 = ctx.createRadialGradient(vizCX, vizCY, 0, vizCX, vizCY, coreR);
    cg2.addColorStop(0, `rgba(210,235,255,${(0.8 + energy * 0.2).toFixed(2)})`);
    cg2.addColorStop(0.6, `rgba(110,193,228,${(0.4 + energy * 0.3).toFixed(2)})`);
    cg2.addColorStop(1, 'rgba(40,100,160,0)');
    ctx.fillStyle = cg2;
    ctx.beginPath(); ctx.arc(vizCX, vizCY, coreR, 0, Math.PI * 2); ctx.fill();

    // Particles
    particles.forEach(p => {
      p.life += p.speed * 0.03;
      const wave = Math.sin(p.life + t * p.speed * 2) * 0.5
                 + Math.sin(p.life * 2.3 + t * 1.7) * 0.3
                 + Math.sin(p.life * 0.7 + t * 3.1) * 0.2;
      const stretch = 0.25 + (0.5 + wave * 0.5) * energy;
      const dist = p.baseR * stretch + (energy > 0.55 ? (energy - 0.55) * 50 * Math.random() : 0);
      const wobble = Math.sin(t * 1.5 + p.angle * 3) * 0.05;
      const a = p.angle + wobble + t * 0.06;
      const px = vizCX + Math.cos(a) * dist;
      const py = vizCY + Math.sin(a) * dist;

      p.trail.push({ x: px, y: py });
      if (p.trail.length > 5) p.trail.shift();

      if (p.trail.length > 1) {
        for (let i = 1; i < p.trail.length; i++) {
          const ta = (i / p.trail.length) * 0.25 * energy;
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          ctx.strokeStyle = `hsla(${p.hue},70%,70%,${ta.toFixed(2)})`;
          ctx.lineWidth = p.size * 0.4;
          ctx.stroke();
        }
      }

      const alpha = (0.25 + energy * 0.6) * (0.6 + wave * 0.4);
      const sz = p.size * (0.4 + energy * 0.9);
      ctx.beginPath(); ctx.arc(px, py, sz, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue},75%,72%,${Math.max(0, alpha).toFixed(2)})`;
      ctx.fill();

      if (energy > 0.6 && Math.random() < energy * 0.12) {
        ctx.beginPath(); ctx.arc(px, py, sz * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue},80%,80%,${(0.04 + energy * 0.06).toFixed(2)})`;
        ctx.fill();
      }
    });

    // Core rays at high energy
    if (isPlaying && energy > 0.45) {
      for (let i = 0; i < 8; i++) {
        const ra = (i / 8) * Math.PI * 2 + t * 0.15;
        const rLen = 12 + energy * 50;
        ctx.beginPath();
        ctx.moveTo(vizCX + Math.cos(ra) * (coreR + 2), vizCY + Math.sin(ra) * (coreR + 2));
        ctx.lineTo(vizCX + Math.cos(ra) * rLen, vizCY + Math.sin(ra) * rLen);
        ctx.strokeStyle = `rgba(130,205,240,${(0.04 + energy * 0.07).toFixed(2)})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    requestAnimationFrame(draw);
  }
  draw();

  // ══════════════════════════════════════════
  //  WebSocket
  // ══════════════════════════════════════════
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'now-playing') updateDisplay(msg.data);
    if (msg.type === 'vip-expired') {
      showDJSay('VIP 登录已过期，歌曲只能试听 30 秒。请访问 http://localhost:3001/qr-login 重新扫码登录。');
      return;
    }
    if (msg.type === 'briefing' || msg.type === 'suggest') {
      if (msg.say) showDJSay(msg.say);
      if (msg.audio && userHasInteracted) playTTS(msg.audio);
      else if (msg.audio) pendingTTSUrl = msg.audio;
      if (msg.play?.length) addToQueueFromNames(msg.play);
    }
    // 'recommend' is handled by the fetch response in checkAutoRecommend, skip WS to avoid double-processing
  };

  // Auto-recommend: request new batch when queue is running low
  function checkAutoRecommend() {
    const remaining = queue.length - currentIndex - 1;
    if (remaining <= 2 && !recommendPending) {
      recommendPending = true;
      console.log('[auto-recommend] queue low, requesting new batch');
      fetch('/api/recommend', { method: 'POST' })
        .then(r => r.json())
        .then(data => {
          recommendPending = false;
          if (data.say) showDJSay(data.say);
          if (data.audio && userHasInteracted) playTTS(data.audio);
          else if (data.audio) pendingTTSUrl = data.audio;
          if (data.play?.length) addToQueueFromNames(data.play);
        })
        .catch(() => { recommendPending = false; });
    }
  }

  // ══════════════════════════════════════════
  //  Audio Events
  // ══════════════════════════════════════════
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    progressFill.style.width = (audio.currentTime / audio.duration * 100) + '%';
    timeCurrent.textContent = fmt(audio.currentTime);
    timeTotal.textContent = fmt(audio.duration);
  });
  audio.addEventListener('ended', () => {
    // Only advance if the song actually played a meaningful duration (>30s)
    // to avoid skipping on stream errors
    if (audio.duration && audio.currentTime > 30) {
      next();
      checkAutoRecommend();
    } else if (audio.duration && audio.currentTime > 0) {
      // Short play = likely stream cut off, retry same song
      console.warn('[audio] song ended early at', fmt(audio.currentTime), '/', fmt(audio.duration), '— retrying');
      const idx = currentIndex;
      setTimeout(() => playSong(idx), 1000);
    }
  });
  audio.addEventListener('error', (e) => {
    console.error('[audio] error:', e);
    // Don't auto-skip on error, just log it
  });
  audio.addEventListener('play', () => {
    isPlaying = true;
    connectAudioSource();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    btnPlay.querySelector('.icon-play').style.display = 'none';
    btnPlay.querySelector('.icon-pause').style.display = '';
    playTxt.textContent = 'Pause';
    onAirBadge.classList.remove('idle');
  });
  audio.addEventListener('pause', () => {
    isPlaying = false;
    btnPlay.querySelector('.icon-play').style.display = '';
    btnPlay.querySelector('.icon-pause').style.display = 'none';
    playTxt.textContent = 'Play';
    onAirBadge.classList.add('idle');
  });
  onAirBadge.classList.add('idle');

  progressBar.addEventListener('click', (e) => {
    const pct = (e.clientX - progressBar.getBoundingClientRect().left) / progressBar.offsetWidth;
    if (audio.duration) audio.currentTime = pct * audio.duration;
  });

  // ── Controls ──
  btnPlay.addEventListener('click', () => {
    userHasInteracted = true;
    if (isPlaying) { audio.pause(); return; }
    // If there's a saved DJ intro from before first interaction, play it first
    if (pendingTTSUrl) {
      const url = pendingTTSUrl;
      pendingTTSUrl = null;
      // Set pending song so music starts after TTS
      if (queue.length && currentIndex < 0) pendingSongIndex = 0;
      playTTS(url);
    } else if (audio.src && currentIndex >= 0) {
      audio.play().catch(console.error);
    } else if (queue.length) {
      playSong(currentIndex >= 0 ? currentIndex : 0);
    }
  });
  btnPrev.addEventListener('click', () => { userHasInteracted = true; if (currentIndex > 0) playSong(currentIndex - 1); });
  btnNext.addEventListener('click', () => { userHasInteracted = true; next(); });
  function next() { if (currentIndex < queue.length - 1) playSong(currentIndex + 1); }

  // ══════════════════════════════════════════
  //  TTS (separate Audio object)
  // ══════════════════════════════════════════
  function playTTS(url) {
    ttsActive = true;
    const wasPlaying = !audio.paused;
    if (wasPlaying) audio.pause();

    const tts = new Audio(url);
    tts.play().catch(() => { ttsActive = false; });

    tts.onended = () => {
      ttsActive = false;
      if (pendingSongIndex >= 0) {
        const idx = pendingSongIndex;
        pendingSongIndex = -1;
        playSong(idx);
      } else if (wasPlaying && audio.src) {
        audio.play().catch(console.error);
      }
    };
  }

  // ══════════════════════════════════════════
  //  Play Song
  // ══════════════════════════════════════════
  async function playSong(index) {
    const song = queue[index];
    if (!song) return;
    currentIndex = index;
    updateDisplay(song);
    renderQueue();

    if (ttsActive) {
      pendingSongIndex = index;
      return;
    }

    try {
      const streamUrl = `/api/stream/${song.id}`;
      audio.pause();
      audio.src = streamUrl;
      audio.load();
      audio.play().then(() => console.log('[play]', song.name)).catch(err => console.error('[play] fail:', err));
      fetch('/api/played', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: song.id, name: song.name, artist: song.artist }),
      });
    } catch (err) { console.error('play error', err); }
  }

  function updateDisplay(song) {
    songName.textContent = song.name || 'Standby';
    artistName.textContent = song.artist || "Tim'Radio Broadcast";
  }

  function addToQueue(songs) {
    queue.push(...songs);
    renderQueue();
    if (currentIndex === -1 && userHasInteracted && !ttsActive) {
      playSong(0);
    } else if (currentIndex === -1 && userHasInteracted && ttsActive) {
      // TTS is playing, queue the first song to play after
      currentIndex = 0;
      updateDisplay(songs[0]);
      pendingSongIndex = 0;
    } else if (currentIndex === -1) {
      // No user gesture yet — just show the first song info, don't play
      updateDisplay(songs[0]);
    }
  }

  async function addToQueueFromNames(names) {
    for (const name of names) {
      try {
        const results = await fetch('/api/search', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keyword: name }),
        }).then(r => r.json());
        if (results.length) addToQueue([results[0]]);
      } catch {}
    }
  }

  function showDJSay(text) {
    djSay.textContent = text;
    djSayWrap.style.display = 'block';
    clearTimeout(djTimer);
    djTimer = setTimeout(() => { djSayWrap.style.display = 'none'; }, 15000);
  }

  function renderQueue() {
    if (queueCount) queueCount.textContent = queue.length + ' Tracks';
    queueList.innerHTML = '';
    queue.forEach((s, i) => {
      const li = document.createElement('li');
      if (i === currentIndex) li.classList.add('active');
      li.innerHTML = `<span class="s-index">${i === currentIndex ? '>' : String(i + 1).padStart(2, '0')}</span>
        <div class="s-info"><div class="s-name">${s.name}</div><div class="s-artist">${s.artist}</div></div>`;
      li.addEventListener('click', () => { userHasInteracted = true; playSong(i); });
      queueList.appendChild(li);
    });
  }

  // ══════════════════════════════════════════
  //  Chat
  // ══════════════════════════════════════════
  async function sendChat() {
    const msg = chatInput.value.trim();
    if (!msg) return;
    userHasInteracted = true;
    chatInput.value = '';
    chatInput.disabled = true;
    chatSend.style.opacity = '0.5';
    try {
      const data = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg }),
      }).then(r => r.json());
      if (data.say) showDJSay(data.say);
      if (data.audio) playTTS(data.audio);
      if (data.play?.length) addToQueueFromNames(data.play);
    } catch (err) { console.error(err); }
    finally {
      chatInput.disabled = false;
      chatSend.style.opacity = '1';
      chatInput.focus();
    }
  }

  chatSend.addEventListener('click', sendChat);
  chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

  // ══════════════════════════════════════════
  //  Mood Tags
  // ══════════════════════════════════════════
  document.querySelectorAll('.mood-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      document.querySelectorAll('.mood-tag').forEach(x => x.classList.remove('active'));
      tag.classList.add('active');
    });
  });

  // ══════════════════════════════════════════
  //  Navigation
  // ══════════════════════════════════════════
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.view;
      document.getElementById('view-player').style.display  = v === 'player'  ? 'flex'  : 'none';
      document.getElementById('view-queue').style.display   = v === 'queue'   ? 'block' : 'none';
      document.getElementById('view-profile').style.display = v === 'profile' ? 'block' : 'none';
      if (v === 'profile') loadProfileStats();
    });
  });

  async function loadProfileStats() {
    try {
      const [plays, libStats] = await Promise.all([
        fetch('/api/taste').then(r => r.json()),
        fetch('/api/library/stats').then(r => r.json()).catch(() => ({ total: 0, topArtists: [] })),
      ]);
      const el = (id) => document.getElementById(id);
      el('stat-played').textContent = plays.length;
      const uniqueArtists = new Set(plays.map(p => p.artist).filter(Boolean));
      el('stat-artists').textContent = uniqueArtists.size;
      el('stat-library').textContent = libStats.total || 0;
    } catch {}
  }

  document.getElementById('btn-briefing').addEventListener('click', () => fetch('/api/briefing', { method: 'POST' }));

  function fmt(sec) {
    return `${Math.floor(sec / 60)}:${Math.floor(sec % 60).toString().padStart(2, '0')}`;
  }

  // Handle resize
  window.addEventListener('resize', () => {
    const nw = shell.offsetWidth;
    const nh = shell.offsetHeight;
    mc.width = nw * dpr; mc.height = nh * dpr;
    mc.style.width = nw + 'px'; mc.style.height = nh + 'px';
    ctx.scale(dpr, dpr);
  });

  // ── Weather ──
  async function loadWeather() {
    try {
      const w = await fetch('/api/weather').then(r => r.json());
      const badge = document.getElementById('weather-badge');
      if (badge && w.temp !== undefined) {
        badge.textContent = `${w.description} ${w.temp}°C`;
      }
    } catch {}
  }
  loadWeather();
  setInterval(loadWeather, 30 * 60 * 1000); // refresh every 30 min

  // On page load, auto-request first batch of recommendations
  setTimeout(() => checkAutoRecommend(), 1500);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
