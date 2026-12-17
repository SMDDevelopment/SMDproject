const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true }, transports: ['websocket', 'polling'] });
app.use(express.static('public'));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'modern-combat-online' }));

const rooms = new Map();
const MAX_PLAYERS = 2;
const ARENA = { minX: -42, maxX: 42, minZ: -32, maxZ: 32 };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function makeCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => alphabet[crypto.randomInt(alphabet.length)]).join(''); }
  while (rooms.has(code));
  return code;
}
function publicRoom(room) {
  return { code: room.code, players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: p.hp, score: p.score, color: p.color })) };
}
function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.data.roomCode = null;
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  if (room.players.size === 0) rooms.delete(code);
  else {
    io.to(code).emit('room-state', publicRoom(room));
    io.to(code).emit('notice', 'Игрок покинул комнату');
  }
}

io.on('connection', socket => {
  socket.on('create-room', ({ name } = {}, cb = () => {}) => {
    leaveRoom(socket);
    const code = makeCode();
    const room = { code, players: new Map(), createdAt: Date.now() };
    room.players.set(socket.id, { id: socket.id, name: String(name || 'Игрок 1').slice(0, 18), x: -7, y: 1.7, z: 0, yaw: 0, hp: 100, score: 0, color: 0x31a8ff, lastUpdate: 0 });
    rooms.set(code, room);
    socket.join(code); socket.data.roomCode = code;
    cb({ ok: true, code, playerId: socket.id, state: publicRoom(room) });
    socket.emit('room-state', publicRoom(room));
  });

  socket.on('join-room', ({ code, name } = {}, cb = () => {}) => {
    leaveRoom(socket);
    const normalized = String(code || '').trim().toUpperCase();
    const room = rooms.get(normalized);
    if (!room) return cb({ ok: false, error: 'Комната с таким кодом не найдена.' });
    if (room.players.size >= MAX_PLAYERS) return cb({ ok: false, error: 'Комната уже заполнена.' });
    const spawn = room.players.size === 0 ? -7 : 7;
    room.players.set(socket.id, { id: socket.id, name: String(name || 'Игрок 2').slice(0, 18), x: spawn, y: 1.7, z: 0, yaw: Math.PI, hp: 100, score: 0, color: 0xff9b36, lastUpdate: 0 });
    socket.join(normalized); socket.data.roomCode = normalized;
    cb({ ok: true, code: normalized, playerId: socket.id, state: publicRoom(room) });
    io.to(normalized).emit('room-state', publicRoom(room));
    io.to(normalized).emit('notice', 'Игрок подключился. Матч готов!');
  });

  socket.on('player-update', data => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const p = room.players.get(socket.id);
    if (!p || !data || Date.now() - p.lastUpdate < 25) return;
    p.lastUpdate = Date.now();
    p.x = clamp(Number(data.x) || 0, ARENA.minX, ARENA.maxX);
    p.z = clamp(Number(data.z) || 0, ARENA.minZ, ARENA.maxZ);
    p.y = clamp(Number(data.y) || 1.7, 0.8, 8);
    p.yaw = Number.isFinite(data.yaw) ? data.yaw : p.yaw;
    socket.to(room.code).emit('player-moved', { id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  });

  socket.on('shoot', data => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !data) return;
    const shooter = room.players.get(socket.id);
    if (!shooter || shooter.hp <= 0) return;
    const o = data.origin || {}, d = data.direction || {};
    const ox = Number(o.x), oy = Number(o.y), oz = Number(o.z);
    let dx = Number(d.x), dy = Number(d.y), dz = Number(d.z);
    if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return;
    const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
    let hit = null, bestT = 70;
    for (const target of room.players.values()) {
      if (target.id === shooter.id || target.hp <= 0) continue;
      const cx = target.x - ox, cy = target.y - oy, cz = target.z - oz;
      const t = cx * dx + cy * dy + cz * dz;
      if (t < 0 || t > bestT) continue;
      const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
      const dist = Math.hypot(target.x - px, target.y - py, target.z - pz);
      if (dist < 0.8) { bestT = t; hit = target; }
    }
    io.to(room.code).emit('shot-effect', { shooterId: shooter.id, origin: { x: ox, y: oy, z: oz }, direction: { x: dx, y: dy, z: dz }, hitId: hit?.id || null });
    if (hit) {
      hit.hp = Math.max(0, hit.hp - 25);
      if (hit.hp === 0) { shooter.score += 1; hit.hp = 100; hit.x = hit.id === [...room.players.keys()][0] ? -7 : 7; hit.z = 0; }
      io.to(room.code).emit('room-state', publicRoom(room));
      io.to(room.code).emit('hit-confirm', { targetId: hit.id, shooterId: shooter.id, damage: 25 });
    }
  });

  socket.on('disconnect', () => leaveRoom(socket));
});

const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => console.log(`Modern Combat server listening on ${port}`));
