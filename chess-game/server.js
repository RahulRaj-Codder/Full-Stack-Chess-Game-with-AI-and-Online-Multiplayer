const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dbLayer = require('./db');

const PORT = process.env.PORT || 3000;
const MAX_MESSAGE_SIZE = 16 * 1024; // 16 KB max per WebSocket message
const MAX_BUFFER_SIZE = 64 * 1024;  // 64 KB max per connection buffer
const ROOM_IDLE_TTL_MS = 5 * 60 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8'
};

// ============================================================
// Minimal RFC 6455 WebSocket Frame Helpers (Zero Dependencies)
// ============================================================
function encodeFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

function decodeFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const isMasked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(cursor);
      if (bigLen > BigInt(MAX_MESSAGE_SIZE)) {
        return { error: 'PAYLOAD_TOO_LARGE', messages: [], remaining: Buffer.alloc(0) };
      }
      payloadLen = Number(bigLen);
      cursor += 8;
    }

    if (payloadLen > MAX_MESSAGE_SIZE) {
      return { error: 'PAYLOAD_TOO_LARGE', messages: [], remaining: Buffer.alloc(0) };
    }

    const maskLen = isMasked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let maskKey = null;
    if (isMasked) {
      maskKey = buffer.subarray(cursor, cursor + 4);
      cursor += 4;
    }

    const payload = Buffer.from(buffer.subarray(cursor, cursor + payloadLen));
    if (isMasked && maskKey) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= maskKey[i % 4];
      }
    }

    cursor += payloadLen;
    offset = cursor;

    if (opcode === 0x8) {
      messages.push({ type: 'close' });
    } else if (opcode === 0x9) {
      messages.push({ type: 'ping', data: payload });
    } else if (opcode === 0x1) {
      messages.push({ type: 'text', data: payload.toString('utf8') });
    }
  }

  return { messages, remaining: buffer.subarray(offset) };
}

// ============================================================
// Authoritative Server-Side Chess Engine
// ============================================================
function createGameState() {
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
    moveHistory: [],
    sanHistory: [],
    gameOver: false,
    resultText: '',
    subResultText: '',
    drawOfferedBy: null,
    rematchRequestedBy: null,
    startedAt: Date.now(),
    recorded: false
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
      if (p && p.color === color && p.type === 'k') return { r, c };
    }
  }
  return null;
}

function isSquareAttacked(board, targetR, targetC, attackerColor) {
  const pawnDir = attackerColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir, pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (const [dr, dc] of knightOffsets) {
    const nr = targetR + dr, nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === attackerColor && p.type === 'n') return true;
    }
  }

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr, kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === attackerColor && p.type === 'k') return true;
      }
    }
  }

  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let r = targetR + dr, c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr; c += dc;
    }
  }

  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let r = targetR + dr, c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr; c += dc;
    }
  }

  return false;
}

function isKingInCheck(board, color) {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w');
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
    const r1 = r + dir;

    if (inBounds(r1, c) && !board[r1][c]) {
      if (r1 === promoRank) {
        for (const promo of ['q', 'r', 'b', 'n']) {
          moves.push({ fromR: r, fromC: c, toR: r1, toC: c, promotion: promo });
        }
      } else {
        moves.push({ fromR: r, fromC: c, toR: r1, toC: c });
        const r2 = r + 2 * dir;
        if (r === startRank && !board[r2][c]) {
          moves.push({ fromR: r, fromC: c, toR: r2, toC: c, doublePush: true });
        }
      }
    }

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
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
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
        tr += dr; tc += dc;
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
    const homeRank = color === 'w' ? 7 : 0;
    if (r === homeRank && c === 4 && !isKingInCheck(board, color)) {
      const kFlag = color === 'w' ? castling.wK : castling.bK;
      const qFlag = color === 'w' ? castling.wQ : castling.bQ;
      if (kFlag && !board[homeRank][5] && !board[homeRank][6]) {
        const rook = board[homeRank][7];
        if (rook && rook.color === color && rook.type === 'r' &&
            !isSquareAttacked(board, homeRank, 5, opp) &&
            !isSquareAttacked(board, homeRank, 6, opp)) {
          moves.push({ fromR: r, fromC: c, toR: homeRank, toC: 6, castle: 'K' });
        }
      }
      if (qFlag && !board[homeRank][3] && !board[homeRank][2] && !board[homeRank][1]) {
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
  if (move.enPassant) next[move.fromR][move.toC] = null;
  if (move.castle === 'K') {
    next[move.fromR][5] = next[move.fromR][7];
    next[move.fromR][7] = null;
  } else if (move.castle === 'Q') {
    next[move.fromR][3] = next[move.fromR][0];
    next[move.fromR][0] = null;
  }
  next[move.toR][move.toC] = move.promotion ? { color: piece.color, type: move.promotion } : piece;
  return next;
}

function getAllLegalMoves(board, color, castling, enPassant) {
  const legal = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;
      for (const m of generatePseudoMoves(board, r, c, castling, enPassant)) {
        if (!isKingInCheck(applyMoveToBoard(board, m), color)) legal.push(m);
      }
    }
  }
  return legal;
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
    return ((pieces[0].r + pieces[0].c) % 2) === ((pieces[1].r + pieces[1].c) % 2);
  }
  return false;
}

function formatServerMoveSAN(boardBefore, move, allLegalBefore, boardAfter, oppColor, nextCastling, nextEnPassant) {
  if (move.castle === 'K') return 'O-O';
  if (move.castle === 'Q') return 'O-O-O';
  const piece = boardBefore[move.fromR][move.fromC];
  const dest = 'abcdefgh'[move.toC] + (8 - move.toR);
  let san = '';
  if (piece.type === 'p') {
    if (move.capture) san += 'abcdefgh'[move.fromC] + 'x';
    san += dest;
    if (move.promotion) san += '=' + move.promotion.toUpperCase();
  } else {
    san += piece.type.toUpperCase();
    const amb = allLegalBefore.filter(m =>
      (m.fromR !== move.fromR || m.fromC !== move.fromC) &&
      m.toR === move.toR && m.toC === move.toC &&
      boardBefore[m.fromR][m.fromC]?.type === piece.type
    );
    if (amb.length > 0) {
      const sameFile = amb.some(m => m.fromC === move.fromC);
      const sameRank = amb.some(m => m.fromR === move.fromR);
      if (!sameFile) san += 'abcdefgh'[move.fromC];
      else if (!sameRank) san += (8 - move.fromR);
      else san += 'abcdefgh'[move.fromC] + (8 - move.fromR);
    }
    if (move.capture) san += 'x';
    san += dest;
  }
  const oppMoves = getAllLegalMoves(boardAfter, oppColor, nextCastling, nextEnPassant);
  if (isKingInCheck(boardAfter, oppColor)) {
    san += oppMoves.length === 0 ? '#' : '+';
  }
  return san;
}

function sanitizePgnTag(val) {
  return String(val || '').replace(/[\r\n"]/g, '').slice(0, 64);
}

function buildServerPGN({ whiteName, blackName, resultCode, gameMode, sanHistory }) {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    `[Event "Grandmaster Chess"]`,
    `[Site "Grandmaster Chess"]`,
    `[Date "${dateStr}"]`,
    `[White "${sanitizePgnTag(whiteName)}"]`,
    `[Black "${sanitizePgnTag(blackName)}"]`,
    `[Result "${sanitizePgnTag(resultCode)}"]`,
    `[GameMode "${sanitizePgnTag(gameMode)}"]`
  ];
  const moves = [];
  for (let i = 0; i < sanHistory.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = sanHistory[i];
    const b = sanHistory[i + 1];
    moves.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }
  return `${headers.join('\n')}\n\n${moves.join(' ')} ${resultCode}`.trim();
}

function validateAndApplyServerMove(gs, rawMove, playerColor) {
  if (gs.gameOver) return { ok: false, reason: 'Game is already over.' };
  if (gs.turn !== playerColor) return { ok: false, reason: 'Not your turn.' };
  if (!rawMove || typeof rawMove !== 'object') return { ok: false, reason: 'Invalid move payload.' };

  const { fromR, fromC, toR, toC, promotion } = rawMove;
  if (![fromR, fromC, toR, toC].every(n => Number.isInteger(n) && n >= 0 && n <= 7)) {
    return { ok: false, reason: 'Invalid coordinates.' };
  }
  if (promotion !== undefined && promotion !== null && !['q', 'r', 'b', 'n'].includes(promotion)) {
    return { ok: false, reason: 'Invalid promotion piece.' };
  }

  const legalMoves = getAllLegalMoves(gs.board, playerColor, gs.castling, gs.enPassant);
  const matched = legalMoves.find(m =>
    m.fromR === fromR && m.fromC === fromC &&
    m.toR === toR && m.toC === toC &&
    (m.promotion || null) === (promotion || null)
  );

  if (!matched) {
    return { ok: false, reason: 'Illegal move rejected by server.' };
  }

  const movingPiece = gs.board[matched.fromR][matched.fromC];
  const capturedPiece = matched.enPassant ? gs.board[matched.fromR][matched.toC] : gs.board[matched.toR][matched.toC];
  const boardBefore = gs.board;
  const nextBoard = applyMoveToBoard(boardBefore, matched);
  gs.drawOfferedBy = null;

  const nextCastling = { ...gs.castling };
  if (movingPiece.type === 'k') {
    if (playerColor === 'w') { nextCastling.wK = false; nextCastling.wQ = false; }
    else { nextCastling.bK = false; nextCastling.bQ = false; }
  }
  if (movingPiece.type === 'r') {
    if (matched.fromR === 7 && matched.fromC === 0) nextCastling.wQ = false;
    if (matched.fromR === 7 && matched.fromC === 7) nextCastling.wK = false;
    if (matched.fromR === 0 && matched.fromC === 0) nextCastling.bQ = false;
    if (matched.fromR === 0 && matched.fromC === 7) nextCastling.bK = false;
  }
  if (capturedPiece && capturedPiece.type === 'r') {
    if (matched.toR === 7 && matched.toC === 0) nextCastling.wQ = false;
    if (matched.toR === 7 && matched.toC === 7) nextCastling.wK = false;
    if (matched.toR === 0 && matched.toC === 0) nextCastling.bQ = false;
    if (matched.toR === 0 && matched.toC === 7) nextCastling.bK = false;
  }

  const nextEnPassant = matched.doublePush
    ? { r: matched.fromR + (playerColor === 'w' ? -1 : 1), c: matched.fromC }
    : null;

  const opp = playerColor === 'w' ? 'b' : 'w';
  const san = formatServerMoveSAN(boardBefore, matched, legalMoves, nextBoard, opp, nextCastling, nextEnPassant);

  gs.board = nextBoard;
  gs.castling = nextCastling;
  gs.enPassant = nextEnPassant;

  if (movingPiece.type === 'p' || capturedPiece) gs.halfMoveClock = 0;
  else gs.halfMoveClock++;

  gs.turn = opp;
  gs.moveHistory.push(matched);
  gs.sanHistory.push(san);

  const oppLegal = getAllLegalMoves(gs.board, opp, gs.castling, gs.enPassant);
  const inCheck = isKingInCheck(gs.board, opp);

  if (oppLegal.length === 0) {
    gs.gameOver = true;
    if (inCheck) {
      gs.resultText = `Checkmate! ${playerColor === 'w' ? 'White' : 'Black'} wins`;
      gs.subResultText = 'Game over';
      gs.winnerColor = playerColor;
    } else {
      gs.resultText = 'Draw by Stalemate';
      gs.subResultText = 'No legal moves remaining';
      gs.winnerColor = 'draw';
    }
  } else if (isInsufficientMaterial(gs.board)) {
    gs.gameOver = true;
    gs.resultText = 'Draw (Insufficient Material)';
    gs.subResultText = 'Neither side can force checkmate';
    gs.winnerColor = 'draw';
  } else if (gs.halfMoveClock >= 100) {
    gs.gameOver = true;
    gs.resultText = 'Draw (50-Move Rule)';
    gs.subResultText = '50 moves without pawn advance or capture';
    gs.winnerColor = 'draw';
  }

  return { ok: true, move: matched };
}

// ============================================================
// Room & Player Management
// ============================================================
const rooms = new Map();
// roomCode -> { players: { w: { token, client, connected, disconnectedAt }|null, b: ... }, gameState, lastActivity }

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? generateRoomCode() : code;
}

function generateToken() {
  return crypto.randomBytes(12).toString('hex');
}

function sendJSON(client, obj) {
  if (!client || client.socket.destroyed) return;
  try {
    client.socket.write(encodeFrame(JSON.stringify(obj)));
  } catch (_) {}
}

function getOpponentSlot(room, color) {
  return room.players[color === 'w' ? 'b' : 'w'];
}

function recordRoomMatch(room, whiteResult, blackResult) {
  const gs = room.gameState;
  if (gs.recorded) return;
  gs.recorded = true;
  const durationSeconds = Math.max(1, Math.round((Date.now() - (gs.startedAt || Date.now())) / 1000));
  const wSlot = room.players.w;
  const bSlot = room.players.b;
  const wName = (wSlot && wSlot.username) ? wSlot.username : 'Guest (White)';
  const bName = (bSlot && bSlot.username) ? bSlot.username : 'Guest (Black)';
  const resultCode = whiteResult === 'win' ? '1-0' : (whiteResult === 'loss' ? '0-1' : '1/2-1/2');
  const movesJson = JSON.stringify(gs.moveHistory || []);
  const pgn = buildServerPGN({
    whiteName: wName,
    blackName: bName,
    resultCode,
    gameMode: 'Online Multiplayer',
    sanHistory: gs.sanHistory || []
  });

  if (wSlot && wSlot.userId) {
    dbLayer.recordMatchForUser({
      userId: wSlot.userId,
      opponentUsername: bName,
      result: whiteResult,
      playerColor: 'w',
      gameMode: 'Online Multiplayer',
      durationSeconds,
      movesJson,
      pgn
    });
  }
  if (bSlot && bSlot.userId) {
    dbLayer.recordMatchForUser({
      userId: bSlot.userId,
      opponentUsername: wName,
      result: blackResult,
      playerColor: 'b',
      gameMode: 'Online Multiplayer',
      durationSeconds,
      movesJson,
      pgn
    });
  }
}

function detachClientFromRoom(client, markDisconnected = true) {
  if (!client.roomCode || !client.color) return;
  const room = rooms.get(client.roomCode);
  if (!room) {
    client.roomCode = null;
    client.color = null;
    return;
  }

  const slot = room.players[client.color];
  if (slot && slot.client === client) {
    if (markDisconnected) {
      slot.client = null;
      slot.connected = false;
      slot.disconnectedAt = Date.now();
      const opp = getOpponentSlot(room, client.color);
      if (opp && opp.connected && opp.client) {
        sendJSON(opp.client, {
          type: 'opponent_status',
          online: false,
          message: 'Opponent disconnected. Waiting for reconnection...'
        });
      }
    } else {
      room.players[client.color] = null;
      const opp = getOpponentSlot(room, client.color);
      if (opp && opp.connected && opp.client) {
        sendJSON(opp.client, {
          type: 'opponent_status',
          online: false,
          message: 'Opponent left the room.'
        });
      }
    }
  }

  if (!room.players.w && !room.players.b) {
    rooms.delete(client.roomCode);
  }
  client.roomCode = null;
  client.color = null;
}

function handleClientMessage(client, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch (_) {
    sendJSON(client, { type: 'error', message: 'Malformed message.' });
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
    sendJSON(client, { type: 'error', message: 'Invalid message format.' });
    return;
  }

  if (msg.type === 'create_room') {
    detachClientFromRoom(client, false);
    const code = generateRoomCode();
    const token = generateToken();
    rooms.set(code, {
      players: {
        w: {
          token,
          client,
          connected: true,
          disconnectedAt: null,
          userId: client.userId || null,
          username: client.username || 'Guest'
        },
        b: null
      },
      gameState: createGameState(),
      lastActivity: Date.now()
    });
    client.roomCode = code;
    client.color = 'w';
    sendJSON(client, { type: 'room_created', roomCode: code, color: 'w', playerToken: token });
    return;
  }

  if (msg.type === 'join_room') {
    const code = String(msg.roomCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      sendJSON(client, { type: 'error', message: 'Invalid room code format. Enter 6 characters.' });
      return;
    }
    if (client.roomCode === code) {
      sendJSON(client, { type: 'error', message: 'You are already in this room.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      sendJSON(client, { type: 'error', message: 'Room not found. Check the code.' });
      return;
    }
    if (room.players.w && room.players.b) {
      sendJSON(client, { type: 'error', message: 'Room is already full.' });
      return;
    }

    detachClientFromRoom(client, false);
    const assignColor = room.players.w ? 'b' : 'w';
    const token = generateToken();
    room.players[assignColor] = {
      token,
      client,
      connected: true,
      disconnectedAt: null,
      userId: client.userId || null,
      username: client.username || 'Guest'
    };
    room.lastActivity = Date.now();
    client.roomCode = code;
    client.color = assignColor;

    const opp = getOpponentSlot(room, assignColor);
    const oppOnline = Boolean(opp && opp.connected);

    sendJSON(client, {
      type: 'room_joined',
      roomCode: code,
      color: assignColor,
      playerToken: token,
      opponentOnline: oppOnline,
      opponentUsername: opp ? opp.username : null,
      moveHistory: room.gameState.moveHistory,
      gameOver: room.gameState.gameOver,
      resultText: room.gameState.resultText,
      subResultText: room.gameState.subResultText
    });

    if (opp && opp.connected && opp.client) {
      sendJSON(opp.client, {
        type: 'opponent_joined',
        opponentOnline: true,
        opponentUsername: client.username || 'Guest'
      });
    }
    return;
  }

  if (msg.type === 'reconnect') {
    const code = String(msg.roomCode || '').trim().toUpperCase();
    const token = String(msg.playerToken || '').trim();
    const room = rooms.get(code);
    if (!room || !token) {
      sendJSON(client, { type: 'reconnect_failed' });
      return;
    }

    let matchedColor = null;
    if (room.players.w && room.players.w.token === token) matchedColor = 'w';
    else if (room.players.b && room.players.b.token === token) matchedColor = 'b';

    if (!matchedColor) {
      sendJSON(client, { type: 'reconnect_failed' });
      return;
    }

    const slot = room.players[matchedColor];
    if (slot.client && slot.client !== client) {
      slot.client.roomCode = null;
      slot.client.color = null;
      try { slot.client.socket.end(); } catch (_) {}
    }

    slot.client = client;
    slot.connected = true;
    slot.disconnectedAt = null;
    room.lastActivity = Date.now();
    client.roomCode = code;
    client.color = matchedColor;

    const opp = getOpponentSlot(room, matchedColor);
    const oppOnline = Boolean(opp && opp.connected);

    sendJSON(client, {
      type: 'reconnected',
      roomCode: code,
      color: matchedColor,
      opponentOnline: oppOnline,
      opponentUsername: opp ? opp.username : null,
      moveHistory: room.gameState.moveHistory,
      gameOver: room.gameState.gameOver,
      resultText: room.gameState.resultText,
      subResultText: room.gameState.subResultText
    });

    if (opp && opp.connected && opp.client) {
      sendJSON(opp.client, { type: 'opponent_status', online: true, message: 'Opponent reconnected!' });
    }
    return;
  }

  // All remaining actions require active room membership
  if (!client.roomCode || !client.color) {
    sendJSON(client, { type: 'error', message: 'You are not in an active room.' });
    return;
  }
  const room = rooms.get(client.roomCode);
  if (!room) {
    sendJSON(client, { type: 'error', message: 'Room no longer exists.' });
    return;
  }
  const opp = getOpponentSlot(room, client.color);
  room.lastActivity = Date.now();

  if (msg.type === 'move') {
    if (!room.players.w || !room.players.b) {
      sendJSON(client, { type: 'error', message: 'Wait for an opponent to join before moving.' });
      sendJSON(client, {
        type: 'sync_state',
        moveHistory: room.gameState.moveHistory,
        gameOver: room.gameState.gameOver,
        resultText: room.gameState.resultText,
        subResultText: room.gameState.subResultText
      });
      return;
    }

    const res = validateAndApplyServerMove(room.gameState, msg.move, client.color);
    if (!res.ok) {
      sendJSON(client, { type: 'error', message: res.reason });
      sendJSON(client, {
        type: 'sync_state',
        moveHistory: room.gameState.moveHistory,
        gameOver: room.gameState.gameOver,
        resultText: room.gameState.resultText,
        subResultText: room.gameState.subResultText
      });
      return;
    }

    if (opp && opp.connected && opp.client) {
      sendJSON(opp.client, { type: 'opponent_move', move: res.move });
    }

    if (room.gameState.gameOver) {
      const wc = room.gameState.winnerColor;
      if (wc === 'w') recordRoomMatch(room, 'win', 'loss');
      else if (wc === 'b') recordRoomMatch(room, 'loss', 'win');
      else recordRoomMatch(room, 'draw', 'draw');
    }
    return;
  }

  if (msg.type === 'resign') {
    if (room.gameState.gameOver) return;
    const winner = client.color === 'w' ? 'Black' : 'White';
    const loser = client.color === 'w' ? 'White' : 'Black';
    room.gameState.gameOver = true;
    room.gameState.resultText = `${winner} wins by Resignation`;
    room.gameState.subResultText = `${loser} resigned`;

    if (client.color === 'w') recordRoomMatch(room, 'loss', 'win');
    else recordRoomMatch(room, 'win', 'loss');

    const payload = {
      type: 'game_ended',
      resultText: room.gameState.resultText,
      subResultText: room.gameState.subResultText
    };
    sendJSON(client, payload);
    if (opp && opp.connected && opp.client) sendJSON(opp.client, payload);
    return;
  }

  if (msg.type === 'offer_draw') {
    if (room.gameState.gameOver || !opp || !opp.connected || !opp.client) return;
    room.gameState.drawOfferedBy = client.color;
    sendJSON(opp.client, { type: 'draw_offered', byColor: client.color });
    return;
  }

  if (msg.type === 'draw_response') {
    if (room.gameState.gameOver || !room.gameState.drawOfferedBy || room.gameState.drawOfferedBy === client.color) return;
    room.gameState.drawOfferedBy = null;
    if (msg.accept === true) {
      room.gameState.gameOver = true;
      room.gameState.resultText = 'Draw by Agreement';
      room.gameState.subResultText = 'Both players agreed to a draw';
      recordRoomMatch(room, 'draw', 'draw');
      const payload = {
        type: 'game_ended',
        resultText: room.gameState.resultText,
        subResultText: room.gameState.subResultText
      };
      sendJSON(client, payload);
      if (opp && opp.connected && opp.client) sendJSON(opp.client, payload);
    } else if (opp && opp.connected && opp.client) {
      sendJSON(opp.client, { type: 'draw_declined' });
    }
    return;
  }

  if (msg.type === 'rematch_request') {
    if (!opp || !opp.connected || !opp.client) return;
    room.gameState.rematchRequestedBy = client.color;
    sendJSON(opp.client, { type: 'rematch_offered', byColor: client.color });
    return;
  }

  if (msg.type === 'rematch_response') {
    if (!room.gameState.rematchRequestedBy || room.gameState.rematchRequestedBy === client.color) return;
    room.gameState.rematchRequestedBy = null;
    if (msg.accept === true) {
      room.gameState = createGameState();
      sendJSON(client, { type: 'new_game' });
      if (opp && opp.connected && opp.client) sendJSON(opp.client, { type: 'new_game' });
    } else if (opp && opp.connected && opp.client) {
      sendJSON(opp.client, { type: 'rematch_declined' });
    }
    return;
  }

  if (msg.type === 'new_game') {
    room.gameState = createGameState();
    if (opp && opp.connected && opp.client) sendJSON(opp.client, { type: 'new_game' });
  }
}

// Cleanup abandoned rooms & expired sessions every 60 seconds
dbLayer.purgeExpiredSessions();
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const wConnected = room.players.w && room.players.w.connected;
    const bConnected = room.players.b && room.players.b.connected;
    if (!wConnected && !bConnected && now - room.lastActivity > ROOM_IDLE_TTL_MS) {
      rooms.delete(code);
    }
  }
  try { dbLayer.purgeExpiredSessions(); } catch (_) {}
}, 60 * 1000);

// ============================================================
// Auth Helpers, Rate Limiting & HTTP API
// ============================================================
const loginAttempts = new Map(); // ip -> { count, resetAt }
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;

function getClientIp(req) {
  return req.socket.remoteAddress || 'unknown';
}

function isLoginRateLimited(ip) {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX_ATTEMPTS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count++;
  }
}

function clearFailedLogins(ip) {
  loginAttempts.delete(ip);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) cookies[k] = decodeURIComponent(v);
  }
  return cookies;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  if (!cookies.chess_sid) return null;
  return dbLayer.getUserBySession(cookies.chess_sid);
}

function sendHttpJSON(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handleApiRequest(req, res, urlPath) {
  if (urlPath === '/api/auth/register' && req.method === 'POST') {
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      return sendHttpJSON(res, 400, { message: 'Invalid request body.' });
    }
    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      return sendHttpJSON(res, 400, { message: 'Username must be 3-20 characters (letters, numbers, underscore).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendHttpJSON(res, 400, { message: 'Please enter a valid email address.' });
    }
    if (password.length < 6 || password.length > 100) {
      return sendHttpJSON(res, 400, { message: 'Password must be between 6 and 100 characters.' });
    }
    if (password !== confirmPassword) {
      return sendHttpJSON(res, 400, { message: 'Passwords do not match.' });
    }

    const result = dbLayer.registerUser({ username, email, password });
    if (!result.ok) {
      return sendHttpJSON(res, result.status, { message: result.message });
    }
    return sendHttpJSON(res, 201, { message: 'Registration successful! You can now log in.' });
  }

  if (urlPath === '/api/auth/login' && req.method === 'POST') {
    const ip = getClientIp(req);
    if (isLoginRateLimited(ip)) {
      return sendHttpJSON(res, 429, { message: 'Too many login attempts. Please wait 15 minutes and try again.' });
    }

    let body;
    try { body = await readJsonBody(req); } catch (_) {
      return sendHttpJSON(res, 400, { message: 'Invalid request body.' });
    }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) {
      return sendHttpJSON(res, 400, { message: 'Email and password are required.' });
    }

    const user = dbLayer.authenticateUser(email, password);
    if (!user) {
      recordFailedLogin(ip);
      return sendHttpJSON(res, 401, { message: 'Invalid email or password.' });
    }

    clearFailedLogins(ip);
    const session = dbLayer.createSession(user.id);
    return sendHttpJSON(res, 200, { user }, {
      'Set-Cookie': `chess_sid=${encodeURIComponent(session.token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`
    });
  }

  if (urlPath === '/api/auth/logout' && req.method === 'POST') {
    const cookies = parseCookies(req);
    if (cookies.chess_sid) dbLayer.deleteSession(cookies.chess_sid);
    return sendHttpJSON(res, 200, { ok: true }, {
      'Set-Cookie': 'chess_sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'
    });
  }

  if (urlPath === '/api/auth/me' && req.method === 'GET') {
    const user = getAuthenticatedUser(req);
    return sendHttpJSON(res, 200, { user: user || null });
  }

  if (urlPath === '/api/profile' && req.method === 'GET') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendHttpJSON(res, 401, { message: 'Authentication required.' });
    const profile = dbLayer.getPlayerProfile(user.id);
    if (!profile) return sendHttpJSON(res, 404, { message: 'Profile not found.' });
    return sendHttpJSON(res, 200, { profile });
  }

  if (urlPath === '/api/history' && req.method === 'GET') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendHttpJSON(res, 401, { message: 'Authentication required.' });
    const history = dbLayer.getGameHistory(user.id, 50);
    return sendHttpJSON(res, 200, { history });
  }

  if (urlPath.startsWith('/api/history/') && req.method === 'GET') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendHttpJSON(res, 401, { message: 'Authentication required.' });
    const matchId = parseInt(urlPath.slice('/api/history/'.length), 10);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      return sendHttpJSON(res, 400, { message: 'Invalid match ID.' });
    }
    const match = dbLayer.getGameById(user.id, matchId);
    if (!match) return sendHttpJSON(res, 404, { message: 'Match not found.' });
    return sendHttpJSON(res, 200, { match });
  }

  if (urlPath === '/api/puzzles/progress' && req.method === 'GET') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendHttpJSON(res, 401, { message: 'Authentication required.' });
    const progress = dbLayer.getPuzzleProgress(user.id);
    return sendHttpJSON(res, 200, { progress });
  }

  if (urlPath === '/api/puzzles/solve' && req.method === 'POST') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendHttpJSON(res, 401, { message: 'Authentication required.' });
    let body;
    try { body = await readJsonBody(req); } catch (_) {
      return sendHttpJSON(res, 400, { message: 'Invalid request body.' });
    }
    const puzzleId = String(body.puzzleId || '').trim();
    const points = Number(body.points) || 10;
    const isDaily = Boolean(body.isDaily);
    const todayStr = new Date().toISOString().slice(0, 10);
    if (!puzzleId || puzzleId.length > 40) {
      return sendHttpJSON(res, 400, { message: 'Invalid puzzle ID.' });
    }
    const progress = dbLayer.recordPuzzleSolved(user.id, puzzleId, points, isDaily, todayStr);
    return sendHttpJSON(res, 200, { progress });
  }

  if (urlPath === '/api/leaderboard' && req.method === 'GET') {
    const leaderboard = dbLayer.getLeaderboard(25);
    return sendHttpJSON(res, 200, {
      leaderboard,
      rankingMethod: 'Ranked by Points (Win = 3 pts, Draw = 1 pt), tie-broken by Win %, Total Wins, and Total Matches.'
    });
  }

  return sendHttpJSON(res, 404, { message: 'API endpoint not found.' });
}

// ============================================================
// HTTP Server + WebSocket Upgrade
// ============================================================
const server = http.createServer((req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url.split('?')[0];

  if (urlPath.startsWith('/api/')) {
    handleApiRequest(req, res, urlPath).catch(() => {
      sendHttpJSON(res, 500, { message: 'Internal server error.' });
    });
    return;
  }

  let decodedPath = urlPath;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const safeRel = decodedPath.replace(/^\/+/, '');
  const filePath = path.resolve(__dirname, safeRel);

  if (filePath !== __dirname && !filePath.startsWith(__dirname + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin'
    });
    res.end(content);
  });
});

const activeSockets = new Set();

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
  );

  const authUser = getAuthenticatedUser(req);
  const client = {
    socket,
    roomCode: null,
    color: null,
    userId: authUser ? authUser.id : null,
    username: authUser ? authUser.username : 'Guest'
  };
  activeSockets.add(client);
  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    if (buffer.length + chunk.length > MAX_BUFFER_SIZE) {
      socket.destroy();
      return;
    }
    buffer = Buffer.concat([buffer, chunk]);
    const decoded = decodeFrames(buffer);
    if (decoded.error === 'PAYLOAD_TOO_LARGE') {
      sendJSON(client, { type: 'error', message: 'Message too large.' });
      socket.destroy();
      return;
    }
    buffer = decoded.remaining;

    for (const m of decoded.messages) {
      if (m.type === 'close') {
        socket.end();
      } else if (m.type === 'ping') {
        if (!socket.destroyed && m.data.length < 126) {
          socket.write(Buffer.concat([Buffer.from([0x8a, m.data.length]), m.data]));
        }
      } else if (m.type === 'text') {
        handleClientMessage(client, m.data);
      }
    }
  });

  socket.on('close', () => {
    activeSockets.delete(client);
    detachClientFromRoom(client, true);
  });
  socket.on('error', () => {
    activeSockets.delete(client);
    detachClientFromRoom(client, true);
  });
});

function gracefulShutdown() {
  clearInterval(cleanupTimer);
  for (const client of activeSockets) {
    sendJSON(client, { type: 'server_shutdown', message: 'Server is shutting down.' });
    try { client.socket.end(); } catch (_) {}
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000);
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

server.listen(PORT, () => {
  console.log(`Grandmaster Chess server running at http://localhost:${PORT}`);
});
