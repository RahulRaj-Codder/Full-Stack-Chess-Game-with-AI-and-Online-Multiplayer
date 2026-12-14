const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'chess.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// ============================================================
// Schema Definition
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS player_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar TEXT NOT NULL DEFAULT '♔',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS player_statistics (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    total_games INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    current_streak INTEGER NOT NULL DEFAULT 0,
    best_streak INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS game_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opponent_username TEXT NOT NULL,
    result TEXT NOT NULL CHECK (result IN ('win', 'loss', 'draw')),
    player_color TEXT NOT NULL CHECK (player_color IN ('w', 'b')),
    game_mode TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    moves_json TEXT NOT NULL DEFAULT '[]',
    pgn TEXT NOT NULL DEFAULT '',
    played_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS puzzle_progress (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    solved_count INTEGER NOT NULL DEFAULT 0,
    puzzle_score INTEGER NOT NULL DEFAULT 0,
    solved_ids TEXT NOT NULL DEFAULT '[]',
    daily_solved_date TEXT NOT NULL DEFAULT ''
  );
`);

// Safe migration for existing game_history tables
const ghCols = db.prepare('PRAGMA table_info(game_history)').all().map(c => c.name);
if (!ghCols.includes('moves_json')) {
  db.exec("ALTER TABLE game_history ADD COLUMN moves_json TEXT NOT NULL DEFAULT '[]';");
}
if (!ghCols.includes('pgn')) {
  db.exec("ALTER TABLE game_history ADD COLUMN pgn TEXT NOT NULL DEFAULT '';");
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_game_history_user_id ON game_history(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
`);

// ============================================================
// Password Hashing (scrypt + timingSafeEqual)
// ============================================================
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

// ============================================================
// User Registration & Authentication
// ============================================================
function registerUser({ username, email, password }) {
  const cleanUser = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existingEmail) return { ok: false, status: 409, message: 'Email is already registered.' };

  const existingUsername = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
  if (existingUsername) return { ok: false, status: 409, message: 'Username is already taken.' };

  const passwordHash = hashPassword(password);
  const avatars = ['♔', '♕', '♖', '♗', '♘'];
  const avatar = avatars[Math.floor(Math.random() * avatars.length)];

  db.exec('BEGIN');
  try {
    const info = db.prepare(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
    ).run(cleanUser, cleanEmail, passwordHash);

    const userId = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO player_profiles (user_id, avatar) VALUES (?, ?)').run(userId, avatar);
    db.prepare('INSERT INTO player_statistics (user_id) VALUES (?)').run(userId);
    db.exec('COMMIT');

    return { ok: true, userId };
  } catch (err) {
    db.exec('ROLLBACK');
    if (String(err.message).includes('UNIQUE')) {
      return { ok: false, status: 409, message: 'Username or email already exists.' };
    }
    throw err;
  }
}

function authenticateUser(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = db.prepare(
    'SELECT id, username, email, password_hash, created_at FROM users WHERE email = ?'
  ).get(cleanEmail);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }

  const profile = db.prepare('SELECT avatar FROM player_profiles WHERE user_id = ?').get(user.id);
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatar: profile ? profile.avatar : '♔',
    created_at: user.created_at
  };
}

// ============================================================
// Sessions
// ============================================================
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return { token, expiresAt };
}

function getUserBySession(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.username, u.email, u.created_at, p.avatar, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN player_profiles p ON p.user_id = u.id
    WHERE s.token = ?
  `).get(token);

  if (!row) return null;
  if (Date.now() > row.expires_at) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    avatar: row.avatar || '♔',
    created_at: row.created_at
  };
}

function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function purgeExpiredSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

// ============================================================
// Profile, Match History, Statistics & Leaderboard
// ============================================================
function getPlayerProfile(userId) {
  const row = db.prepare(`
    SELECT u.id, u.username, u.email, u.created_at,
           p.avatar,
           st.total_games, st.wins, st.losses, st.draws, st.current_streak, st.best_streak
    FROM users u
    JOIN player_profiles p ON p.user_id = u.id
    JOIN player_statistics st ON st.user_id = u.id
    WHERE u.id = ?
  `).get(userId);

  if (!row) return null;
  const winPercentage = row.total_games > 0
    ? Number(((row.wins / row.total_games) * 100).toFixed(1))
    : 0;

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    avatar: row.avatar,
    created_at: row.created_at,
    total_games: row.total_games,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    win_percentage: winPercentage,
    current_streak: row.current_streak,
    best_streak: row.best_streak
  };
}

function getGameHistory(userId, limit = 50) {
  return db.prepare(`
    SELECT id, opponent_username, result, player_color, game_mode, duration_seconds, moves_json, pgn, played_at
    FROM game_history
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(userId, limit);
}

function getGameById(userId, matchId) {
  return db.prepare(`
    SELECT id, opponent_username, result, player_color, game_mode, duration_seconds, moves_json, pgn, played_at
    FROM game_history
    WHERE id = ? AND user_id = ?
  `).get(matchId, userId);
}

function recordMatchForUser({ userId, opponentUsername, result, playerColor, gameMode, durationSeconds, movesJson = '[]', pgn = '' }) {
  if (!userId || !['win', 'loss', 'draw'].includes(result)) return;

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO game_history (user_id, opponent_username, result, player_color, game_mode, duration_seconds, moves_json, pgn)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, opponentUsername, result, playerColor, gameMode, Math.max(0, Math.round(durationSeconds || 0)), movesJson, pgn);

    const stats = db.prepare(
      'SELECT total_games, wins, losses, draws, current_streak, best_streak FROM player_statistics WHERE user_id = ?'
    ).get(userId);

    if (stats) {
      const totalGames = stats.total_games + 1;
      const wins = stats.wins + (result === 'win' ? 1 : 0);
      const losses = stats.losses + (result === 'loss' ? 1 : 0);
      const draws = stats.draws + (result === 'draw' ? 1 : 0);
      const currentStreak = result === 'win' ? stats.current_streak + 1 : 0;
      const bestStreak = Math.max(stats.best_streak, currentStreak);

      db.prepare(`
        UPDATE player_statistics
        SET total_games = ?, wins = ?, losses = ?, draws = ?, current_streak = ?, best_streak = ?
        WHERE user_id = ?
      `).run(totalGames, wins, losses, draws, currentStreak, bestStreak, userId);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getLeaderboard(limit = 25) {
  const rows = db.prepare(`
    SELECT u.username,
           p.avatar,
           st.total_games,
           st.wins,
           st.losses,
           st.draws,
           st.best_streak,
           (st.wins * 3 + st.draws) AS points,
           CASE
             WHEN st.total_games > 0 THEN ROUND((st.wins * 100.0) / st.total_games, 1)
             ELSE 0.0
           END AS win_percentage
    FROM users u
    JOIN player_profiles p ON p.user_id = u.id
    JOIN player_statistics st ON st.user_id = u.id
    ORDER BY points DESC, win_percentage DESC, st.wins DESC, st.total_games DESC, u.id ASC
    LIMIT ?
  `).all(limit);

  return rows.map((r, idx) => ({
    rank: idx + 1,
    username: r.username,
    avatar: r.avatar,
    total_games: r.total_games,
    wins: r.wins,
    draws: r.draws,
    losses: r.losses,
    points: r.points,
    win_percentage: r.win_percentage,
    best_streak: r.best_streak
  }));
}

function getPuzzleProgress(userId) {
  let row = db.prepare('SELECT solved_count, puzzle_score, solved_ids, daily_solved_date FROM puzzle_progress WHERE user_id = ?').get(userId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO puzzle_progress (user_id) VALUES (?)').run(userId);
    row = { solved_count: 0, puzzle_score: 0, solved_ids: '[]', daily_solved_date: '' };
  }
  let solvedIds = [];
  try { solvedIds = JSON.parse(row.solved_ids); } catch (_) {}
  return {
    solved_count: row.solved_count,
    puzzle_score: row.puzzle_score,
    solved_ids: Array.isArray(solvedIds) ? solvedIds : [],
    daily_solved_date: row.daily_solved_date || ''
  };
}

function recordPuzzleSolved(userId, puzzleId, points, isDaily, todayStr) {
  const prog = getPuzzleProgress(userId);
  const cleanId = String(puzzleId || '').trim();
  if (!cleanId) return prog;

  const alreadySolved = prog.solved_ids.includes(cleanId);
  const dailyAlready = isDaily && prog.daily_solved_date === todayStr;

  let nextCount = prog.solved_count;
  let nextScore = prog.puzzle_score;
  const nextIds = [...prog.solved_ids];
  let nextDaily = prog.daily_solved_date;

  if (!alreadySolved) {
    nextIds.push(cleanId);
    nextCount++;
    nextScore += Math.min(50, Math.max(5, Number(points) || 10));
  }
  if (isDaily && !dailyAlready) {
    nextDaily = String(todayStr || '');
    if (alreadySolved) nextScore += 15; // Daily bonus if puzzle was already solved earlier
  }

  db.prepare(`
    UPDATE puzzle_progress
    SET solved_count = ?, puzzle_score = ?, solved_ids = ?, daily_solved_date = ?
    WHERE user_id = ?
  `).run(nextCount, nextScore, JSON.stringify(nextIds), nextDaily, userId);

  return {
    solved_count: nextCount,
    puzzle_score: nextScore,
    solved_ids: nextIds,
    daily_solved_date: nextDaily
  };
}

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  registerUser,
  authenticateUser,
  createSession,
  getUserBySession,
  deleteSession,
  purgeExpiredSessions,
  getPlayerProfile,
  getGameHistory,
  getGameById,
  recordMatchForUser,
  getLeaderboard,
  getPuzzleProgress,
  recordPuzzleSolved
};
