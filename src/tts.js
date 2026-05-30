const { ProxyAgent, fetch } = require('undici');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.join(__dirname, '../cache/tts');
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

const FISH_API_KEY = process.env.FISH_AUDIO_API_KEY;
const FISH_VOICE_ID = process.env.FISH_AUDIO_VOICE_ID || 'default';

const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
const dispatcher = proxyUrl ? new ProxyAgent(proxyUrl) : undefined;

async function synthesize(text) {
  const hash = crypto.createHash('md5').update(text + FISH_VOICE_ID).digest('hex');
  const filePath = path.join(CACHE_DIR, `${hash}.mp3`);

  if (fs.existsSync(filePath)) {
    return `/tts/${hash}.mp3`;
  }

  const opts = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${FISH_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      reference_id: FISH_VOICE_ID,
      format: 'mp3',
      mp3_bitrate: 128,
    }),
    signal: AbortSignal.timeout(30000),
  };
  if (dispatcher) opts.dispatcher = dispatcher;

  const response = await fetch('https://api.fish.audio/v1/tts', opts);

  if (!response.ok) {
    throw new Error(`Fish Audio TTS failed: ${response.status} ${response.statusText}`);
  }

  const buf = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(filePath, buf);
  return `/tts/${hash}.mp3`;
}

module.exports = { synthesize };
