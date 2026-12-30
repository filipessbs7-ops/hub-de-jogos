// Cassino para dois. Rode com: node server.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const { games, Illegal } = require('./games');

const PORT = +process.env.PORT || 3777;
const HOST = process.env.HOST || '0.0.0.0';
const START = 1000, LOAN = 500, MIN_BET = 10;
const SEAT_HOLD = 30_000; // cadeira de quem caiu fica guardada por 30 s

const seats = [null, null];
let proposal = null, table = null, gameCount = 0;
const chat = [];
const no = (m) => { throw new Illegal(m); };

function links() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const vpn = /vpn|radmin|hamachi|zerotier|tailscale|wireguard|tap|tun/i.test(name);
      out.push({ name, url: `http://${a.address}:${PORT}`, vpn });
    }
  }
  return out.sort((a, b) => b.vpn - a.vpn);
}

// ---------- mesa ----------
function openTable(name, stake) {
  const contrib = [0, 0];
  const me = { id: ++gameCount, name, stake, over: null, game: null, contrib };
  const alive = () => table === me && !me.over;
  const t = {
    stake, starter: gameCount % 2, names: seats.map((s) => s.name),
    chips: (i) => seats[i].chips,
    pot: () => contrib[0] + contrib[1],
    take(i, n) {
      if (!Number.isInteger(n) || n < 0) no('Valor inválido.');
      if (n > seats[i].chips) no('Fichas insuficientes.');
      seats[i].chips -= n; contrib[i] += n;
    },
    give(i, n) { seats[i].chips += n; contrib[i] -= n; },
    settle(i, won) { seats[i].chips += won; contrib[i] = 0; },
    finish(w, reason) {
      const pot = t.pot();
      if (w === null) refund(me);
      else { seats[w].chips += pot; seats[w].wins++; }
      me.over = { winner: w, reason, gain: w === null ? 0 : contrib[1 - w], pot };
      contrib[0] = contrib[1] = 0;
    },
    close() { refund(me); table = null; },
    later(ms, fn) {
      setTimeout(() => { if (alive()) { fn(); broadcast(); } }, ms);
    },
  };
  me.t = t;
  table = me;
  if (stake) { t.take(0, stake); t.take(1, stake); }
  me.game = games[name](t);
}

function refund(tb) {
  for (const i of [0, 1]) { seats[i].chips += tb.contrib[i]; tb.contrib[i] = 0; }
}

// ---------- ações ----------
const running = () => table && !table.over;
const actions = {
  propose(i, m) {
    if (!seats[1 - i]) no('Espere seu amigo entrar.');
    if (running()) no('Já tem uma partida rolando.');
    if (proposal) no('Já tem um convite aberto.');
    if (!Object.hasOwn(games, m.game)) no('Jogo desconhecido.');
    const stake = m.game === 'roleta' ? 0 : m.stake;
    if (m.game !== 'roleta') {
      if (!Number.isInteger(stake) || stake < MIN_BET) no(`A aposta mínima é ${MIN_BET}.`);
      if (stake > seats[i].chips) no('Você não tem fichas para essa aposta.');
      if (stake > seats[1 - i].chips) no(`${seats[1 - i].name} só tem ${seats[1 - i].chips} fichas.`);
    }
    proposal = { from: i, game: m.game, stake };
  },
  accept(i) {
    if (!proposal || proposal.from === i) no('Não há convite para aceitar.');
    const p = proposal; proposal = null;
    openTable(p.game, p.stake);
  },
  decline() { proposal = null; },
  play(i, m) {
    if (!running()) no('Não há partida em andamento.');
    if (m.id !== table.id) no('Essa partida já acabou.');
    table.game.act(i, m);
  },
  forfeit(i) {
    if (!running() || table.name === 'roleta') no('Não há partida para desistir.');
    table.t.finish(1 - i, `${seats[i].name} desistiu.`);
  },
  abort(i) {
    if (!running()) no('Não há partida em andamento.');
    if (seats[1 - i].conns.size) no('Seu amigo ainda está conectado.');
    refund(table); table = null;
  },
  loan(i) {
    if (running()) no('Termine a partida primeiro.');
    if (seats[i].chips >= MIN_BET) no('Você ainda tem fichas.');
    seats[i].chips += LOAN; seats[i].loans++; proposal = null;
  },
  chat(i, m) {
    const text = String(m.text || '').trim().slice(0, 200);
    if (!text) return;
    chat.push({ from: seats[i].name, seat: i, text });
    if (chat.length > 50) chat.shift();
  },
};

function join(name) {
  name = String(name || '').trim().slice(0, 16);
  if (!name) no('Digite seu nome.');
  let i = seats.findIndex((s) => !s);
  if (i < 0) i = seats.findIndex((s) => !s.conns.size && Date.now() - s.leftAt > SEAT_HOLD);
  if (i < 0) no('A mesa já tem dois jogadores. Se alguém caiu, tente de novo em 30 segundos.');
  if (seats[1 - i] && seats[1 - i].name.toLowerCase() === name.toLowerCase()) no('Seu amigo já está usando esse nome.');
  if (seats[i]) { // assumindo a cadeira de quem saiu
    if (running()) refund(table);
    table = null; proposal = null;
  }
  seats[i] = { token: randomUUID(), name, chips: START, loans: 0, wins: 0, conns: new Set(), leftAt: Date.now() };
  return seats[i].token;
}

// ---------- estado enviado a cada um ----------
function viewFor(i) {
  const pub = (s) => s && { name: s.name, chips: s.chips, loans: s.loans, wins: s.wins, online: s.conns.size > 0 };
  return {
    me: pub(seats[i]), opp: pub(seats[1 - i]),
    links: seats[1 - i] ? [] : links(),
    proposal: proposal && { mine: proposal.from === i, game: proposal.game, stake: proposal.stake },
    table: table && {
      id: table.id, name: table.name, stake: table.stake,
      over: table.over && { ...table.over, winner: table.over.winner === null ? null : table.over.winner === i ? 'me' : 'opp' },
      g: table.game.view(i),
    },
    chat: chat.map((c) => ({ from: c.from, mine: c.seat === i, text: c.text })),
  };
}
function broadcast() {
  seats.forEach((s, i) => {
    if (!s || !s.conns.size) return;
    const data = `data: ${JSON.stringify(viewFor(i))}\n\n`;
    for (const res of s.conns) res.write(data);
  });
}
setInterval(() => { for (const s of seats) if (s) for (const r of s.conns) r.write(': ping\n\n'); }, 15_000);

// ---------- http ----------
function readBody(req) {
  return new Promise((ok, fail) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 4096) { fail(new Illegal('Mensagem grande demais.')); req.destroy(); } });
    req.on('end', () => {
      try {
        const m = JSON.parse(b);
        if (!m || typeof m !== 'object') throw 0;
        ok(m);
      } catch { fail(new Illegal('Mensagem inválida.')); }
    });
    req.on('error', fail);
  });
}
const json = (res, code, obj) => {
  if (res.destroyed) return;
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      const s = seats.find((x) => x && x.token === url.searchParams.get('token'));
      if (!s) return res.end('event: gone\ndata: {}\n\n');
      s.conns.add(res);
      req.on('close', () => { s.conns.delete(res); s.leftAt = Date.now(); broadcast(); });
      return broadcast();
    }
    if (req.method === 'POST' && url.pathname === '/join') {
      const token = join((await readBody(req)).name);
      json(res, 200, { token });
      return broadcast();
    }
    if (req.method === 'POST' && url.pathname === '/action') {
      const m = await readBody(req);
      const i = seats.findIndex((s) => s && s.token === m.token);
      if (i < 0) no('Você saiu da mesa. Recarregue a página.');
      if (!Object.hasOwn(actions, m.type)) no('Ação desconhecida.');
      actions[m.type](i, m);
      json(res, 200, { ok: true });
      return broadcast();
    }
    json(res, 404, { error: 'Não encontrado.' });
  } catch (e) {
    if (!(e instanceof Illegal)) console.error(e);
    if (!res.headersSent) json(res, 400, { error: e instanceof Illegal ? e.message : 'Erro no servidor.' });
  }
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `A porta ${PORT} já está em uso. O cassino já está aberto em outra janela?` : e.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log('\n  CASSINO ABERTO\n');
  console.log(`  Você:       http://localhost:${PORT}`);
  for (const l of links()) console.log(`  ${l.vpn ? 'Seu amigo: ' : 'Rede local:'} ${l.url}   (${l.name})`);
  console.log('\n  Deixe esta janela aberta enquanto jogam. Ctrl+C fecha.\n');
});
