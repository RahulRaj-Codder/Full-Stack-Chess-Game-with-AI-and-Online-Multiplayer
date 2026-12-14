// ============================================================
// Grandmaster Chess - Complete Engine, AI & UI
// ============================================================

const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Piece-Square Tables (from White's perspective, rank 0 = top / rank 8)
const PST = {
  p: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5,  5, 10, 25, 25, 10,  5,  5],
    [0,  0,  0, 20, 20,  0,  0,  0],
    [5, -5,-10,  0,  0,-10, -5,  5],
    [5, 10, 10,-20,-20, 10, 10,  5],
    [0,  0,  0,  0,  0,  0,  0,  0]
  ],
  n: [
    [-50,-40,-30,-30,-30,-30,-40,-50],
    [-40,-20,  0,  0,  0,  0,-20,-40],
    [-30,  0, 10, 15, 15, 10,  0,-30],
    [-30,  5, 15, 20, 20, 15,  5,-30],
    [-30,  0, 15, 20, 20, 15,  0,-30],
    [-30,  5, 10, 15, 15, 10,  5,-30],
    [-40,-20,  0,  5,  5,  0,-20,-40],
    [-50,-40,-30,-30,-30,-30,-40,-50]
  ],
  b: [
    [-20,-10,-10,-10,-10,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5, 10, 10,  5,  0,-10],
    [-10,  5,  5, 10, 10,  5,  5,-10],
    [-10,  0, 10, 10, 10, 10,  0,-10],
    [-10, 10, 10, 10, 10, 10, 10,-10],
    [-10,  5,  0,  0,  0,  0,  5,-10],
    [-20,-10,-10,-10,-10,-10,-10,-20]
  ],
  r: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [5, 10, 10, 10, 10, 10, 10,  5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [0,  0,  0,  5,  5,  0,  0,  0]
  ],
  q: [
    [-20,-10,-10, -5, -5,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5,  5,  5,  5,  0,-10],
    [-5,  0,  5,  5,  5,  5,  0, -5],
    [0,  0,  5,  5,  5,  5,  0, -5],
    [-10,  5,  5,  5,  5,  5,  0,-10],
    [-10,  0,  5,  0,  0,  0,  0,-10],
    [-20,-10,-10, -5, -5,-10,-10,-20]
  ],
  k: [
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-20,-30,-30,-40,-40,-30,-30,-20],
    [-10,-20,-20,-20,-20,-20,-20,-10],
    [20, 20,  0,  0,  0,  0, 20, 20],
    [20, 30, 10,  0,  0, 10, 30, 20]
  ]
};

// Crisp Staunton SVG Pieces
function getPieceSVG(color, type, className = 'piece-svg') {
  const fill = color === 'w' ? '#ffffff' : '#1e293b';
  const stroke = color === 'w' ? '#1e293b' : '#f8fafc';
  const detail = color === 'w' ? '#1e293b' : '#e2e8f0';

  const paths = {
    p: `<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`,
    r: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/>
      <path d="M34 14l-3 3H14l-3-3"/>
      <path d="M31 17v12.5H14V17"/>
      <path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>
      <path d="M11 14h23" fill="none"/>
    </g>`,
    n: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>
      <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/>
      <circle cx="15" cy="15.5" r="1.2" fill="${detail}" stroke="none"/>
    </g>`,
    b: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/>
      <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>
      <circle cx="22.5" cy="8" r="2.5"/>
      <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="${detail}" fill="none"/>
    </g>`,
    q: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="6" cy="12" r="2.5"/><circle cx="14" cy="9" r="2.5"/><circle cx="22.5" cy="8" r="2.5"/><circle cx="31" cy="9" r="2.5"/><circle cx="39" cy="12" r="2.5"/>
      <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/>
      <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>
      <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="${detail}"/>
    </g>`,
    k: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22.5 11.63V6M20 8h5" stroke="${stroke}" fill="none"/>
      <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>
      <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>
      <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke="${detail}"/>
    </g>`
  };

  return `<svg viewBox="0 0 45 45" class="${className}" aria-hidden="true">${paths[type]}</svg>`;
}

// ============================================================
// Audio Helper (Web Audio API)
// ============================================================
let soundEnabled = true;
let audioCtx = null;

function playTone(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;
    if (type === 'move') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.06);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'capture') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.1);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'check') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'gameover') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.1);
      osc.frequency.setValueAtTime(659, now + 0.2);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  } catch (_) {
    // Ignore audio errors if blocked by browser policy
  }
}

// ============================================================
// Chess Engine State & Rules
// ============================================================
let state = null;
let selectedSquare = null;
let legalMovesForSelected = [];
let hintMove = null;
let flipped = false;
let gameMode = 'ai-medium'; // 'pvp' | 'ai-easy' | 'ai-medium' | 'online'
let aiThinking = false;
let aiTimeoutId = null;
let pendingPromotion = null;
let animateNextRender = false;
let lastMoveWasCapture = false;

// Drag-and-Drop State (Mouse & Touch)
let dragState = null; // { fromR, fromC, startX, startY, active, ghostEl, originSvg, legalMoves, hoverSq }

// Online Multiplayer State
let ws = null;
let onlineRoomCode = null;
let myOnlineColor = null;
let onlineReady = false;
let opponentOnline = false;
let onlineOpponentName = null;
let pendingOnlineAction = null;
let activeOnlinePrompt = null; // 'draw' | 'rematch' | null

// Authenticated User State
let currentUser = null;

function saveOnlineSession(roomCode, playerToken) {
  try {
    sessionStorage.setItem('chess-online-session', JSON.stringify({ roomCode, playerToken }));
  } catch (_) {}
}

function clearOnlineSession() {
  try { sessionStorage.removeItem('chess-online-session'); } catch (_) {}
}

function getOnlineSession() {
  try {
    const raw = sessionStorage.getItem('chess-online-session');
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

function setOnlineStatus(text, connected = false) {
  const el = document.getElementById('online-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('connected', connected);
}

function setOpponentBadge(isOnline, label) {
  const badge = document.getElementById('opponent-status-badge');
  if (!badge) return;
  badge.classList.toggle('online', isOnline);
  badge.classList.toggle('offline', !isOnline);
  badge.textContent = label || (isOnline ? '● Opponent Online' : '○ Opponent Offline');
}

function showOnlinePrompt(kind, text) {
  activeOnlinePrompt = kind;
  const banner = document.getElementById('online-prompt-banner');
  const txt = document.getElementById('online-prompt-text');
  if (!banner || !txt) return;
  txt.textContent = text;
  banner.classList.remove('hidden');
}

function hideOnlinePrompt() {
  activeOnlinePrompt = null;
  const banner = document.getElementById('online-prompt-banner');
  if (banner) banner.classList.add('hidden');
}

function renderOnlineControls() {
  const controls = document.getElementById('online-match-controls');
  if (!controls) return;
  const inRoom = gameMode === 'online' && Boolean(onlineRoomCode);
  controls.classList.toggle('hidden', !inRoom);
  if (!inRoom) {
    hideOnlinePrompt();
    return;
  }
  const drawBtn = document.getElementById('btn-offer-draw');
  const resignBtn = document.getElementById('btn-resign');
  const rematchBtn = document.getElementById('btn-rematch');
  const canPlayActions = onlineReady && opponentOnline && !state.gameOver;
  if (drawBtn) drawBtn.classList.toggle('hidden', !canPlayActions);
  if (resignBtn) resignBtn.classList.toggle('hidden', !canPlayActions);
  if (rematchBtn) rematchBtn.classList.toggle('hidden', !(state.gameOver && opponentOnline));
}

function replayMovesFromServer(moveHistory, gameOver, resultText, subResultText) {
  startNewGame();
  for (const m of (moveHistory || [])) {
    executeMove(m, true, true);
  }
  if (gameOver) {
    state.gameOver = true;
    stopTimer();
    state.resultText = resultText || 'Game Over';
    state.subResultText = subResultText || '';
  }
  renderAll();
}

function connectWebSocket() {
  if (location.protocol === 'file:') {
    setOnlineStatus('Run "node server.js" and open http://localhost:3000 to play online.');
    return;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${wsProto}//${location.host}`);

  ws.onopen = () => {
    setOnlineStatus('Connected! Create a room or enter a code to join.');
    if (pendingOnlineAction && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(pendingOnlineAction));
      pendingOnlineAction = null;
      return;
    }
    const saved = getOnlineSession();
    if (saved && saved.roomCode && saved.playerToken && !onlineRoomCode) {
      ws.send(JSON.stringify({ type: 'reconnect', roomCode: saved.roomCode, playerToken: saved.playerToken }));
    }
  };

  ws.onmessage = (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch (_) { return; }

    if (msg.type === 'room_created') {
      onlineRoomCode = msg.roomCode;
      myOnlineColor = msg.color;
      onlineReady = false;
      opponentOnline = false;
      onlineOpponentName = null;
      flipped = false;
      saveOnlineSession(msg.roomCode, msg.playerToken);
      hideOnlinePrompt();
      startNewGame();
      setOpponentBadge(false, '○ Waiting for Opponent');
      setOnlineStatus(`Room: ${onlineRoomCode} — Share this code. Waiting for opponent...`, true);
    } else if (msg.type === 'room_joined') {
      onlineRoomCode = msg.roomCode;
      myOnlineColor = msg.color;
      onlineReady = true;
      opponentOnline = Boolean(msg.opponentOnline);
      onlineOpponentName = msg.opponentUsername || null;
      flipped = myOnlineColor === 'b';
      saveOnlineSession(msg.roomCode, msg.playerToken);
      hideOnlinePrompt();
      replayMovesFromServer(msg.moveHistory, msg.gameOver, msg.resultText, msg.subResultText);
      setOpponentBadge(opponentOnline);
      setOnlineStatus(`Room: ${onlineRoomCode} — Connected as ${myOnlineColor === 'w' ? 'White' : 'Black'}!`, true);
    } else if (msg.type === 'reconnected') {
      onlineRoomCode = msg.roomCode;
      myOnlineColor = msg.color;
      opponentOnline = Boolean(msg.opponentOnline);
      onlineOpponentName = msg.opponentUsername || null;
      onlineReady = opponentOnline || (msg.moveHistory && msg.moveHistory.length > 0);
      flipped = myOnlineColor === 'b';
      hideOnlinePrompt();
      replayMovesFromServer(msg.moveHistory, msg.gameOver, msg.resultText, msg.subResultText);
      setOpponentBadge(opponentOnline);
      setOnlineStatus(`Room: ${onlineRoomCode} — Reconnected as ${myOnlineColor === 'w' ? 'White' : 'Black'}.`, true);
    } else if (msg.type === 'reconnect_failed') {
      clearOnlineSession();
    } else if (msg.type === 'opponent_joined') {
      onlineReady = true;
      opponentOnline = true;
      onlineOpponentName = msg.opponentUsername || null;
      hideOnlinePrompt();
      startNewGame();
      setOpponentBadge(true);
      setOnlineStatus(`Room: ${onlineRoomCode} — Opponent joined! You play as White.`, true);
    } else if (msg.type === 'opponent_status') {
      opponentOnline = Boolean(msg.online);
      if (opponentOnline) onlineReady = true;
      setOpponentBadge(opponentOnline);
      setOnlineStatus(`Room: ${onlineRoomCode} — ${msg.message}`, opponentOnline);
      renderOnlineControls();
    } else if (msg.type === 'opponent_move') {
      hideOnlinePrompt();
      executeMove(msg.move, true);
    } else if (msg.type === 'sync_state') {
      replayMovesFromServer(msg.moveHistory, msg.gameOver, msg.resultText, msg.subResultText);
    } else if (msg.type === 'draw_offered') {
      showOnlinePrompt('draw', 'Opponent offered a Draw. Accept?');
    } else if (msg.type === 'draw_declined') {
      setOnlineStatus(`Room: ${onlineRoomCode} — Draw offer declined.`, true);
    } else if (msg.type === 'rematch_offered') {
      showOnlinePrompt('rematch', 'Opponent wants a Rematch. Accept?');
    } else if (msg.type === 'rematch_declined') {
      setOnlineStatus(`Room: ${onlineRoomCode} — Rematch declined.`, true);
    } else if (msg.type === 'game_ended') {
      hideOnlinePrompt();
      state.gameOver = true;
      stopTimer();
      stopMatchDuration();
      state.resultText = msg.resultText;
      state.subResultText = msg.subResultText;
      playTone('gameover');
      renderAll();
      showResultModal();
    } else if (msg.type === 'new_game') {
      hideOnlinePrompt();
      startNewGame();
      setOnlineStatus(`Room: ${onlineRoomCode} — New game started!`, true);
    } else if (msg.type === 'server_shutdown') {
      onlineReady = false;
      opponentOnline = false;
      stopTimer();
      setOnlineStatus(msg.message || 'Server is shutting down.', false);
      renderOnlineControls();
    } else if (msg.type === 'error') {
      setOnlineStatus(msg.message, false);
    }
  };

  ws.onclose = () => {
    onlineReady = false;
    opponentOnline = false;
    setOpponentBadge(false, '○ Offline');
    renderOnlineControls();
    if (gameMode === 'online') {
      setOnlineStatus('Disconnected from server. Refresh or switch mode.', false);
      showToast('Disconnected from multiplayer server.', 'error');
    }
  };
}

// Board Themes
const BOARD_THEMES = {
  blue:     { light: '#e8edf0', dark: '#4b7399' },
  emerald:  { light: '#eeeed2', dark: '#769656' },
  wood:     { light: '#f0d9b5', dark: '#b58863' },
  midnight: { light: '#cbd5e1', dark: '#334155' }
};

function applyTheme(themeKey) {
  const theme = BOARD_THEMES[themeKey] || BOARD_THEMES.blue;
  document.documentElement.style.setProperty('--sq-light', theme.light);
  document.documentElement.style.setProperty('--sq-dark', theme.dark);
  try { localStorage.setItem('chess-theme', themeKey); } catch (_) {}
}

// Chess Clock / Timer
let timeControlSeconds = 300;
let timers = { w: 300, b: 300 };
let timerInterval = null;
let lastTickTime = null;
let timerStarted = false;

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  lastTickTime = null;
}

function startTimerIfNeeded() {
  if (timeControlSeconds <= 0 || state.gameOver || timerInterval) return;
  timerStarted = true;
  lastTickTime = Date.now();
  timerInterval = setInterval(() => {
    if (state.gameOver || !timerStarted) {
      stopTimer();
      return;
    }
    const now = Date.now();
    const elapsed = (now - lastTickTime) / 1000;
    lastTickTime = now;
    timers[state.turn] = Math.max(0, timers[state.turn] - elapsed);
    renderClocks();

    if (timers[state.turn] <= 0) {
      stopTimer();
      stopMatchDuration();
      state.gameOver = true;
      const winner = state.turn === 'w' ? 'Black' : 'White';
      state.resultText = `Time Out! ${winner} wins`;
      state.subResultText = `${state.turn === 'w' ? 'White' : 'Black'} ran out of time`;
      playTone('gameover');
      renderAll();
      showResultModal();
    }
  }, 200);
}

function formatClock(seconds) {
  const ceilSec = Math.ceil(seconds);
  const mins = Math.floor(ceilSec / 60);
  const secs = ceilSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createInitialState() {
  const backRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));

  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: backRank[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: backRank[c] };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    capturedByWhite: [],
    capturedByBlack: [],
    moveLog: [],
    moveHistory: [],
    lastMove: null,
    gameOver: false,
    resultText: '',
    subResultText: '',
    history: []
  };
}

function cloneBoard(board) {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function findKing(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

function isSquareAttacked(board, targetR, targetC, attackerColor) {
  const pawnDir = attackerColor === 'w' ? 1 : -1;
  // Pawns
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  // Knights
  const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (const [dr, dc] of knightOffsets) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === attackerColor && p.type === 'n') return true;
    }
  }

  // King
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === attackerColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal (Rook / Queen)
  const orthoDirs = [[-1,0],[1,0],[0,-1],[0,1]];
  for (const [dr, dc] of orthoDirs) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Diagonal (Bishop / Queen)
  const diagDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
  for (const [dr, dc] of diagDirs) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

function isKingInCheck(board, color) {
  const king = findKing(board, color);
  if (!king) return false;
  const opp = color === 'w' ? 'b' : 'w';
  return isSquareAttacked(board, king.r, king.c, opp);
}

function generatePseudoMoves(board, r, c, castling, enPassant) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = [];
  const { color, type } = piece;
  const opp = color === 'w' ? 'b' : 'w';

  if (type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRank = color === 'w' ? 6 : 1;
    const promoRank = color === 'w' ? 0 : 7;

    // Single push
    const r1 = r + dir;
    if (inBounds(r1, c) && !board[r1][c]) {
      if (r1 === promoRank) {
        for (const promo of ['q', 'r', 'b', 'n']) {
          moves.push({ fromR: r, fromC: c, toR: r1, toC: c, promotion: promo });
        }
      } else {
        moves.push({ fromR: r, fromC: c, toR: r1, toC: c });
        // Double push
        const r2 = r + 2 * dir;
        if (r === startRank && !board[r2][c]) {
          moves.push({ fromR: r, fromC: c, toR: r2, toC: c, doublePush: true });
        }
      }
    }

    // Captures
    for (const dc of [-1, 1]) {
      const tc = c + dc;
      if (!inBounds(r1, tc)) continue;
      const target = board[r1][tc];
      if (target && target.color === opp) {
        if (r1 === promoRank) {
          for (const promo of ['q', 'r', 'b', 'n']) {
            moves.push({ fromR: r, fromC: c, toR: r1, toC: tc, capture: true, promotion: promo });
          }
        } else {
          moves.push({ fromR: r, fromC: c, toR: r1, toC: tc, capture: true });
        }
      } else if (enPassant && enPassant.r === r1 && enPassant.c === tc) {
        moves.push({ fromR: r, fromC: c, toR: r1, toC: tc, capture: true, enPassant: true });
      }
    }
  } else if (type === 'n') {
    const offsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of offsets) {
      const tr = r + dr, tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const target = board[tr][tc];
      if (!target || target.color === opp) {
        moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, capture: Boolean(target) });
      }
    }
  } else if (type === 'b' || type === 'r' || type === 'q') {
    const dirs = [];
    if (type === 'b' || type === 'q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
    if (type === 'r' || type === 'q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);

    for (const [dr, dc] of dirs) {
      let tr = r + dr, tc = c + dc;
      while (inBounds(tr, tc)) {
        const target = board[tr][tc];
        if (!target) {
          moves.push({ fromR: r, fromC: c, toR: tr, toC: tc });
        } else {
          if (target.color === opp) {
            moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, capture: true });
          }
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
  } else if (type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const tr = r + dr, tc = c + dc;
        if (!inBounds(tr, tc)) continue;
        const target = board[tr][tc];
        if (!target || target.color === opp) {
          moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, capture: Boolean(target) });
        }
      }
    }

    // Castling
    const homeRank = color === 'w' ? 7 : 0;
    if (r === homeRank && c === 4 && !isKingInCheck(board, color)) {
      const kSideFlag = color === 'w' ? castling.wK : castling.bK;
      const qSideFlag = color === 'w' ? castling.wQ : castling.bQ;

      if (kSideFlag && !board[homeRank][5] && !board[homeRank][6]) {
        const rook = board[homeRank][7];
        if (rook && rook.color === color && rook.type === 'r' &&
            !isSquareAttacked(board, homeRank, 5, opp) &&
            !isSquareAttacked(board, homeRank, 6, opp)) {
          moves.push({ fromR: r, fromC: c, toR: homeRank, toC: 6, castle: 'K' });
        }
      }

      if (qSideFlag && !board[homeRank][3] && !board[homeRank][2] && !board[homeRank][1]) {
        const rook = board[homeRank][0];
        if (rook && rook.color === color && rook.type === 'r' &&
            !isSquareAttacked(board, homeRank, 3, opp) &&
            !isSquareAttacked(board, homeRank, 2, opp)) {
          moves.push({ fromR: r, fromC: c, toR: homeRank, toC: 2, castle: 'Q' });
        }
      }
    }
  }

  return moves;
}

function applyMoveToBoard(board, move) {
  const next = cloneBoard(board);
  const piece = next[move.fromR][move.fromC];
  next[move.fromR][move.fromC] = null;

  if (move.enPassant) {
    next[move.fromR][move.toC] = null;
  }

  if (move.castle === 'K') {
    next[move.fromR][5] = next[move.fromR][7];
    next[move.fromR][7] = null;
  } else if (move.castle === 'Q') {
    next[move.fromR][3] = next[move.fromR][0];
    next[move.fromR][0] = null;
  }

  next[move.toR][move.toC] = move.promotion
    ? { color: piece.color, type: move.promotion }
    : piece;

  return next;
}

function getAllLegalMoves(board, color, castling, enPassant) {
  const legal = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;
      const pseudo = generatePseudoMoves(board, r, c, castling, enPassant);
      for (const m of pseudo) {
        const nextBoard = applyMoveToBoard(board, m);
        if (!isKingInCheck(nextBoard, color)) {
          legal.push(m);
        }
      }
    }
  }
  return legal;
}

function squareToAlgebraic(r, c) {
  return 'abcdefgh'[c] + (8 - r);
}

function formatMoveSAN(boardBefore, move, allLegalBefore, boardAfter, oppColor, nextCastling, nextEnPassant) {
  if (move.castle === 'K') return 'O-O';
  if (move.castle === 'Q') return 'O-O-O';

  const piece = boardBefore[move.fromR][move.fromC];
  const dest = squareToAlgebraic(move.toR, move.toC);
  let san = '';

  if (piece.type === 'p') {
    if (move.capture) {
      san += 'abcdefgh'[move.fromC] + 'x';
    }
    san += dest;
    if (move.promotion) {
      san += '=' + move.promotion.toUpperCase();
    }
  } else {
    san += piece.type.toUpperCase();
    // Disambiguation
    const ambiguous = allLegalBefore.filter(m =>
      (m.fromR !== move.fromR || m.fromC !== move.fromC) &&
      m.toR === move.toR && m.toC === move.toC &&
      boardBefore[m.fromR][m.fromC]?.type === piece.type
    );
    if (ambiguous.length > 0) {
      const sameFile = ambiguous.some(m => m.fromC === move.fromC);
      const sameRank = ambiguous.some(m => m.fromR === move.fromR);
      if (!sameFile) {
        san += 'abcdefgh'[move.fromC];
      } else if (!sameRank) {
        san += (8 - move.fromR);
      } else {
        san += squareToAlgebraic(move.fromR, move.fromC);
      }
    }
    if (move.capture) san += 'x';
    san += dest;
  }

  // Check or Checkmate suffix
  const oppMoves = getAllLegalMoves(boardAfter, oppColor, nextCastling, nextEnPassant);
  const inCheck = isKingInCheck(boardAfter, oppColor);
  if (inCheck) {
    san += oppMoves.length === 0 ? '#' : '+';
  }

  return san;
}

function isInsufficientMaterial(board) {
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type !== 'k') pieces.push({ ...p, r, c });
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
  if (pieces.length === 2 && pieces[0].type === 'b' && pieces[1].type === 'b') {
    const sq1 = (pieces[0].r + pieces[0].c) % 2;
    const sq2 = (pieces[1].r + pieces[1].c) % 2;
    if (sq1 === sq2) return true;
  }
  return false;
}

function executeMove(move, isRemote = false, silentReplay = false) {
  const allLegal = getAllLegalMoves(state.board, state.turn, state.castling, state.enPassant);

  // Save snapshot for undo
  state.history.push({
    board: cloneBoard(state.board),
    turn: state.turn,
    castling: { ...state.castling },
    enPassant: state.enPassant ? { ...state.enPassant } : null,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    capturedByWhite: [...state.capturedByWhite],
    capturedByBlack: [...state.capturedByBlack],
    moveLog: [...state.moveLog],
    moveHistory: [...state.moveHistory],
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    gameOver: state.gameOver,
    resultText: state.resultText,
    subResultText: state.subResultText
  });

  const movingPiece = state.board[move.fromR][move.fromC];
  let capturedPiece = state.board[move.toR][move.toC];
  if (move.enPassant) {
    capturedPiece = state.board[move.fromR][move.toC];
  }

  if (capturedPiece) {
    if (state.turn === 'w') state.capturedByWhite.push(capturedPiece.type);
    else state.capturedByBlack.push(capturedPiece.type);
  }

  const nextBoard = applyMoveToBoard(state.board, move);
  const opp = state.turn === 'w' ? 'b' : 'w';

  // Compute updated castling rights & en passant target before SAN
  const nextCastling = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (state.turn === 'w') { nextCastling.wK = false; nextCastling.wQ = false; }
    else { nextCastling.bK = false; nextCastling.bQ = false; }
  }
  if (movingPiece.type === 'r') {
    if (move.fromR === 7 && move.fromC === 0) nextCastling.wQ = false;
    if (move.fromR === 7 && move.fromC === 7) nextCastling.wK = false;
    if (move.fromR === 0 && move.fromC === 0) nextCastling.bQ = false;
    if (move.fromR === 0 && move.fromC === 7) nextCastling.bK = false;
  }
  if (capturedPiece && capturedPiece.type === 'r') {
    if (move.toR === 7 && move.toC === 0) nextCastling.wQ = false;
    if (move.toR === 7 && move.toC === 7) nextCastling.wK = false;
    if (move.toR === 0 && move.toC === 0) nextCastling.bQ = false;
    if (move.toR === 0 && move.toC === 7) nextCastling.bK = false;
  }

  let nextEnPassant = null;
  if (move.doublePush) {
    const dir = state.turn === 'w' ? -1 : 1;
    nextEnPassant = { r: move.fromR + dir, c: move.fromC };
  }

  // Compute SAN before mutating state
  const san = formatMoveSAN(state.board, move, allLegal, nextBoard, opp, nextCastling, nextEnPassant);

  state.board = nextBoard;
  state.castling = nextCastling;
  state.enPassant = nextEnPassant;

  // Clocks
  if (movingPiece.type === 'p' || capturedPiece) state.halfMoveClock = 0;
  else state.halfMoveClock++;

  if (state.turn === 'b') state.fullMoveNumber++;

  state.moveLog.push(san);
  state.moveHistory.push({ ...move });
  state.lastMove = { fromR: move.fromR, fromC: move.fromC, toR: move.toR, toC: move.toC };
  state.turn = opp;

  // Check end-of-game conditions
  const oppLegal = getAllLegalMoves(state.board, opp, state.castling, state.enPassant);
  const inCheck = isKingInCheck(state.board, opp);

  if (oppLegal.length === 0) {
    state.gameOver = true;
    stopTimer();
    stopMatchDuration();
    if (inCheck) {
      const winner = opp === 'w' ? 'Black' : 'White';
      state.resultText = `Checkmate! ${winner} wins`;
      state.subResultText = 'Game over — click New Game to play again';
    } else {
      state.resultText = 'Draw by Stalemate';
      state.subResultText = 'No legal moves remaining';
    }
    if (!silentReplay) {
      playTone('gameover');
      showResultModal();
    }
  } else if (isInsufficientMaterial(state.board)) {
    state.gameOver = true;
    stopTimer();
    stopMatchDuration();
    state.resultText = 'Draw (Insufficient Material)';
    state.subResultText = 'Neither side can force checkmate';
    if (!silentReplay) {
      playTone('gameover');
      showResultModal();
    }
  } else if (state.halfMoveClock >= 100) {
    state.gameOver = true;
    stopTimer();
    stopMatchDuration();
    state.resultText = 'Draw (50-Move Rule)';
    state.subResultText = '50 moves without pawn advance or capture';
    if (!silentReplay) {
      playTone('gameover');
      showResultModal();
    }
  } else if (inCheck) {
    if (!silentReplay) playTone('check');
    startTimerIfNeeded();
    startMatchDuration();
  } else if (capturedPiece) {
    if (!silentReplay) playTone('capture');
    startTimerIfNeeded();
    startMatchDuration();
  } else {
    if (!silentReplay) playTone('move');
    startTimerIfNeeded();
    startMatchDuration();
  }

  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;
  animateNextRender = !silentReplay;
  lastMoveWasCapture = Boolean(capturedPiece);
  if (!silentReplay) renderAll();

  if (gameMode === 'online' && !isRemote && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'move', move }));
  }

  // Trigger AI if applicable
  if (!state.gameOver && isAIMode(gameMode) && state.turn === 'b') {
    startAITurn();
  }
}

// ============================================================
// Advanced AI Engine (Minimax + Alpha-Beta + Iterative Deepening + Web Worker)
// ============================================================
let activeAIWorker = null;
let aiRequestId = 0;

function isAIMode(mode) {
  return mode === 'ai-easy' || mode === 'ai-medium' || mode === 'ai-hard' || mode === 'ai-expert';
}

function cancelAI() {
  aiRequestId++;
  if (aiTimeoutId) {
    clearTimeout(aiTimeoutId);
    aiTimeoutId = null;
  }
  if (activeAIWorker) {
    activeAIWorker.terminate();
    activeAIWorker = null;
  }
  aiThinking = false;
}

function evaluateBoard(board) {
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  const whitePawnsPerFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnsPerFile = [0, 0, 0, 0, 0, 0, 0, 0];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const pstRow = p.color === 'w' ? r : 7 - r;
      let val = PIECE_VALUES[p.type] + PST[p.type][pstRow][c];

      // Center control bonus (d4, d5, e4, e5)
      if ((r === 3 || r === 4) && (c === 3 || c === 4) && p.type !== 'k') {
        val += 14;
      }

      if (p.type === 'b') {
        if (p.color === 'w') whiteBishops++;
        else blackBishops++;
      } else if (p.type === 'p') {
        if (p.color === 'w') whitePawnsPerFile[c]++;
        else blackPawnsPerFile[c]++;
      }

      score += p.color === 'w' ? val : -val;
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 35;
  if (blackBishops >= 2) score -= 35;

  // Doubled pawn penalty
  for (let c = 0; c < 8; c++) {
    if (whitePawnsPerFile[c] > 1) score -= (whitePawnsPerFile[c] - 1) * 15;
    if (blackPawnsPerFile[c] > 1) score += (blackPawnsPerFile[c] - 1) * 15;
  }

  return score;
}

function sameMove(a, b) {
  return a && b && a.fromR === b.fromR && a.fromC === b.fromC &&
    a.toR === b.toR && a.toC === b.toC && a.promotion === b.promotion;
}

function orderMoves(moves, board, pvMove = null) {
  return moves.sort((a, b) => {
    if (pvMove) {
      if (sameMove(a, pvMove)) return -1;
      if (sameMove(b, pvMove)) return 1;
    }
    const attackerA = board[a.fromR][a.fromC];
    const victimA = a.enPassant ? { type: 'p' } : board[a.toR][a.toC];
    const attackerB = board[b.fromR][b.fromC];
    const victimB = b.enPassant ? { type: 'p' } : board[b.toR][b.toC];

    const mvvA = victimA ? (10 * PIECE_VALUES[victimA.type] - PIECE_VALUES[attackerA.type]) : 0;
    const mvvB = victimB ? (10 * PIECE_VALUES[victimB.type] - PIECE_VALUES[attackerB.type]) : 0;

    const scoreA = mvvA + (a.promotion ? 9000 : 0) + (a.castle ? 300 : 0);
    const scoreB = mvvB + (b.promotion ? 9000 : 0) + (b.castle ? 300 : 0);
    return scoreB - scoreA;
  });
}

function advanceSearchState(board, move, color, castling) {
  const moving = board[move.fromR][move.fromC];
  const captured = board[move.toR][move.toC];
  const nextCastling = { ...castling };

  if (moving.type === 'k') {
    if (color === 'w') { nextCastling.wK = false; nextCastling.wQ = false; }
    else { nextCastling.bK = false; nextCastling.bQ = false; }
  }
  if (moving.type === 'r') {
    if (move.fromR === 7 && move.fromC === 0) nextCastling.wQ = false;
    if (move.fromR === 7 && move.fromC === 7) nextCastling.wK = false;
    if (move.fromR === 0 && move.fromC === 0) nextCastling.bQ = false;
    if (move.fromR === 0 && move.fromC === 7) nextCastling.bK = false;
  }
  if (captured && captured.type === 'r') {
    if (move.toR === 7 && move.toC === 0) nextCastling.wQ = false;
    if (move.toR === 7 && move.toC === 7) nextCastling.wK = false;
    if (move.toR === 0 && move.toC === 0) nextCastling.bQ = false;
    if (move.toR === 0 && move.toC === 7) nextCastling.bK = false;
  }

  let nextEnPassant = null;
  if (move.doublePush) {
    nextEnPassant = { r: move.fromR + (color === 'w' ? -1 : 1), c: move.fromC };
  }

  return { nextCastling, nextEnPassant };
}

function minimax(board, depth, alpha, beta, maximizingWhite, castling, enPassant, deadline) {
  if (deadline && Date.now() >= deadline) {
    throw new Error('AI_TIMEOUT');
  }

  const color = maximizingWhite ? 'w' : 'b';
  const moves = getAllLegalMoves(board, color, castling, enPassant);

  if (moves.length === 0) {
    if (isKingInCheck(board, color)) {
      return maximizingWhite ? -100000 - depth : 100000 + depth;
    }
    return 0; // Stalemate
  }

  if (depth === 0) {
    return evaluateBoard(board);
  }

  const filteredMoves = orderMoves(
    moves.filter(m => !m.promotion || m.promotion === 'q'),
    board
  );

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const m of filteredMoves) {
      const nextBoard = applyMoveToBoard(board, m);
      const { nextCastling, nextEnPassant } = advanceSearchState(board, m, 'w', castling);
      const ev = minimax(nextBoard, depth - 1, alpha, beta, false, nextCastling, nextEnPassant, deadline);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const m of filteredMoves) {
      const nextBoard = applyMoveToBoard(board, m);
      const { nextCastling, nextEnPassant } = advanceSearchState(board, m, 'b', castling);
      const ev = minimax(nextBoard, depth - 1, alpha, beta, true, nextCastling, nextEnPassant, deadline);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function findBestMoveIterative(board, color, castling, enPassant, difficulty) {
  const legal = getAllLegalMoves(board, color, castling, enPassant)
    .filter(m => !m.promotion || m.promotion === 'q');
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  const config = {
    'ai-easy':   { maxDepth: 1, timeBudget: 150 },
    'ai-medium': { maxDepth: 3, timeBudget: 450 },
    'ai-hard':   { maxDepth: 4, timeBudget: 1000 },
    'ai-expert': { maxDepth: 5, timeBudget: 1800 }
  }[difficulty] || { maxDepth: 3, timeBudget: 450 };

  const maximizing = color === 'w';
  const deadline = Date.now() + config.timeBudget;
  let bestMove = legal[0];
  let bestDepthScores = [];

  for (let depth = 1; depth <= config.maxDepth; depth++) {
    let iterBestMove = bestMove;
    let iterBestScore = maximizing ? -Infinity : Infinity;
    const iterScores = [];
    const ordered = orderMoves([...legal], board, bestMove);

    try {
      for (const m of ordered) {
        const nextBoard = applyMoveToBoard(board, m);
        const { nextCastling, nextEnPassant } = advanceSearchState(board, m, color, castling);
        const score = minimax(
          nextBoard,
          depth - 1,
          -Infinity,
          Infinity,
          !maximizing,
          nextCastling,
          nextEnPassant,
          depth === 1 ? null : deadline
        );
        iterScores.push({ move: m, score });
        if (maximizing ? score > iterBestScore : score < iterBestScore) {
          iterBestScore = score;
          iterBestMove = m;
        }
      }
      bestMove = iterBestMove;
      bestDepthScores = iterScores;
      // Stop early if forced checkmate found
      if (Math.abs(iterBestScore) >= 90000) break;
    } catch (err) {
      if (err && err.message === 'AI_TIMEOUT') break;
      throw err;
    }
  }

  // Easy mode: pick randomly among moves within 85 centipawns of best for beginner-friendly play
  if (difficulty === 'ai-easy' && bestDepthScores.length > 1) {
    bestDepthScores.sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);
    const topScore = bestDepthScores[0].score;
    const pool = bestDepthScores.filter(item => Math.abs(item.score - topScore) <= 85);
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  return bestMove;
}

function createAIWorkerURL() {
  const workerSource = [
    `const PIECE_VALUES = ${JSON.stringify(PIECE_VALUES)};`,
    `const PST = ${JSON.stringify(PST)};`,
    cloneBoard.toString(),
    inBounds.toString(),
    findKing.toString(),
    isSquareAttacked.toString(),
    isKingInCheck.toString(),
    generatePseudoMoves.toString(),
    applyMoveToBoard.toString(),
    getAllLegalMoves.toString(),
    evaluateBoard.toString(),
    sameMove.toString(),
    orderMoves.toString(),
    advanceSearchState.toString(),
    minimax.toString(),
    findBestMoveIterative.toString(),
    `self.onmessage = function(e) {
      const { requestId, board, color, castling, enPassant, difficulty } = e.data;
      const move = findBestMoveIterative(board, color, castling, enPassant, difficulty);
      self.postMessage({ requestId, move });
    };`
  ].join('\n');

  const blob = new Blob([workerSource], { type: 'application/javascript' });
  return URL.createObjectURL(blob);
}

let aiWorkerURL = null;

function startAITurn() {
  cancelAI();
  aiThinking = true;
  const reqId = aiRequestId;
  const difficulty = gameMode;
  renderStatus();

  const snapshot = {
    board: cloneBoard(state.board),
    castling: { ...state.castling },
    enPassant: state.enPassant ? { ...state.enPassant } : null
  };

  aiTimeoutId = setTimeout(() => {
    aiTimeoutId = null;
    if (reqId !== aiRequestId || state.gameOver || state.turn !== 'b') return;

    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        if (!aiWorkerURL) aiWorkerURL = createAIWorkerURL();
        const worker = new Worker(aiWorkerURL);
        activeAIWorker = worker;

        worker.onmessage = (ev) => {
          worker.terminate();
          if (activeAIWorker === worker) activeAIWorker = null;
          if (ev.data.requestId !== aiRequestId || state.gameOver || state.turn !== 'b') return;
          aiThinking = false;
          if (ev.data.move) executeMove(ev.data.move);
          else renderStatus();
        };

        worker.onerror = () => {
          worker.terminate();
          if (activeAIWorker === worker) activeAIWorker = null;
          if (reqId !== aiRequestId || state.gameOver || state.turn !== 'b') return;
          const fallbackMove = findBestMoveIterative(snapshot.board, 'b', snapshot.castling, snapshot.enPassant, difficulty);
          aiThinking = false;
          if (fallbackMove) executeMove(fallbackMove);
          else renderStatus();
        };

        worker.postMessage({
          requestId: reqId,
          board: snapshot.board,
          color: 'b',
          castling: snapshot.castling,
          enPassant: snapshot.enPassant,
          difficulty
        });
        return;
      } catch (_) {
        // Fall through to synchronous fallback
      }
    }

    const move = findBestMoveIterative(snapshot.board, 'b', snapshot.castling, snapshot.enPassant, difficulty);
    aiThinking = false;
    if (move) executeMove(move);
    else renderStatus();
  }, 180);
}

// ============================================================
// UI Rendering & Interaction
// ============================================================
const boardEl = document.getElementById('chessboard');
const statusCardEl = document.getElementById('status-card');
const turnIndicatorEl = document.getElementById('turn-indicator');
const subStatusEl = document.getElementById('sub-status');
const moveListEl = document.getElementById('move-list');
const moveCountEl = document.getElementById('move-count');
const promoModalEl = document.getElementById('promotion-modal');
const promoChoicesEl = document.getElementById('promotion-choices');

function canInteractWithBoard() {
  if (state.gameOver || aiThinking || pendingPromotion) return false;
  if (isAIMode(gameMode) && state.turn === 'b') return false;
  if (gameMode === 'online' && (!onlineReady || state.turn !== myOnlineColor)) return false;
  return true;
}

function cleanupDrag() {
  if (!dragState) return;
  if (dragState.ghostEl && dragState.ghostEl.parentNode) {
    dragState.ghostEl.parentNode.removeChild(dragState.ghostEl);
  }
  if (dragState.originSvg) {
    dragState.originSvg.classList.remove('dragging-origin');
  }
  if (dragState.hoverSq) {
    dragState.hoverSq.classList.remove('drop-target');
  }
  dragState = null;
}

function renderBoard() {
  cleanupDrag();
  boardEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  const inCheckColor = isKingInCheck(state.board, state.turn) ? state.turn : null;
  const shouldAnimate = animateNextRender;
  const wasCapture = lastMoveWasCapture;
  animateNextRender = false;

  for (let viewR = 0; viewR < 8; viewR++) {
    for (let viewC = 0; viewC < 8; viewC++) {
      const r = flipped ? 7 - viewR : viewR;
      const c = flipped ? 7 - viewC : viewC;

      const sq = document.createElement('div');
      sq.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
      sq.dataset.r = r;
      sq.dataset.c = c;

      // Coordinates on outer edges
      if (viewC === 0) {
        const rankLabel = document.createElement('span');
        rankLabel.className = 'coord-rank';
        rankLabel.textContent = 8 - r;
        sq.appendChild(rankLabel);
      }
      if (viewR === 7) {
        const fileLabel = document.createElement('span');
        fileLabel.className = 'coord-file';
        fileLabel.textContent = 'abcdefgh'[c];
        sq.appendChild(fileLabel);
      }

      if (state.lastMove && ((state.lastMove.fromR === r && state.lastMove.fromC === c) || (state.lastMove.toR === r && state.lastMove.toC === c))) {
        sq.classList.add('last-move');
      }

      if (hintMove) {
        if (hintMove.fromR === r && hintMove.fromC === c) sq.classList.add('hint-from');
        if (hintMove.toR === r && hintMove.toC === c) sq.classList.add('hint-to');
      }

      if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) {
        sq.classList.add('selected');
      }

      const piece = state.board[r][c];
      if (piece && piece.type === 'k' && piece.color === inCheckColor) {
        sq.classList.add('in-check');
      }

      const legalMatch = legalMovesForSelected.find(m => m.toR === r && m.toC === c);
      if (legalMatch) {
        sq.classList.add(legalMatch.capture ? 'legal-capture' : 'legal-empty');
      }

      if (piece) {
        let pieceClass = 'piece-svg';
        if (shouldAnimate && state.lastMove && state.lastMove.toR === r && state.lastMove.toC === c) {
          pieceClass += wasCapture ? ' capture-animate' : ' piece-animate';
        }
        sq.insertAdjacentHTML('beforeend', getPieceSVG(piece.color, piece.type, pieceClass));
      }

      sq.addEventListener('pointerdown', (e) => handleSquarePointerDown(e, r, c, sq));
      frag.appendChild(sq);
    }
  }
  boardEl.appendChild(frag);
}

function handleSquarePointerDown(e, r, c, sqEl) {
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  if (!canInteractWithBoard()) return;

  const piece = state.board[r][c];
  const isLegalDest = legalMovesForSelected.some(m => m.toR === r && m.toC === c);

  // If clicking a legal destination for already-selected piece, let pointerup trigger click-to-move
  if (isLegalDest || !piece || piece.color !== state.turn) {
    dragState = {
      fromR: r,
      fromC: c,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      canDrag: false
    };
    return;
  }

  // Starting on own piece: prepare both click-selection and potential drag
  hintMove = null;
  const allLegal = getAllLegalMoves(state.board, state.turn, state.castling, state.enPassant);
  const pieceMoves = allLegal.filter(m => m.fromR === r && m.fromC === c);

  dragState = {
    fromR: r,
    fromC: c,
    startX: e.clientX,
    startY: e.clientY,
    active: false,
    canDrag: true,
    piece,
    sqEl,
    originSvg: sqEl.querySelector('.piece-svg'),
    legalMoves: pieceMoves,
    ghostEl: null,
    hoverSq: null
  };
}

window.addEventListener('pointermove', (e) => {
  if (!dragState || !dragState.canDrag) return;

  const dx = e.clientX - dragState.startX;
  const dy = e.clientY - dragState.startY;

  if (!dragState.active) {
    if (Math.hypot(dx, dy) < 6) return;
    dragState.active = true;

    // Show legal moves for dragged piece
    selectedSquare = { r: dragState.fromR, c: dragState.fromC };
    legalMovesForSelected = dragState.legalMoves;

    // Highlight squares directly without rebuilding DOM
    boardEl.querySelectorAll('.square').forEach(sq => {
      const sr = Number(sq.dataset.r);
      const sc = Number(sq.dataset.c);
      sq.classList.toggle('selected', sr === dragState.fromR && sc === dragState.fromC);
      sq.classList.remove('legal-empty', 'legal-capture', 'hint-from', 'hint-to');
      const m = dragState.legalMoves.find(mv => mv.toR === sr && mv.toC === sc);
      if (m) sq.classList.add(m.capture ? 'legal-capture' : 'legal-empty');
    });

    if (dragState.originSvg) {
      dragState.originSvg.classList.add('dragging-origin');
    }

    const rect = dragState.sqEl.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = `${rect.width * 0.95}px`;
    ghost.style.height = `${rect.height * 0.95}px`;
    ghost.innerHTML = getPieceSVG(dragState.piece.color, dragState.piece.type, '');
    ghost.querySelector('svg').style.width = '100%';
    ghost.querySelector('svg').style.height = '100%';
    document.body.appendChild(ghost);
    dragState.ghostEl = ghost;
  }

  if (dragState.ghostEl) {
    const w = parseFloat(dragState.ghostEl.style.width);
    const h = parseFloat(dragState.ghostEl.style.height);
    dragState.ghostEl.style.transform = `translate3d(${e.clientX - w / 2}px, ${e.clientY - h / 2}px, 0) scale(1.08)`;
  }

  // Highlight legal drop target under pointer
  const targetEl = document.elementFromPoint(e.clientX, e.clientY);
  const sqTarget = targetEl ? targetEl.closest('.square') : null;
  if (dragState.hoverSq && dragState.hoverSq !== sqTarget) {
    dragState.hoverSq.classList.remove('drop-target');
    dragState.hoverSq = null;
  }
  if (sqTarget) {
    const tr = Number(sqTarget.dataset.r);
    const tc = Number(sqTarget.dataset.c);
    const isLegal = dragState.legalMoves.some(m => m.toR === tr && m.toC === tc);
    if (isLegal) {
      sqTarget.classList.add('drop-target');
      dragState.hoverSq = sqTarget;
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (!dragState) return;
  const current = dragState;

  if (!current.active) {
    cleanupDrag();
    handleSquareClick(current.fromR, current.fromC);
    return;
  }

  const targetEl = document.elementFromPoint(e.clientX, e.clientY);
  const sqTarget = targetEl ? targetEl.closest('.square') : null;
  cleanupDrag();

  if (sqTarget) {
    const toR = Number(sqTarget.dataset.r);
    const toC = Number(sqTarget.dataset.c);
    const matchingMoves = current.legalMoves.filter(m => m.toR === toR && m.toC === toC);
    if (matchingMoves.length > 0) {
      if (matchingMoves.some(m => m.promotion)) {
        openPromotionModal(matchingMoves);
      } else {
        executeMove(matchingMoves[0]);
      }
      return;
    }
  }

  // Invalid drop: snap back and clear drag selection
  selectedSquare = null;
  legalMovesForSelected = [];
  renderBoard();
});

window.addEventListener('pointercancel', () => {
  if (!dragState) return;
  const wasActive = dragState.active;
  cleanupDrag();
  if (wasActive) {
    selectedSquare = null;
    legalMovesForSelected = [];
    renderBoard();
  }
});

function handleSquareClick(r, c) {
  if (!canInteractWithBoard()) return;

  // Check if clicking a legal destination for currently selected piece
  const matchingMoves = legalMovesForSelected.filter(m => m.toR === r && m.toC === c);
  if (matchingMoves.length > 0) {
    if (matchingMoves.some(m => m.promotion)) {
      openPromotionModal(matchingMoves);
    } else {
      executeMove(matchingMoves[0]);
    }
    return;
  }

  const clickedPiece = state.board[r][c];
  hintMove = null;
  if (clickedPiece && clickedPiece.color === state.turn) {
    if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) {
      selectedSquare = null;
      legalMovesForSelected = [];
    } else {
      selectedSquare = { r, c };
      const allLegal = getAllLegalMoves(state.board, state.turn, state.castling, state.enPassant);
      legalMovesForSelected = allLegal.filter(m => m.fromR === r && m.fromC === c);
    }
    renderBoard();
  } else {
    selectedSquare = null;
    legalMovesForSelected = [];
    renderBoard();
  }
}

function openPromotionModal(promoMoves) {
  pendingPromotion = promoMoves;
  promoChoicesEl.innerHTML = '';
  const color = state.turn;

  for (const type of ['q', 'r', 'b', 'n']) {
    const move = promoMoves.find(m => m.promotion === type);
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = getPieceSVG(color, type, '');
    btn.addEventListener('click', () => {
      promoModalEl.classList.add('hidden');
      pendingPromotion = null;
      executeMove(move);
    });
    promoChoicesEl.appendChild(btn);
  }

  promoModalEl.classList.remove('hidden');
}

function renderStatus() {
  const inCheckNow = !state.gameOver && isKingInCheck(state.board, state.turn);
  statusCardEl.classList.toggle('game-over', state.gameOver);
  statusCardEl.classList.toggle('in-check-status', inCheckNow);

  const quickActions = document.getElementById('gameover-quick-actions');
  if (quickActions) quickActions.classList.toggle('hidden', !state.gameOver);

  if (state.gameOver) {
    turnIndicatorEl.innerHTML = `<span>🏆 ${state.resultText}</span>`;
    subStatusEl.textContent = state.subResultText;
  } else {
    const colorName = state.turn === 'w' ? 'White' : 'Black';
    const dotClass = state.turn === 'w' ? 'white' : 'black';
    turnIndicatorEl.innerHTML = `<span class="turn-dot ${dotClass}"></span><span>${colorName}'s turn</span>`;

    if (aiThinking) {
      const diffLabels = {
        'ai-easy': 'Easy',
        'ai-medium': 'Medium',
        'ai-hard': 'Hard',
        'ai-expert': 'Expert'
      };
      subStatusEl.textContent = `AI (${diffLabels[gameMode] || 'AI'}) is thinking...`;
    } else if (inCheckNow) {
      subStatusEl.textContent = `⚠ ${colorName} is in Check!`;
    } else {
      subStatusEl.textContent = 'Drag or click a piece to move';
    }
  }
}

function renderPlayerBars() {
  const topIsWhite = flipped;
  const topBar = document.getElementById('top-player-bar');
  const bottomBar = document.getElementById('bottom-player-bar');

  const topColor = topIsWhite ? 'w' : 'b';
  const bottomColor = topIsWhite ? 'b' : 'w';

  topBar.classList.toggle('active-turn', !state.gameOver && state.turn === topColor);
  bottomBar.classList.toggle('active-turn', !state.gameOver && state.turn === bottomColor);

  let whiteLabel = 'White';
  let blackLabel = 'Black';
  if (isAIMode(gameMode)) {
    const diffNames = {
      'ai-easy': 'Easy',
      'ai-medium': 'Medium',
      'ai-hard': 'Hard',
      'ai-expert': 'Expert'
    };
    whiteLabel = currentUser ? `${currentUser.username} (You)` : 'White (You)';
    blackLabel = `Black (AI - ${diffNames[gameMode]})`;
  } else if (gameMode === 'online') {
    const myLabel = currentUser ? `${currentUser.username} (You)` : 'You';
    const oppLabel = onlineOpponentName || 'Opponent';
    whiteLabel = myOnlineColor === 'w' ? myLabel : oppLabel;
    blackLabel = myOnlineColor === 'b' ? myLabel : oppLabel;
  }

  document.getElementById('top-player-name').textContent = topIsWhite ? whiteLabel : blackLabel;
  document.getElementById('bottom-player-name').textContent = topIsWhite ? blackLabel : whiteLabel;

  const topColorTag = document.getElementById('top-color-tag');
  const bottomColorTag = document.getElementById('bottom-color-tag');
  topColorTag.textContent = topIsWhite ? 'White' : 'Black';
  topColorTag.className = `player-color-tag ${topIsWhite ? 'white' : 'black'}`;
  bottomColorTag.textContent = topIsWhite ? 'Black' : 'White';
  bottomColorTag.className = `player-color-tag ${topIsWhite ? 'black' : 'white'}`;

  document.getElementById('top-turn-pill').classList.toggle('hidden', state.gameOver || state.turn !== topColor);
  document.getElementById('bottom-turn-pill').classList.toggle('hidden', state.gameOver || state.turn !== bottomColor);

  topBar.querySelector('.player-avatar').className = `player-avatar ${topIsWhite ? 'white-avatar' : 'black-avatar'}`;
  topBar.querySelector('.player-avatar').textContent = topIsWhite ? '♔' : '♚';
  bottomBar.querySelector('.player-avatar').className = `player-avatar ${topIsWhite ? 'black-avatar' : 'white-avatar'}`;
  bottomBar.querySelector('.player-avatar').textContent = topIsWhite ? '♚' : '♔';

  const order = { q: 1, r: 2, b: 3, n: 4, p: 5 };
  const sortCap = arr => [...arr].sort((a, b) => order[a] - order[b]);

  const whiteCapHTML = sortCap(state.capturedByWhite).map(t => getPieceSVG('b', t, 'captured-piece-svg')).join('');
  const blackCapHTML = sortCap(state.capturedByBlack).map(t => getPieceSVG('w', t, 'captured-piece-svg')).join('');

  document.getElementById('top-captured').innerHTML = topIsWhite ? whiteCapHTML : blackCapHTML;
  document.getElementById('bottom-captured').innerHTML = topIsWhite ? blackCapHTML : whiteCapHTML;

  // Material advantage
  const matVal = arr => arr.reduce((sum, t) => sum + PIECE_VALUES[t] / 100, 0);
  const diff = Math.round(matVal(state.capturedByWhite) - matVal(state.capturedByBlack));

  const whiteMat = diff > 0 ? `+${diff}` : '';
  const blackMat = diff < 0 ? `+${Math.abs(diff)}` : '';

  document.getElementById('top-material').textContent = topIsWhite ? whiteMat : blackMat;
  document.getElementById('bottom-material').textContent = topIsWhite ? blackMat : whiteMat;
}

function renderMoveHistory() {
  moveListEl.innerHTML = '';
  for (let i = 0; i < state.moveLog.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const num = Math.floor(i / 2) + 1;
    const wMove = state.moveLog[i] || '';
    const bMove = state.moveLog[i + 1] || '';
    row.innerHTML = `<span class="move-num">${num}.</span><span class="move-san">${wMove}</span><span class="move-san">${bMove}</span>`;
    moveListEl.appendChild(row);
  }
  moveCountEl.textContent = `${state.moveLog.length} move${state.moveLog.length === 1 ? '' : 's'}`;
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

function renderClocks() {
  const topClockEl = document.getElementById('top-clock');
  const bottomClockEl = document.getElementById('bottom-clock');

  if (timeControlSeconds <= 0) {
    topClockEl.classList.add('hidden');
    bottomClockEl.classList.add('hidden');
    return;
  }

  topClockEl.classList.remove('hidden');
  bottomClockEl.classList.remove('hidden');

  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  topClockEl.textContent = formatClock(timers[topColor]);
  bottomClockEl.textContent = formatClock(timers[bottomColor]);

  topClockEl.classList.toggle('clock-active', !state.gameOver && timerStarted && state.turn === topColor);
  bottomClockEl.classList.toggle('clock-active', !state.gameOver && timerStarted && state.turn === bottomColor);

  topClockEl.classList.toggle('clock-low', timers[topColor] <= 30 && timers[topColor] > 0);
  bottomClockEl.classList.toggle('clock-low', timers[bottomColor] <= 30 && timers[bottomColor] > 0);
}

function renderAll() {
  renderBoard();
  renderStatus();
  renderPlayerBars();
  renderClocks();
  renderMoveHistory();
  renderOnlineControls();
}

function showHint() {
  if (!canInteractWithBoard()) return;

  const bestMove = findBestMoveIterative(state.board, state.turn, state.castling, state.enPassant, 'ai-medium');
  if (!bestMove) return;

  hintMove = bestMove;
  selectedSquare = { r: bestMove.fromR, c: bestMove.fromC };
  legalMovesForSelected = getAllLegalMoves(state.board, state.turn, state.castling, state.enPassant)
    .filter(m => m.fromR === bestMove.fromR && m.fromC === bestMove.fromC);
  renderBoard();
}

// ============================================================
// Controls & Initialization
// ============================================================
function startNewGame() {
  cancelAI();
  stopTimer();
  resetMatchDuration();
  timerStarted = false;
  timers = { w: timeControlSeconds, b: timeControlSeconds };
  pendingPromotion = null;
  promoModalEl.classList.add('hidden');
  const resModal = document.getElementById('result-modal');
  if (resModal) resModal.classList.add('hidden');
  const resignBanner = document.getElementById('resign-confirm-banner');
  if (resignBanner) resignBanner.classList.add('hidden');
  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;
  state = createInitialState();
  renderAll();
}

function undoMove() {
  if (state.history.length === 0 || gameMode === 'online') return;
  if (aiThinking) {
    cancelAI();
  }

  if (pendingPromotion) {
    pendingPromotion = null;
    promoModalEl.classList.add('hidden');
  }

  // In vs-AI mode, undo both AI's move and player's move if possible
  const steps = (isAIMode(gameMode) && state.turn === 'w' && state.history.length >= 2) ? 2 : 1;
  for (let i = 0; i < steps; i++) {
    const prev = state.history.pop();
    if (!prev) break;
    state.board = prev.board;
    state.turn = prev.turn;
    state.castling = prev.castling;
    state.enPassant = prev.enPassant;
    state.halfMoveClock = prev.halfMoveClock;
    state.fullMoveNumber = prev.fullMoveNumber;
    state.capturedByWhite = prev.capturedByWhite;
    state.capturedByBlack = prev.capturedByBlack;
    state.moveLog = prev.moveLog;
    state.moveHistory = prev.moveHistory || [];
    state.lastMove = prev.lastMove;
    state.gameOver = prev.gameOver;
    state.resultText = prev.resultText;
    state.subResultText = prev.subResultText;
  }

  if (state.moveLog.length === 0) {
    stopTimer();
    timerStarted = false;
    timers = { w: timeControlSeconds, b: timeControlSeconds };
  } else if (!state.gameOver && timeControlSeconds > 0 && timers[state.turn] > 0) {
    startTimerIfNeeded();
  }

  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;
  animateNextRender = false;
  lastMoveWasCapture = false;
  renderAll();
}

document.getElementById('mode-select').addEventListener('change', (e) => {
  gameMode = e.target.value;
  const lobbyEl = document.getElementById('online-lobby');
  if (gameMode === 'online') {
    lobbyEl.classList.remove('hidden');
    connectWebSocket();
  } else {
    lobbyEl.classList.add('hidden');
    pendingOnlineAction = null;
    clearOnlineSession();
    hideOnlinePrompt();
    if (ws) {
      ws.close();
      ws = null;
    }
    onlineReady = false;
    opponentOnline = false;
    myOnlineColor = null;
    onlineRoomCode = null;
    flipped = false;
  }
  startNewGame();
});

document.getElementById('btn-resign').addEventListener('click', () => {
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode && !state.gameOver) {
    document.getElementById('resign-confirm-banner').classList.remove('hidden');
  }
});

document.getElementById('btn-resign-confirm').addEventListener('click', () => {
  document.getElementById('resign-confirm-banner').classList.add('hidden');
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode && !state.gameOver) {
    ws.send(JSON.stringify({ type: 'resign' }));
  }
});

document.getElementById('btn-resign-cancel').addEventListener('click', () => {
  document.getElementById('resign-confirm-banner').classList.add('hidden');
});

document.getElementById('btn-offer-draw').addEventListener('click', () => {
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode && !state.gameOver) {
    ws.send(JSON.stringify({ type: 'offer_draw' }));
    setOnlineStatus(`Room: ${onlineRoomCode} — Draw offer sent.`, true);
  }
});

document.getElementById('btn-rematch').addEventListener('click', () => {
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode && state.gameOver) {
    ws.send(JSON.stringify({ type: 'rematch_request' }));
    setOnlineStatus(`Room: ${onlineRoomCode} — Rematch requested.`, true);
  }
});

document.getElementById('btn-prompt-accept').addEventListener('click', () => {
  const kind = activeOnlinePrompt;
  hideOnlinePrompt();
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (kind === 'draw') ws.send(JSON.stringify({ type: 'draw_response', accept: true }));
  else if (kind === 'rematch') ws.send(JSON.stringify({ type: 'rematch_response', accept: true }));
});

document.getElementById('btn-prompt-decline').addEventListener('click', () => {
  const kind = activeOnlinePrompt;
  hideOnlinePrompt();
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (kind === 'draw') ws.send(JSON.stringify({ type: 'draw_response', accept: false }));
  else if (kind === 'rematch') ws.send(JSON.stringify({ type: 'rematch_response', accept: false }));
});

document.getElementById('btn-create-room').addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    pendingOnlineAction = { type: 'create_room' };
    connectWebSocket();
    return;
  }
  ws.send(JSON.stringify({ type: 'create_room' }));
});

document.getElementById('btn-join-room').addEventListener('click', () => {
  const code = document.getElementById('room-code-input').value.trim().toUpperCase();
  if (!code) {
    setOnlineStatus('Enter a 6-character room code first.');
    return;
  }
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    pendingOnlineAction = { type: 'join_room', roomCode: code };
    connectWebSocket();
    return;
  }
  ws.send(JSON.stringify({ type: 'join_room', roomCode: code }));
});

document.getElementById('timer-select').addEventListener('change', (e) => {
  timeControlSeconds = parseInt(e.target.value, 10) || 0;
  startNewGame();
});

document.getElementById('theme-select').addEventListener('change', (e) => {
  applyTheme(e.target.value);
});

document.getElementById('btn-new-game').addEventListener('click', () => {
  startNewGame();
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode) {
    ws.send(JSON.stringify({ type: 'new_game' }));
  }
});
document.getElementById('btn-hint').addEventListener('click', showHint);
document.getElementById('btn-undo').addEventListener('click', undoMove);
document.getElementById('btn-flip').addEventListener('click', () => {
  flipped = !flipped;
  boardEl.classList.remove('flipping');
  void boardEl.offsetWidth;
  boardEl.classList.add('flipping');
  renderAll();
});

document.getElementById('btn-sound').addEventListener('click', (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? '🔊' : '🔇';
});

// Restore saved theme
try {
  const savedTheme = localStorage.getItem('chess-theme');
  if (savedTheme && BOARD_THEMES[savedTheme]) {
    document.getElementById('theme-select').value = savedTheme;
    applyTheme(savedTheme);
  }
} catch (_) {}

// ============================================================
// Authentication, Profile, Match History & Leaderboard
// ============================================================
function showFeedback(el, message, isSuccess = false) {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback ${isSuccess ? 'success' : 'error'}`;
  el.classList.remove('hidden');
}

function hideFeedback(el) {
  if (el) el.classList.add('hidden');
}

function updateAuthUI() {
  const loginBtn = document.getElementById('btn-nav-login');
  const regBtn = document.getElementById('btn-nav-register');
  const userPill = document.getElementById('user-pill');
  const nameEl = document.getElementById('user-pill-name');
  const avatarEl = document.getElementById('user-pill-avatar');

  if (currentUser) {
    loginBtn.classList.add('hidden');
    regBtn.classList.add('hidden');
    userPill.classList.remove('hidden');
    nameEl.textContent = currentUser.username;
    avatarEl.textContent = currentUser.avatar || '♔';
  } else {
    loginBtn.classList.remove('hidden');
    regBtn.classList.remove('hidden');
    userPill.classList.add('hidden');
  }
  renderPlayerBars();
  loadHomeStatsPreview();
}

function switchView(viewName) {
  if ((viewName === 'profile' || viewName === 'history') && !currentUser) {
    switchView('login');
    showFeedback(document.getElementById('login-message'), 'Please log in to view your profile and match history.', false);
    return;
  }

  document.querySelectorAll('.page-view').forEach(v => v.classList.add('hidden'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  if (viewName === 'home') loadHomeStatsPreview();
  else if (viewName === 'profile') loadProfile();
  else if (viewName === 'history') loadHistory();
  else if (viewName === 'leaderboard') loadLeaderboard();
  else if (viewName === 'puzzles') initPuzzlesView();
  else if (viewName === 'replay') renderReplayBoard();
}

async function checkAuthSession() {
  if (location.protocol === 'file:') return;
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      currentUser = data.user || null;
      updateAuthUI();
    }
  } catch (_) {}
}

async function loadProfile() {
  try {
    const res = await fetch('/api/profile');
    if (res.status === 401) {
      currentUser = null;
      updateAuthUI();
      switchView('login');
      return;
    }
    const data = await res.json();
    const p = data.profile;
    if (!p) return;

    document.getElementById('profile-avatar').textContent = p.avatar || '♔';
    document.getElementById('profile-username').textContent = p.username;
    document.getElementById('profile-joined').textContent = `Member since ${new Date(p.created_at + 'Z').toLocaleDateString()}`;
    document.getElementById('stat-total').textContent = p.total_games;
    document.getElementById('stat-wins').textContent = p.wins;
    document.getElementById('stat-losses').textContent = p.losses;
    document.getElementById('stat-draws').textContent = p.draws;
    document.getElementById('stat-winrate').textContent = `${p.win_percentage}%`;
    document.getElementById('stat-streak').textContent = p.current_streak;
    document.getElementById('stat-best-streak').textContent = p.best_streak;
  } catch (_) {}
}

function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

let allHistoryRows = [];

function renderFilteredHistory() {
  const tbody = document.getElementById('history-table-body');
  if (!tbody) return;

  const search = (document.getElementById('history-search')?.value || '').trim().toLowerCase();
  const resFilter = document.getElementById('history-filter-result')?.value || 'all';
  const modeFilter = document.getElementById('history-filter-mode')?.value || 'all';
  const sortOrder = document.getElementById('history-sort-date')?.value || 'newest';

  let rows = allHistoryRows.filter(m => {
    if (resFilter !== 'all' && m.result !== resFilter) return false;
    if (modeFilter !== 'all' && m.game_mode !== modeFilter) return false;
    if (search && !String(m.opponent_username || '').toLowerCase().includes(search)) return false;
    return true;
  });

  if (sortOrder === 'oldest') {
    rows = [...rows].reverse();
  }

  tbody.innerHTML = '';
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-secondary);">No matching games found.</td></tr>';
    return;
  }

  for (const m of rows) {
    const tr = document.createElement('tr');
    const colorText = m.player_color === 'w' ? 'White' : 'Black';
    const dateText = new Date(m.played_at + 'Z').toLocaleString();
    tr.innerHTML = `
      <td></td>
      <td><span class="result-badge ${m.result}">${m.result}</span></td>
      <td>${colorText}</td>
      <td></td>
      <td>${formatDuration(m.duration_seconds)}</td>
      <td>${dateText}</td>
      <td style="display:flex;gap:6px;">
        <button class="btn btn-sm btn-replay-row">Replay</button>
        <button class="btn btn-sm btn-pgn-row">PGN</button>
      </td>
    `;
    tr.children[0].textContent = m.opponent_username;
    tr.children[3].textContent = m.game_mode;

    tr.querySelector('.btn-replay-row').addEventListener('click', () => openMatchReplayById(m.id));
    tr.querySelector('.btn-pgn-row').addEventListener('click', () => downloadMatchPGNById(m.id));
    tbody.appendChild(tr);
  }
}

async function loadHistory() {
  const tbody = document.getElementById('history-table-body');
  if (!tbody) return;
  try {
    const res = await fetch('/api/history');
    if (res.status === 401) {
      currentUser = null;
      updateAuthUI();
      switchView('login');
      return;
    }
    const data = await res.json();
    allHistoryRows = data.history || [];
    renderFilteredHistory();
  } catch (_) {
    showToast('Unable to load match history. Check server connection.', 'error');
  }
}

async function loadLeaderboard() {
  const tbody = document.getElementById('leaderboard-table-body');
  if (!tbody) return;
  try {
    const res = await fetch('/api/leaderboard');
    const data = await res.json();
    if (data.rankingMethod) {
      document.getElementById('leaderboard-method').textContent = data.rankingMethod;
    }
    const rows = data.leaderboard || [];
    tbody.innerHTML = '';

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);">No ranked players yet.</td></tr>';
      return;
    }

    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>#${r.rank}</td>
        <td></td>
        <td>${r.wins}</td>
        <td>${r.total_games}</td>
        <td>${r.win_percentage}%</td>
        <td><strong>${r.points}</strong></td>
      `;
      tr.children[1].textContent = `${r.avatar || '♔'} ${r.username}`;
      tbody.appendChild(tr);
    }
  } catch (_) {}
}

// Nav & Auth Event Listeners
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

document.getElementById('btn-nav-login').addEventListener('click', () => {
  hideFeedback(document.getElementById('login-message'));
  switchView('login');
});
document.getElementById('btn-nav-register').addEventListener('click', () => {
  hideFeedback(document.getElementById('register-message'));
  switchView('register');
});
document.getElementById('goto-register').addEventListener('click', () => {
  hideFeedback(document.getElementById('register-message'));
  switchView('register');
});
document.getElementById('goto-login').addEventListener('click', () => {
  hideFeedback(document.getElementById('login-message'));
  switchView('login');
});

document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('register-message');
  hideFeedback(feedback);

  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const confirmPassword = document.getElementById('reg-confirm').value;

  if (password !== confirmPassword) {
    showFeedback(feedback, 'Passwords do not match.', false);
    return;
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password, confirmPassword })
    });
    const data = await res.json();
    if (!res.ok) {
      showFeedback(feedback, data.message || 'Registration failed.', false);
      return;
    }
    showFeedback(feedback, data.message || 'Registration successful!', true);
    e.target.reset();
  } catch (_) {
    showFeedback(feedback, 'Cannot reach server. Make sure node server.js is running.', false);
  }
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('login-message');
  hideFeedback(feedback);

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showFeedback(feedback, data.message || 'Login failed.', false);
      return;
    }
    currentUser = data.user;
    updateAuthUI();
    e.target.reset();
    if (ws) {
      ws.close();
      ws = null;
      if (gameMode === 'online') connectWebSocket();
    }
    switchView('play');
  } catch (_) {
    showFeedback(feedback, 'Cannot reach server. Make sure node server.js is running.', false);
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
  try { await fetch('/api/auth/logout', { method: 'POST' }); } catch (_) {}
  currentUser = null;
  updateAuthUI();
  if (ws) {
    ws.close();
    ws = null;
  }
  switchView('play');
});

document.getElementById('btn-refresh-history').addEventListener('click', loadHistory);
document.getElementById('btn-refresh-leaderboard').addEventListener('click', loadLeaderboard);

['history-search', 'history-filter-result', 'history-filter-mode', 'history-sort-date'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener(id === 'history-search' ? 'input' : 'change', renderFilteredHistory);
  }
});

// ============================================================
// Match Duration Tracker
// ============================================================
let matchStartTime = null;
let matchElapsedSeconds = 0;
let matchDurationInterval = null;

function renderMatchDuration() {
  const el = document.getElementById('match-duration');
  if (!el) return;
  const mins = Math.floor(matchElapsedSeconds / 60);
  const secs = matchElapsedSeconds % 60;
  el.textContent = `⏱ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function startMatchDuration() {
  if (state.gameOver || matchDurationInterval) return;
  if (!matchStartTime) matchStartTime = Date.now();
  matchDurationInterval = setInterval(() => {
    if (state.gameOver) {
      stopMatchDuration();
      return;
    }
    matchElapsedSeconds = Math.floor((Date.now() - matchStartTime) / 1000);
    renderMatchDuration();
  }, 1000);
}

function stopMatchDuration() {
  if (matchDurationInterval) {
    clearInterval(matchDurationInterval);
    matchDurationInterval = null;
  }
  if (matchStartTime) {
    matchElapsedSeconds = Math.floor((Date.now() - matchStartTime) / 1000);
    renderMatchDuration();
  }
}

function resetMatchDuration() {
  if (matchDurationInterval) {
    clearInterval(matchDurationInterval);
    matchDurationInterval = null;
  }
  matchStartTime = null;
  matchElapsedSeconds = 0;
  renderMatchDuration();
}

// ============================================================
// PGN Export & Game Result Modal
// ============================================================
function getCurrentGameMeta() {
  const modeMap = {
    'ai-easy': 'vs AI (Easy)',
    'ai-medium': 'vs AI (Medium)',
    'ai-hard': 'vs AI (Hard)',
    'ai-expert': 'vs AI (Expert)',
    'pvp': '2 Players (Pass & Play)',
    'online': 'Online Multiplayer'
  };
  let whiteName = 'White';
  let blackName = 'Black';
  if (isAIMode(gameMode)) {
    whiteName = currentUser ? currentUser.username : 'Player';
    blackName = `AI (${gameMode.replace('ai-', '').toUpperCase()})`;
  } else if (gameMode === 'online') {
    const me = currentUser ? currentUser.username : 'You';
    const opp = onlineOpponentName || 'Opponent';
    whiteName = myOnlineColor === 'w' ? me : opp;
    blackName = myOnlineColor === 'b' ? me : opp;
  }

  let resultCode = '*';
  if (state.gameOver) {
    if (/White wins/i.test(state.resultText)) resultCode = '1-0';
    else if (/Black wins/i.test(state.resultText)) resultCode = '0-1';
    else resultCode = '1/2-1/2';
  }

  return {
    whiteName,
    blackName,
    resultCode,
    gameModeLabel: modeMap[gameMode] || gameMode,
    dateStr: new Date().toISOString().slice(0, 10).replace(/-/g, '.')
  };
}

function generatePGNFromSAN({ whiteName, blackName, dateStr, resultCode, gameModeLabel, sanLog }) {
  const headers = [
    `[Event "Grandmaster Chess"]`,
    `[Site "Grandmaster Chess"]`,
    `[Date "${dateStr}"]`,
    `[White "${whiteName}"]`,
    `[Black "${blackName}"]`,
    `[Result "${resultCode}"]`,
    `[GameMode "${gameModeLabel}"]`
  ];
  const pairs = [];
  for (let i = 0; i < sanLog.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = sanLog[i];
    const b = sanLog[i + 1];
    pairs.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }
  return `${headers.join('\n')}\n\n${pairs.join(' ')} ${resultCode}`.trim();
}

function downloadPGNFile(pgnText, filename) {
  try {
    if (!pgnText) throw new Error('Empty PGN');
    const blob = new Blob([pgnText], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `grandmaster-chess-${new Date().toISOString().slice(0, 10)}.pgn`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('PGN downloaded!', 'success');
  } catch (_) {
    showToast('Failed to download PGN file.', 'error');
  }
}

function downloadCurrentGamePGN() {
  const meta = getCurrentGameMeta();
  const pgn = generatePGNFromSAN({ ...meta, sanLog: state.moveLog });
  downloadPGNFile(pgn, `chess-${meta.dateStr}.pgn`);
}

function showResultModal() {
  const modal = document.getElementById('result-modal');
  if (!modal) return;
  document.getElementById('result-modal-title').textContent = state.resultText || 'Game Over';
  document.getElementById('result-modal-sub').textContent = state.subResultText || '';
  document.getElementById('result-modal-duration').textContent = `Match Duration: ${formatDuration(matchElapsedSeconds)}`;
  modal.classList.remove('hidden');
}

document.getElementById('btn-result-close').addEventListener('click', () => {
  document.getElementById('result-modal').classList.add('hidden');
});
document.getElementById('btn-result-newgame').addEventListener('click', () => {
  document.getElementById('result-modal').classList.add('hidden');
  startNewGame();
  if (gameMode === 'online' && ws && ws.readyState === WebSocket.OPEN && onlineRoomCode) {
    ws.send(JSON.stringify({ type: 'new_game' }));
  }
});
document.getElementById('btn-result-pgn').addEventListener('click', downloadCurrentGamePGN);
document.getElementById('btn-quick-pgn').addEventListener('click', downloadCurrentGamePGN);

document.getElementById('btn-result-replay').addEventListener('click', () => {
  document.getElementById('result-modal').classList.add('hidden');
  openCurrentGameReplay();
});
document.getElementById('btn-quick-replay').addEventListener('click', openCurrentGameReplay);

// ============================================================
// Game Replay Engine
// ============================================================
let replaySession = null; // { snapshots: [{ board, lastMove }], sanLog: [], meta: {}, pgnText: '', index: 0 }
let replayTimer = null;

function stopReplayAuto() {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  const btn = document.getElementById('btn-replay-play');
  if (btn) btn.textContent = '▶ Play';
}

function openCurrentGameReplay() {
  const meta = getCurrentGameMeta();
  const pgnText = generatePGNFromSAN({ ...meta, sanLog: state.moveLog });
  openReplayFromMoves({
    moves: state.moveHistory,
    title: `${meta.whiteName} vs ${meta.blackName}`,
    metaText: `${state.resultText || 'In Progress'} • ${meta.gameModeLabel}`,
    pgnText
  });
}

async function openMatchReplayById(matchId) {
  try {
    const res = await fetch(`/api/history/${matchId}`);
    if (!res.ok) {
      showToast('Could not load match replay.', 'error');
      return;
    }
    const data = await res.json();
    const m = data.match;
    if (!m) return;
    let moves = [];
    try { moves = JSON.parse(m.moves_json || '[]'); } catch (_) {}
    const wName = m.player_color === 'w' ? (currentUser?.username || 'You') : m.opponent_username;
    const bName = m.player_color === 'b' ? (currentUser?.username || 'You') : m.opponent_username;
    openReplayFromMoves({
      moves,
      title: `${wName} vs ${bName}`,
      metaText: `Result: ${m.result.toUpperCase()} • ${m.game_mode} • ${formatDuration(m.duration_seconds)}`,
      pgnText: m.pgn || ''
    });
  } catch (_) {}
}

async function downloadMatchPGNById(matchId) {
  try {
    const res = await fetch(`/api/history/${matchId}`);
    if (!res.ok) {
      showToast('Could not fetch match PGN.', 'error');
      return;
    }
    const data = await res.json();
    const m = data.match;
    if (!m) return;
    const pgn = m.pgn || `[Event "Grandmaster Chess"]\n[Result "${m.result}"]\n\n*`;
    downloadPGNFile(pgn, `match-${matchId}.pgn`);
  } catch (_) {}
}

function openReplayFromMoves({ moves, title, metaText, pgnText }) {
  stopReplayAuto();
  const init = createInitialState();
  let board = init.board;
  let turn = 'w';
  let castling = { ...init.castling };
  let enPassant = null;

  const snapshots = [{ board: cloneBoard(board), lastMove: null }];
  const sanLog = [];

  for (const m of (moves || [])) {
    const allLegal = getAllLegalMoves(board, turn, castling, enPassant);
    const opp = turn === 'w' ? 'b' : 'w';
    const nextBoard = applyMoveToBoard(board, m);
    const { nextCastling, nextEnPassant } = advanceSearchState(board, m, turn, castling);
    const san = formatMoveSAN(board, m, allLegal, nextBoard, opp, nextCastling, nextEnPassant);
    sanLog.push(san);

    board = nextBoard;
    castling = nextCastling;
    enPassant = nextEnPassant;
    turn = opp;
    snapshots.push({
      board: cloneBoard(board),
      lastMove: { fromR: m.fromR, fromC: m.fromC, toR: m.toR, toC: m.toC }
    });
  }

  replaySession = {
    snapshots,
    sanLog,
    title: title || 'Game Replay',
    metaText: metaText || '',
    pgnText: pgnText || '',
    index: 0
  };

  switchView('replay');
}

function renderReplayBoard() {
  const boardContainer = document.getElementById('replay-board');
  const titleEl = document.getElementById('replay-match-title');
  const metaEl = document.getElementById('replay-match-meta');
  const plyEl = document.getElementById('replay-ply-count');
  const listEl = document.getElementById('replay-move-list');
  if (!boardContainer) return;

  if (!replaySession) {
    const init = createInitialState();
    replaySession = {
      snapshots: [{ board: init.board, lastMove: null }],
      sanLog: [],
      title: 'Game Replay',
      metaText: 'Finish a game or select one from Match History to replay.',
      pgnText: '',
      index: 0
    };
  }

  titleEl.textContent = replaySession.title;
  metaEl.textContent = replaySession.metaText;
  const totalPlies = replaySession.snapshots.length - 1;
  plyEl.textContent = `${replaySession.index} / ${totalPlies}`;

  const snap = replaySession.snapshots[replaySession.index];
  boardContainer.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement('div');
      sq.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
      if (snap.lastMove && ((snap.lastMove.fromR === r && snap.lastMove.fromC === c) || (snap.lastMove.toR === r && snap.lastMove.toC === c))) {
        sq.classList.add('last-move');
      }
      if (c === 0) {
        const rl = document.createElement('span');
        rl.className = 'coord-rank';
        rl.textContent = 8 - r;
        sq.appendChild(rl);
      }
      if (r === 7) {
        const fl = document.createElement('span');
        fl.className = 'coord-file';
        fl.textContent = 'abcdefgh'[c];
        sq.appendChild(fl);
      }
      const p = snap.board[r][c];
      if (p) sq.insertAdjacentHTML('beforeend', getPieceSVG(p.color, p.type));
      frag.appendChild(sq);
    }
  }
  boardContainer.appendChild(frag);

  // Render clickable move list with active highlight
  listEl.innerHTML = '';
  for (let i = 0; i < replaySession.sanLog.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const num = Math.floor(i / 2) + 1;
    const wActive = replaySession.index === i + 1 ? 'replay-move-active' : '';
    const bActive = replaySession.index === i + 2 ? 'replay-move-active' : '';
    const wSpan = `<span class="move-san replay-move-chip ${wActive}" data-ply="${i + 1}">${replaySession.sanLog[i]}</span>`;
    const bSpan = replaySession.sanLog[i + 1]
      ? `<span class="move-san replay-move-chip ${bActive}" data-ply="${i + 2}">${replaySession.sanLog[i + 1]}</span>`
      : `<span></span>`;
    row.innerHTML = `<span class="move-num">${num}.</span>${wSpan}${bSpan}`;
    row.querySelectorAll('.replay-move-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        stopReplayAuto();
        replaySession.index = Number(chip.dataset.ply);
        renderReplayBoard();
      });
    });
    listEl.appendChild(row);
  }
}

document.getElementById('btn-replay-first').addEventListener('click', () => {
  if (!replaySession) return;
  stopReplayAuto();
  replaySession.index = 0;
  renderReplayBoard();
});
document.getElementById('btn-replay-prev').addEventListener('click', () => {
  if (!replaySession) return;
  stopReplayAuto();
  replaySession.index = Math.max(0, replaySession.index - 1);
  renderReplayBoard();
});
document.getElementById('btn-replay-next').addEventListener('click', () => {
  if (!replaySession) return;
  stopReplayAuto();
  replaySession.index = Math.min(replaySession.snapshots.length - 1, replaySession.index + 1);
  renderReplayBoard();
});
document.getElementById('btn-replay-last').addEventListener('click', () => {
  if (!replaySession) return;
  stopReplayAuto();
  replaySession.index = replaySession.snapshots.length - 1;
  renderReplayBoard();
});
document.getElementById('btn-replay-play').addEventListener('click', () => {
  if (!replaySession || replaySession.snapshots.length <= 1) return;
  if (replayTimer) {
    stopReplayAuto();
    return;
  }
  if (replaySession.index >= replaySession.snapshots.length - 1) {
    replaySession.index = 0;
    renderReplayBoard();
  }
  document.getElementById('btn-replay-play').textContent = '⏸ Pause';
  const speedMs = parseInt(document.getElementById('replay-speed').value, 10) || 800;
  replayTimer = setInterval(() => {
    if (!replaySession || replaySession.index >= replaySession.snapshots.length - 1) {
      stopReplayAuto();
      return;
    }
    replaySession.index++;
    renderReplayBoard();
  }, speedMs);
});
document.getElementById('btn-replay-pgn').addEventListener('click', () => {
  if (replaySession && replaySession.pgnText) {
    downloadPGNFile(replaySession.pgnText, 'replay-match.pgn');
  } else {
    downloadCurrentGamePGN();
  }
});

// ============================================================
// Chess Puzzles Engine
// ============================================================
let puzzleState = null;
let puzzleProgress = { solved_count: 0, puzzle_score: 0, solved_ids: [], daily_solved_date: '' };
let puzzleInitialized = false;

function parseFEN(fen) {
  const parts = fen.trim().split(/\s+/);
  const rows = parts[0].split('/');
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));

  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) {
        c += parseInt(ch, 10);
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        board[r][c] = { color, type: ch.toLowerCase() };
        c++;
      }
    }
  }

  const turn = parts[1] === 'b' ? 'b' : 'w';
  const castStr = parts[2] || '-';
  const castling = {
    wK: castStr.includes('K'),
    wQ: castStr.includes('Q'),
    bK: castStr.includes('k'),
    bQ: castStr.includes('q')
  };

  let enPassant = null;
  if (parts[3] && parts[3] !== '-') {
    const fc = 'abcdefgh'.indexOf(parts[3][0]);
    const fr = 8 - parseInt(parts[3][1], 10);
    if (fc >= 0 && fr >= 0) enPassant = { r: fr, c: fc };
  }

  return { board, turn, castling, enPassant };
}

function moveToUCI(m) {
  return 'abcdefgh'[m.fromC] + (8 - m.fromR) + 'abcdefgh'[m.toC] + (8 - m.toR) + (m.promotion || '');
}

function getDailyPuzzle() {
  const list = window.CHESS_PUZZLES || [];
  if (list.length === 0) return null;
  const today = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
  return list[hash % list.length];
}

function renderPuzzleScoreBadge() {
  const badge = document.getElementById('puzzle-score-badge');
  if (badge) {
    badge.textContent = `Score: ${puzzleProgress.puzzle_score} | Solved: ${puzzleProgress.solved_count}`;
  }
}

async function loadPuzzleProgress() {
  if (currentUser && location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/puzzles/progress');
      if (res.ok) {
        const data = await res.json();
        puzzleProgress = data.progress;
        renderPuzzleScoreBadge();
        return;
      }
    } catch (_) {}
  }
  try {
    const raw = localStorage.getItem('chess-puzzle-progress');
    if (raw) puzzleProgress = JSON.parse(raw);
  } catch (_) {}
  renderPuzzleScoreBadge();
}

async function savePuzzleSolved(puzzle, isDaily) {
  const todayStr = new Date().toISOString().slice(0, 10);
  if (currentUser && location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/puzzles/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ puzzleId: puzzle.id, points: puzzle.points, isDaily })
      });
      if (res.ok) {
        const data = await res.json();
        puzzleProgress = data.progress;
        renderPuzzleScoreBadge();
        return;
      }
    } catch (_) {}
  }
  if (!puzzleProgress.solved_ids.includes(puzzle.id)) {
    puzzleProgress.solved_ids.push(puzzle.id);
    puzzleProgress.solved_count++;
    puzzleProgress.puzzle_score += puzzle.points;
  }
  if (isDaily && puzzleProgress.daily_solved_date !== todayStr) {
    puzzleProgress.daily_solved_date = todayStr;
  }
  try { localStorage.setItem('chess-puzzle-progress', JSON.stringify(puzzleProgress)); } catch (_) {}
  renderPuzzleScoreBadge();
}

function populatePuzzleDropdown(filter) {
  const select = document.getElementById('puzzle-select');
  const all = window.CHESS_PUZZLES || [];
  let list = all;
  if (filter === 'daily') {
    const daily = getDailyPuzzle();
    list = daily ? [daily] : [];
  } else if (filter !== 'all') {
    list = all.filter(p => p.difficulty === filter);
  }

  select.innerHTML = '';
  for (const p of list) {
    const opt = document.createElement('option');
    opt.value = p.id;
    const solvedMark = puzzleProgress.solved_ids.includes(p.id) ? ' ✓' : '';
    opt.textContent = `${p.title} (${p.category})${solvedMark}`;
    select.appendChild(opt);
  }
  if (list.length > 0) loadPuzzleById(list[0].id);
}

function setPuzzleFeedback(text, kind = 'info') {
  const el = document.getElementById('puzzle-feedback');
  if (!el) return;
  el.textContent = text;
  el.className = `puzzle-feedback ${kind}`;
}

function loadPuzzleById(id) {
  const all = window.CHESS_PUZZLES || [];
  const puzzle = all.find(p => p.id === id) || all[0];
  if (!puzzle) return;

  const parsed = parseFEN(puzzle.fen);
  puzzleState = {
    puzzle,
    board: parsed.board,
    turn: parsed.turn,
    castling: parsed.castling,
    enPassant: parsed.enPassant,
    step: 0,
    selected: null,
    legalMoves: [],
    lastMove: null,
    solved: false
  };

  const daily = getDailyPuzzle();
  const isDaily = daily && daily.id === puzzle.id;
  document.getElementById('puzzle-title').textContent = `${isDaily ? '📅 Daily: ' : ''}${puzzle.title}`;
  document.getElementById('puzzle-category').textContent = `${puzzle.difficulty.toUpperCase()} • ${puzzle.category} • +${puzzle.points} pts`;
  setPuzzleFeedback(`${parsed.turn === 'w' ? 'White' : 'Black'} to move. Find the winning sequence!`, 'info');
  renderPuzzleBoard();
}

function renderPuzzleBoard() {
  const boardEl = document.getElementById('puzzle-board');
  if (!boardEl || !puzzleState) return;
  boardEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  const inCheckColor = isKingInCheck(puzzleState.board, puzzleState.turn) ? puzzleState.turn : null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement('div');
      sq.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
      if (puzzleState.lastMove && ((puzzleState.lastMove.fromR === r && puzzleState.lastMove.fromC === c) || (puzzleState.lastMove.toR === r && puzzleState.lastMove.toC === c))) {
        sq.classList.add('last-move');
      }
      if (puzzleState.selected && puzzleState.selected.r === r && puzzleState.selected.c === c) {
        sq.classList.add('selected');
      }
      const p = puzzleState.board[r][c];
      if (p && p.type === 'k' && p.color === inCheckColor) sq.classList.add('in-check');
      const lm = puzzleState.legalMoves.find(m => m.toR === r && m.toC === c);
      if (lm) sq.classList.add(lm.capture ? 'legal-capture' : 'legal-empty');
      if (p) sq.insertAdjacentHTML('beforeend', getPieceSVG(p.color, p.type));
      sq.addEventListener('click', () => handlePuzzleSquareClick(r, c));
      frag.appendChild(sq);
    }
  }
  boardEl.appendChild(frag);
}

function handlePuzzleSquareClick(r, c) {
  if (!puzzleState || puzzleState.solved) return;

  const matching = puzzleState.legalMoves.filter(m => m.toR === r && m.toC === c);
  if (matching.length > 0) {
    const chosen = matching.find(m => !m.promotion || m.promotion === 'q') || matching[0];
    const uci = moveToUCI(chosen);
    const expected = puzzleState.puzzle.solution[puzzleState.step];

    if (uci !== expected) {
      playTone('check');
      setPuzzleFeedback('Not the best move! Try again or click Hint.', 'error');
      puzzleState.selected = null;
      puzzleState.legalMoves = [];
      renderPuzzleBoard();
      return;
    }

    // Apply player's correct move
    const { nextCastling, nextEnPassant } = advanceSearchState(puzzleState.board, chosen, puzzleState.turn, puzzleState.castling);
    puzzleState.board = applyMoveToBoard(puzzleState.board, chosen);
    puzzleState.castling = nextCastling;
    puzzleState.enPassant = nextEnPassant;
    puzzleState.turn = puzzleState.turn === 'w' ? 'b' : 'w';
    puzzleState.lastMove = { fromR: chosen.fromR, fromC: chosen.fromC, toR: chosen.toR, toC: chosen.toC };
    puzzleState.selected = null;
    puzzleState.legalMoves = [];
    puzzleState.step++;

    if (puzzleState.step >= puzzleState.puzzle.solution.length) {
      puzzleState.solved = true;
      playTone('gameover');
      const daily = getDailyPuzzle();
      const isDaily = daily && daily.id === puzzleState.puzzle.id;
      savePuzzleSolved(puzzleState.puzzle, isDaily);
      setPuzzleFeedback(`🎉 Puzzle Solved! +${puzzleState.puzzle.points} points!`, 'success');
      renderPuzzleBoard();
      return;
    }

    playTone('move');
    setPuzzleFeedback('Correct! Opponent responds...', 'info');
    renderPuzzleBoard();

    // Auto-play opponent's forced response
    setTimeout(() => {
      if (!puzzleState || puzzleState.solved) return;
      const oppUci = puzzleState.puzzle.solution[puzzleState.step];
      const oppLegal = getAllLegalMoves(puzzleState.board, puzzleState.turn, puzzleState.castling, puzzleState.enPassant);
      const oppMove = oppLegal.find(m => moveToUCI(m) === oppUci);
      if (oppMove) {
        const adv = advanceSearchState(puzzleState.board, oppMove, puzzleState.turn, puzzleState.castling);
        puzzleState.board = applyMoveToBoard(puzzleState.board, oppMove);
        puzzleState.castling = adv.nextCastling;
        puzzleState.enPassant = adv.nextEnPassant;
        puzzleState.turn = puzzleState.turn === 'w' ? 'b' : 'w';
        puzzleState.lastMove = { fromR: oppMove.fromR, fromC: oppMove.fromC, toR: oppMove.toR, toC: oppMove.toC };
        puzzleState.step++;
        playTone('move');
        setPuzzleFeedback(`Your turn — finish the combination!`, 'info');
        renderPuzzleBoard();
      }
    }, 350);
    return;
  }

  const piece = puzzleState.board[r][c];
  if (piece && piece.color === puzzleState.turn) {
    puzzleState.selected = { r, c };
    puzzleState.legalMoves = getAllLegalMoves(puzzleState.board, puzzleState.turn, puzzleState.castling, puzzleState.enPassant)
      .filter(m => m.fromR === r && m.fromC === c);
  } else {
    puzzleState.selected = null;
    puzzleState.legalMoves = [];
  }
  renderPuzzleBoard();
}

async function initPuzzlesView() {
  await loadPuzzleProgress();
  if (!puzzleInitialized) {
    puzzleInitialized = true;
    populatePuzzleDropdown(document.getElementById('puzzle-filter-select').value);
  } else {
    renderPuzzleBoard();
  }
}

document.getElementById('puzzle-filter-select').addEventListener('change', (e) => {
  populatePuzzleDropdown(e.target.value);
});
document.getElementById('puzzle-select').addEventListener('change', (e) => {
  loadPuzzleById(e.target.value);
});
document.getElementById('btn-puzzle-reset').addEventListener('click', () => {
  if (puzzleState) loadPuzzleById(puzzleState.puzzle.id);
});
document.getElementById('btn-puzzle-hint').addEventListener('click', () => {
  if (puzzleState) setPuzzleFeedback(`💡 Hint: ${puzzleState.puzzle.hint}`, 'info');
});
document.getElementById('btn-puzzle-next').addEventListener('click', () => {
  const select = document.getElementById('puzzle-select');
  if (select && select.options.length > 0) {
    const nextIdx = (select.selectedIndex + 1) % select.options.length;
    select.selectedIndex = nextIdx;
    loadPuzzleById(select.value);
  }
});

// ============================================================
// Step 7: Toast Notifications, Accessibility & Homepage Wiring
// ============================================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container || !message) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 3400);
}

async function loadHomeStatsPreview() {
  const box = document.getElementById('home-stats-preview');
  if (!box) return;
  if (!currentUser || location.protocol === 'file:') {
    box.innerHTML = '<p>Sign in to track your wins, winning streaks, match history, replays, and global leaderboard rank.</p>';
    return;
  }
  try {
    const res = await fetch('/api/profile');
    if (!res.ok) return;
    const { profile: p } = await res.json();
    if (!p) return;
    box.innerHTML = `
      <div class="home-mini-stats">
        <div class="home-mini-stat"><span>Matches</span><strong>${p.total_games}</strong></div>
        <div class="home-mini-stat"><span>Wins</span><strong>${p.wins}</strong></div>
        <div class="home-mini-stat"><span>Win %</span><strong>${p.win_percentage}%</strong></div>
        <div class="home-mini-stat"><span>Best Streak</span><strong>${p.best_streak}</strong></div>
      </div>
    `;
  } catch (_) {}
}

document.getElementById('btn-home-play').addEventListener('click', () => switchView('play'));
document.getElementById('btn-home-puzzles').addEventListener('click', () => switchView('puzzles'));
document.getElementById('btn-home-puzzle-card').addEventListener('click', () => switchView('puzzles'));
document.getElementById('btn-home-profile').addEventListener('click', () => switchView('profile'));

document.getElementById('btn-home-ai').addEventListener('click', () => {
  const modeSel = document.getElementById('mode-select');
  if (modeSel) {
    modeSel.value = 'ai-medium';
    modeSel.dispatchEvent(new Event('change'));
  }
  switchView('play');
});

document.getElementById('btn-home-online').addEventListener('click', () => {
  const modeSel = document.getElementById('mode-select');
  if (modeSel) {
    modeSel.value = 'online';
    modeSel.dispatchEvent(new Event('change'));
  }
  switchView('play');
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const resModal = document.getElementById('result-modal');
    if (resModal && !resModal.classList.contains('hidden')) {
      resModal.classList.add('hidden');
    }
  }
});

checkAuthSession().then(loadHomeStatsPreview);
startNewGame();
