const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '../tim.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch())
  );
  CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    song_id TEXT,
    song_name TEXT,
    artist TEXT,
    played_at INTEGER DEFAULT (unixepoch()),
    source TEXT DEFAULT 'ncm'
  );
  CREATE TABLE IF NOT EXISTS prefs (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

// 消息历史（最近 20 条）
function getMessages(limit = 20) {
  return db.prepare('SELECT role, content FROM messages ORDER BY id DESC LIMIT ?').all(limit).reverse();
}
function addMessage(role, content) {
  db.prepare('INSERT INTO messages (role, content) VALUES (?, ?)').run(role, content);
}

// 播放记录
function addPlay(song) {
  db.prepare('INSERT INTO plays (song_id, song_name, artist) VALUES (?, ?, ?)')
    .run(song.id, song.name, song.artist);
}
function getRecentPlays(limit = 20) {
  return db.prepare('SELECT * FROM plays ORDER BY played_at DESC LIMIT ?').all(limit);
}

// 偏好 key-value
function getPref(key) {
  const row = db.prepare('SELECT value FROM prefs WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : null;
}
function setPref(key, value) {
  db.prepare('INSERT OR REPLACE INTO prefs (key, value) VALUES (?, ?)').run(key, JSON.stringify(value));
}

// 当前播放状态（内存中）
let _nowPlaying = null;
function setNowPlaying(song) { _nowPlaying = song; }
function getNowPlaying() { return _nowPlaying; }

// ====== 本地曲库 ======

function searchLibrary(keyword = '', limit = 50, offset = 0) {
  if (keyword) {
    const like = `%${keyword}%`;
    const songs = db.prepare(
      'SELECT * FROM library WHERE song_name LIKE ? OR artist LIKE ? OR album LIKE ? ORDER BY song_name LIMIT ? OFFSET ?'
    ).all(like, like, like, limit, offset);
    const total = db.prepare(
      'SELECT COUNT(*) as c FROM library WHERE song_name LIKE ? OR artist LIKE ? OR album LIKE ?'
    ).get(like, like, like);
    return { songs, total: total.c };
  }
  const songs = db.prepare('SELECT * FROM library ORDER BY artist, song_name LIMIT ? OFFSET ?').all(limit, offset);
  const total = db.prepare('SELECT COUNT(*) as c FROM library').get();
  return { songs, total: total.c };
}

function getRandomFromLibrary(count = 10, excludeIds = []) {
  const placeholders = excludeIds.map(() => '?').join(',');
  let query = 'SELECT * FROM library';
  if (excludeIds.length > 0) {
    query += ` WHERE song_id NOT IN (${placeholders})`;
  }
  query += ' ORDER BY RANDOM() LIMIT ?';
  return db.prepare(query).all(...excludeIds.map(String), count);
}

function getLibraryStats() {
  const total = db.prepare('SELECT COUNT(*) as c FROM library').get().c;
  const topArtists = db.prepare(
    'SELECT artist, COUNT(*) as cnt FROM library GROUP BY artist ORDER BY cnt DESC LIMIT 30'
  ).all();
  const topAlbums = db.prepare(
    'SELECT album, artist, COUNT(*) as cnt FROM library WHERE album != \'\' GROUP BY album ORDER BY cnt DESC LIMIT 20'
  ).all();
  return { total, topArtists, topAlbums };
}

module.exports = {
  getMessages, addMessage, addPlay, getRecentPlays,
  getPref, setPref, setNowPlaying, getNowPlaying,
  searchLibrary, getRandomFromLibrary, getLibraryStats,
};
