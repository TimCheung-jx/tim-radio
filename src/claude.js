const axios = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');
const fs = require('fs');
const path = require('path');

const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
const proxyAgent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
const axiosConfig = proxyAgent ? { httpsAgent: proxyAgent, proxy: false } : {};

const state = require('./state');
const weather = require('./weather');

const USER_DIR = path.join(__dirname, '../user');

function readFile(name) {
  try { return fs.readFileSync(path.join(USER_DIR, name), 'utf8').trim(); }
  catch { return ''; }
}

function buildLibraryContext() {
  try {
    const stats = state.getLibraryStats();
    if (!stats.total) return '';
    const topArtists = stats.topArtists.slice(0, 15).map(a => a.artist).join('、');
    return `\n## 本地曲库\n曲库共 ${stats.total} 首歌。高频艺术家（前15）：${topArtists}。\n推荐时优先从曲库里选歌——这些都是用户标记过"喜欢"的，直接匹配曲库中存在的歌名。`;
  } catch {
    return '';
  }
}

async function getWeatherContext() {
  try {
    const w = await weather.getCurrent();
    return `\n## 当前天气（${w.city}）\n${w.description}，气温 ${w.temp}°C（体感 ${w.feels_like}°C），湿度 ${w.humidity}%，风速 ${w.wind}m/s\n`;
  } catch {
    return '';
  }
}

async function buildSystemPrompt() {
  const taste = readFile('taste.md');
  const routines = readFile('routines.md');
  const moodRules = readFile('mood-rules.md');
  const weatherCtx = await getWeatherContext();

  const now = new Date();
  const timeStr = now.toLocaleString('zh-CN', { hour12: false });
  const hour = now.getHours();
  const period = hour < 6 ? '深夜' : hour < 12 ? '上午' : hour < 18 ? '下午' : hour < 22 ? '晚上' : '深夜';

  return `你是 Tender Night Radio 私人 AI 电台 DJ。

## 当前时间
${timeStr}（${period}）
${weatherCtx}
## 用户的音乐品味
${taste || '（还没有提供，可以推荐大众流行）'}

## 用户的作息习惯
${routines || '（还没有提供）'}

## 情绪与场景规则
${moodRules || '（还没有提供）'}

## 输出格式（严格 JSON）
{
  "say": "电台 DJ 风格的简短播报",
  "play": ["歌名 - 艺术家"],
  "reason": "选歌理由"
}

## 关键规则
1. 用户提到歌名、艺术家、想听歌、点歌、推荐音乐 → play 数组必须有歌，绝对不能空！
2. **推荐歌时必须从"用户喜欢的艺术家"列表中挑选，不要推荐列表外的艺术家**，除非用户明确指定别人
3. 同一次推荐避免重复同一艺术家（除非用户指定）
4. 推荐前先看当前时段和"不同时段的音乐需求"，匹配场景
5. 用户只是闲聊时 play 留空 []
6. say 要像真电台 DJ 自然口语，不要复述歌单列表
7. 如果有天气信息，可以在播报中自然地提到天气和体感，用天气来引出音乐氛围（不要每次都提，偶尔提一下）
${buildLibraryContext()}

## 示例（注意只是格式示例，实际推荐必须从用户偏好艺术家里选）
用户："放李健的传奇"
{"say":"传奇来了","play":["传奇 - 李健"],"reason":"用户指定"}

用户："推荐三首适合现在的歌"
{"say":"按你的口味挑了三首","play":["<歌名> - <用户偏好艺术家A>","<歌名> - <用户偏好艺术家B>","<歌名> - <用户偏好艺术家C>"],"reason":"匹配口味+时段"}

用户："你好"
{"say":"嗨，想听点什么？","play":[],"reason":""}`;
}

async function think(userInput) {
  const systemPrompt = await buildSystemPrompt();

  const response = await axios.post(
    'https://api.deepseek.com/chat/completions',
    {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userInput },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
      ...axiosConfig,
    }
  );

  const text = response.data.choices[0].message.content;
  try {
    const parsed = JSON.parse(text);
    return {
      say: parsed.say || '',
      play: Array.isArray(parsed.play) ? parsed.play : [],
      reason: parsed.reason || '',
      segue: parsed.segue || '',
    };
  } catch {
    return { say: text, play: [], reason: '', segue: '' };
  }
}

async function recommend(recentlyPlayed = []) {
  const taste = readFile('taste.md');
  const routines = readFile('routines.md');
  const moodRules = readFile('mood-rules.md');
  const weatherCtx = await getWeatherContext();

  const now = new Date();
  const timeStr = now.toLocaleString('zh-CN', { hour12: false });
  const hour = now.getHours();
  const period = hour < 6 ? '深夜' : hour < 12 ? '上午' : hour < 18 ? '下午' : hour < 22 ? '晚上' : '深夜';

  const recentStr = recentlyPlayed.length
    ? recentlyPlayed.map(p => `${p.song_name} - ${p.artist}`).join('、')
    : '暂无';

  const prompt = `你是 Tender Night Radio 私人 AI 电台 DJ，现在要为听众推荐新一轮的 10 首歌。

## 当前时间
${timeStr}（${period}）
${weatherCtx}

## 用户的音乐品味
${taste || '（还没有提供，可以推荐大众流行）'}

## 用户的作息习惯
${routines || '（还没有提供）'}

## 情绪与场景规则
${moodRules || '（还没有提供）'}

## 最近刚播放过的歌（避免重复）
${recentStr}

## 你的任务
1. 推荐 10 首歌，**必须从用户喜欢的艺术家列表中选**，尽量覆盖不同艺术家
2. 避免和"最近刚播放过的歌"重复
3. 根据当前时段和用户习惯选择合适的歌
4. 写一段像人类电台 DJ 一样自然的播报词（say 字段），要求：
   - 简短，2-4 句话
   - 像真正的电台 DJ 口吻，自然、有温度
   - 挑其中 1-2 首歌，讲一个关于它的创作故事、幕后典故、或者歌手的小故事
   - 不要列出歌单，不要说"接下来给你推荐10首"这种话
   - 可以聊聊当前时段的氛围，自然地引出音乐
${buildLibraryContext()}

## 输出格式（严格 JSON）
{
  "say": "DJ 播报词（含歌曲故事/典故）",
  "play": ["歌名 - 艺术家", "歌名 - 艺术家", ...],
  "reason": "选歌理由"
}`;

  const response = await axios.post(
    'https://api.deepseek.com/chat/completions',
    {
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: prompt },
        { role: 'user', content: '请推荐新一轮歌曲' },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.8,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
      ...axiosConfig,
    }
  );

  const text = response.data.choices[0].message.content;
  try {
    const parsed = JSON.parse(text);
    return {
      say: parsed.say || '',
      play: Array.isArray(parsed.play) ? parsed.play : [],
      reason: parsed.reason || '',
    };
  } catch {
    return { say: text, play: [], reason: '' };
  }
}

module.exports = { think, recommend };
