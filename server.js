// Sala de jogos para 2 a 8 pessoas. Rode com: node server.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const cassino = require('./games');
const festa = require('./festa');
const musica = require('./musica');
const blefe = require('./blefe');
const banca = require('./banca');
const botao = require('./botao');
const sinuca = require('./sinuca');
const quiz = require('./quiz');
const desenho = require('./desenho');
const cobras = require('./cobras');
const bots = require('./bots');

const games = { ...cassino.games, ...festa.games, ...musica.games, ...blefe.games, ...banca.games, ...botao.games, ...sinuca.games, ...quiz.games, ...desenho.games, ...cobras.games };
const { Illegal } = cassino;

const PORT = +process.env.PORT || 3777;
const HOST = process.env.HOST || '0.0.0.0';
const FAST = +process.env.FAST || 1; // só para testes: divide os tempos
const MAX = 8, START = 1000, LOAN = 500, MIN_BET = 10;
const SEAT_HOLD = 60_000; // cadeira de quem caiu fica guardada por 1 min

const seats = Array(MAX).fill(null);
let proposal = null, table = null, gameCount = 0;
const chat = [];
const no = (m) => { throw new Illegal(m); };
const online = (s) => s.bot || s.conns.size > 0;

let linkCache = [], linkAt = 0; // ler as interfaces é lento no Windows
function links() {
  if (Date.now() - linkAt < 10_000) return linkCache;
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const vpn = /vpn|radmin|hamachi|zerotier|tailscale|wireguard|tap|tun/i.test(name);
      out.push({ name, url: `http://${a.address}:${PORT}`, vpn });
    }
  }
  linkAt = Date.now();
  return (linkCache = out.sort((a, b) => b.vpn - a.vpn));
}

// ---------- mesa ----------
// Dentro de um jogo, jogador p é o índice em `players`, não a cadeira.
function openTable(name, stake, players, opts, host) {
  const n = players.length;
  const contrib = Array(n).fill(0), gone = Array(n).fill(false);
  const me = { id: ++gameCount, name, stake, list: opts.list || null, cfg: opts.cfg || null, players, host, contrib, gone, over: null, game: null, ends: 0, timer: null };
  const alive = () => table === me && !me.over;
  const t = {
    n, stake, opts, gone, contrib, starter: gameCount % n, names: players.map((s) => s.name),
    chips: (p) => players[p].chips,
    pot: () => contrib.reduce((a, b) => a + b, 0),
    here: () => players.map((_, p) => p).filter((p) => !gone[p]),
    take(p, v) {
      if (!Number.isInteger(v) || v < 0) no('Valor inválido.');
      if (v > players[p].chips) no('Fichas insuficientes.');
      players[p].chips -= v; contrib[p] += v;
    },
    settle(p, won) { players[p].chips += won; contrib[p] = 0; },
    // Um relógio por jogo: marcar outro cancela o anterior. show = aparece na tela.
    timer(ms, fn, show = false) {
      clearTimeout(me.timer);
      ms = ms / FAST;
      me.ends = show ? Date.now() + ms : 0;
      me.timer = setTimeout(() => {
        if (!alive()) return;
        me.ends = 0;
        try { fn(); } catch (e) { console.error(e); refund(me); table = null; }
        broadcast();
      }, ms);
    },
    // Aviso no meio da rodada, sem mexer no relógio do jogo.
    later(ms, fn) { setTimeout(() => { if (!alive()) return; try { fn(); } catch (e) { console.error(e); } broadcast(); }, ms / FAST); },
    // Envio leve e frequente (traços do desenho, posição das cobras), sem o estado inteiro.
    push(data, except = -1) {
      if (!alive()) return;
      const msg = `event: live\ndata: ${JSON.stringify({ t: me.id, ...data })}\n\n`;
      for (const s of seats) if (s && !s.bot && s !== players[except]) for (const res of s.conns) if (res.writableLength < 200_000) res.write(msg);
    },
    refresh: () => { if (table === me) broadcast(); }, // também envia o placar final
    alive,
    // wins: quem ganhou. payouts: divisão exata do pote. prize: prêmio da casa por vencedor.
    finish({ wins = [], reason = '', payouts = null, prize = 0, rank = null }) {
      clearTimeout(me.timer); me.ends = 0;
      const pot = t.pot(), get = Array(n).fill(0);
      if (payouts) payouts.forEach((v, p) => { get[p] = v; });
      else if (!wins.length) contrib.forEach((v, p) => { get[p] = v; });
      else {
        const each = Math.floor(pot / wins.length);
        wins.forEach((p, k) => { get[p] = each + (k < pot - each * wins.length ? 1 : 0); });
      }
      if (prize) wins.forEach((p) => { get[p] += prize; });
      const net = get.map((v, p) => v - contrib[p]);
      get.forEach((v, p) => { players[p].chips += v; contrib[p] = 0; });
      if (wins.length < n) wins.forEach((p) => players[p].wins++);
      me.over = { wins, reason, net, pot, rank };
    },
    close() { clearTimeout(me.timer); refund(me); table = null; },
  };
  me.t = t;
  table = me;
  if (stake) players.forEach((_, p) => t.take(p, stake));
  me.game = games[name].make(t);
}
function refund(tb) {
  clearTimeout(tb.timer);
  tb.players.forEach((s, p) => { s.chips += tb.contrib[p]; tb.contrib[p] = 0; });
}

// ---------- ações ----------
const running = () => table && !table.over;
const mustRun = () => { if (!running()) no('Não há partida em andamento.'); };
function drop(p) {
  if (table.gone[p]) return;
  table.gone[p] = true;
  if (table.t.here().length === 0) {
    // saiu com a rodada valendo: a aposta não volta
    if (table.game.flush) table.game.flush();
    if (table.game.locked && table.game.locked()) table.contrib.fill(0);
    return table.t.close();
  }
  table.game.drop(p);
}
function cleanProposal() {
  if (!proposal) return;
  proposal.in = proposal.in.filter((s) => seats.includes(s) && s.chips >= proposal.stake);
  if (!proposal.in.includes(proposal.from)) proposal = null;
}
const actions = {
  propose(s, m) {
    if (running()) no('Já tem uma partida rolando.');
    if (proposal) no('Já tem um convite aberto.');
    if (!Object.hasOwn(games, m.game)) no('Jogo desconhecido.');
    const def = games[m.game];
    const stake = def.stake ? m.stake : 0;
    if (def.stake) {
      if (!Number.isInteger(stake) || stake < MIN_BET) no(`A aposta mínima é ${MIN_BET}.`);
      if (stake > s.chips) no('Você não tem fichas para essa aposta.');
    }
    const opts = {};
    if (def.lists) opts.list = Object.hasOwn(def.lists, m.list) ? m.list : Object.keys(def.lists)[0];
    if (def.config) opts.cfg = Object.fromEntries(def.config.map(({ key, options, start }) => {
      const v = m.cfg?.[key];
      return [key, options.some(([x]) => x === v) ? v : start];
    }));
    // jogos sem aposta já chamam todo mundo; nos que valem fichas cada um decide
    const all = seats.filter((x) => x && online(x));
    proposal = { from: s, game: m.game, stake, opts, in: stake ? [s] : all };
  },
  enter(s) {
    if (!proposal) no('Não há convite aberto.');
    if (s.chips < proposal.stake) no('Você não tem fichas para essa aposta.');
    if (!proposal.in.includes(s)) proposal.in.push(s);
  },
  skip(s) {
    if (!proposal) return;
    if (proposal.from === s) proposal = null;
    else proposal.in = proposal.in.filter((x) => x !== s);
  },
  start(s) {
    if (!proposal || proposal.from !== s) no('Só quem chamou pode começar.');
    cleanProposal();
    const p = proposal, min = games[p.game].min;
    const list = seats.filter((x) => x && p.in.includes(x) && online(x));
    if (list.length < min) no(`Esse jogo precisa de pelo menos ${min} pessoas.`);
    proposal = null;
    openTable(p.game, p.stake, list, p.opts, s);
  },
  play(s, m) {
    mustRun();
    if (m.id !== table.id) no('Essa partida já acabou.');
    const p = table.players.indexOf(s);
    if (p < 0) no('Você está só assistindo.');
    if (table.gone[p]) no('Você saiu desta partida.');
    return table.game.act(p, m);
  },
  leave(s) {
    mustRun();
    const p = table.players.indexOf(s);
    if (p >= 0) drop(p);
  },
  remove(s, m) { // tira da partida quem perdeu a conexão
    mustRun();
    if (!Number.isInteger(m.p) || !table.players[m.p]) no('Jogador inválido.');
    if (online(table.players[m.p])) no('Essa pessoa ainda está conectada.');
    drop(m.p);
  },
  cancel(s) {
    mustRun();
    if (table.host !== s && online(table.host)) no('Só quem chamou o jogo pode encerrar.');
    if (table.game.locked && table.game.locked()) no('Espere esta rodada terminar.');
    if (table.game.flush) table.game.flush();
    table.t.close();
  },
  addBot() {
    const i = seats.findIndex((x) => !x);
    if (i < 0) no(`A sala está cheia (${MAX} lugares).`);
    const taken = seats.filter(Boolean).map((x) => x.name.toLowerCase());
    const free = bots.NAMES.filter((n) => !taken.includes(n.toLowerCase()));
    seats[i] = newSeat(free[Math.floor(Math.random() * free.length)]);
    seats[i].bot = true;
    if (proposal && !proposal.stake) proposal.in.push(seats[i]);
  },
  removeBot(s, m) {
    const b = Number.isInteger(m.seat) ? seats[m.seat] : null;
    if (!b || !b.bot) no('Esse lugar não é de um bot.');
    dropBot(b);
  },
  loan(s) {
    if (s.chips >= MIN_BET) no('Você ainda tem fichas.');
    const p = running() ? table.players.indexOf(s) : -1;
    // contra a banca dá para pegar empréstimo sem sair, se não houver aposta na mesa
    if (p >= 0 && !table.gone[p] && !(games[table.name].house && !table.contrib[p])) no('Termine a partida primeiro.');
    s.chips += LOAN; s.loans++;
  },
  exit(s) {
    if (running() && table.players.includes(s) && !table.gone[table.players.indexOf(s)]) drop(table.players.indexOf(s));
    const res = [...s.conns];
    seats[seats.indexOf(s)] = null;
    cleanProposal();
    for (const r of res) r.end('event: gone\ndata: {}\n\n');
  },
  chat(s, m) {
    const text = String(m.text || '').trim().slice(0, 200);
    if (!text) return;
    if (running() && table.game.muted) {
      const p = table.players.indexOf(s);
      if (table.game.muted(p)) no('Agora você não pode escrever no chat: estragaria o jogo.');
    }
    chat.push({ from: s.name, s, seat: seats.indexOf(s), text });
    if (chat.length > 60) chat.shift();
  },
};

const newSeat = (name) => ({ token: randomUUID(), name, chips: START, loans: 0, wins: 0, conns: new Set(), leftAt: Date.now(), bot: false, mem: {} });
function dropBot(b) {
  const p = running() ? table.players.indexOf(b) : -1;
  if (p >= 0 && !table.gone[p]) drop(p);
  seats[seats.indexOf(b)] = null;
  cleanProposal();
}
// Bots só agem com alguém de verdade na sala. Um por vez, com tempo de pensar.
function botTurn() {
  if (!seats.some((s) => s && !s.bot && online(s))) return;
  let changed = false;
  for (const s of seats) {
    if (!s || !s.bot) continue;
    const p = running() ? table.players.indexOf(s) : -1;
    if (p < 0 || table.gone[p]) {
      if (s.chips < MIN_BET) { s.chips += LOAN; s.loans++; changed = true; }
      if (proposal && s.chips >= proposal.stake && !proposal.in.includes(s)) { proposal.in.push(s); changed = true; }
      s.due = 0;
      continue;
    }
    if (games[table.name].house && s.chips < MIN_BET && !table.contrib[p]) { s.chips += LOAN; s.loans++; changed = true; }
    const move = bots.BRAIN[table.name](table.game.view(p), p, s.mem);
    if (!move) { s.due = 0; continue; }
    if (!s.due) {
      const [a, b] = bots.THINK[table.name] || [1500, 4000];
      s.due = Date.now() + (a + Math.random() * (b - a)) / FAST;
    }
    if (Date.now() < s.due) continue;
    s.due = 0;
    const { then, ...m } = move;
    try { table.game.act(p, m); if (then) then(); } catch (e) {
      if (!(e instanceof Illegal)) throw e;
      if (games[table.name].house) try { table.game.act(p, { do: 'ready' }); } catch {} // sem fichas para apostar
    }
    changed = true;
  }
  if (changed) broadcast();
}
setInterval(() => { try { botTurn(); } catch (e) { console.error(e); } }, 300 / FAST);

function join(name) {
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!name) no('Digite seu nome.');
  const busy = (s) => running() && table.players.includes(s) && !table.gone[table.players.indexOf(s)];
  const stale = (s) => s && !online(s) && Date.now() - s.leftAt > SEAT_HOLD && !busy(s);
  const same = seats.findIndex((s) => s && s.name.toLowerCase() === name.toLowerCase());
  if (same >= 0) { // mesmo nome e desconectado: volta para a própria cadeira, com fichas e partida
    if (online(seats[same])) no('Já tem alguém com esse nome na sala.');
    return (seats[same].token = randomUUID());
  }
  let i = seats.findIndex((s) => !s);
  if (i < 0) i = seats.findIndex(stale);
  if (i < 0) { // sala cheia: gente de verdade toma o lugar de um bot
    i = seats.findIndex((s) => s.bot && !busy(s));
    if (i < 0) i = seats.findIndex((s) => s.bot);
    if (i >= 0) dropBot(seats[i]);
  }
  if (i < 0) no(`A sala está cheia (${MAX} pessoas).`);
  seats[i] = newSeat(name);
  cleanProposal();
  return seats[i].token;
}

// ---------- estado enviado a cada um ----------
const catalog = Object.fromEntries(Object.entries(games).map(([k, g]) => [k, { min: g.min, stake: !!g.stake, house: !!g.house, lists: g.lists || null, config: g.config || null, powers: g.powers || null }]));
function viewFor(s) {
  const t = table, p = t ? t.players.indexOf(s) : -1;
  return {
    me: seats.indexOf(s), max: MAX, catalog, links: links(),
    seats: seats.map((x) => x && { name: x.name, chips: x.chips, loans: x.loans, wins: x.wins, online: online(x), bot: x.bot }),
    proposal: proposal && {
      from: seats.indexOf(proposal.from), game: proposal.game, stake: proposal.stake, list: proposal.opts.list || null, cfg: proposal.opts.cfg || null,
      in: proposal.in.map((x) => seats.indexOf(x)),
    },
    table: t && {
      id: t.id, name: t.name, stake: t.stake, list: t.list, cfg: t.cfg, p, over: t.over, pot: t.over ? t.over.pot : t.t.pot(),
      host: t.host === s || !online(t.host), gone: t.gone,
      left: t.ends ? Math.max(0, t.ends - Date.now()) : null,
      players: t.players.map((x) => ({ name: x.name, seat: seats.indexOf(x), online: online(x), chips: x.chips })),
      g: t.game.view(p),
    },
    chat: chat.map((c) => ({ from: c.from, seat: c.seat, mine: c.s === s, text: c.text })),
  };
}
function broadcast() {
  for (const s of seats) {
    if (!s || !online(s)) continue;
    const data = `data: ${JSON.stringify(viewFor(s))}\n\n`;
    for (const res of s.conns) res.write(data);
  }
}
setInterval(() => { for (const s of seats) if (s) for (const r of s.conns) r.write(': ping\n\n'); }, 15_000);

// ---------- http ----------
function readBody(req) {
  return new Promise((ok, fail) => {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 8192) { fail(new Illegal('Mensagem grande demais.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      try {
        const m = JSON.parse(Buffer.concat(parts).toString('utf8'));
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
    if (req.method === 'GET' && url.pathname === '/audio') {
      // o endereço é aleatório: não entrega nome da música nem do cantor
      const clip = musica.clip(url.searchParams.get('id'));
      if (!clip) return json(res, 404, { error: 'Trecho não encontrado.' });
      res.writeHead(200, { 'content-type': clip.type, 'content-length': clip.data.length, 'cache-control': 'no-store' });
      return res.end(clip.data);
    }
    if (req.method === 'GET' && url.pathname === '/foto') { // também sem entregar a resposta
      const f = quiz.foto(url.searchParams.get('id'));
      if (!f) return json(res, 404, { error: 'Imagem não encontrada.' });
      res.writeHead(200, { 'content-type': f.type, 'content-length': f.data.length, 'cache-control': 'no-store' });
      return res.end(f.data);
    }
    if (req.method === 'GET' && url.pathname === '/live') { // quem chegou no meio pede o que perdeu
      if (!seats.some((x) => x && x.token === url.searchParams.get('token'))) return json(res, 400, { error: 'Você saiu da sala.' });
      return json(res, 200, table?.game.live ? { t: table.id, ...table.game.live() } : {});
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
      const s = seats.find((x) => x && x.token === m.token);
      if (!s) no('Você saiu da sala. Recarregue a página.');
      if (!Object.hasOwn(actions, m.type)) no('Ação desconhecida.');
      const quiet = actions[m.type](s, m) === 'quiet'; // rascunhos não redesenham a tela dos outros
      json(res, 200, { ok: true });
      return quiet ? undefined : broadcast();
    }
    json(res, 404, { error: 'Não encontrado.' });
  } catch (e) {
    if (!(e instanceof Illegal)) console.error(e);
    if (!res.headersSent) json(res, 400, { error: e instanceof Illegal ? e.message : 'Erro no servidor.' });
  }
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `A porta ${PORT} já está em uso. A sala já está aberta em outra janela?` : e.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log('\n  SALA ABERTA (até 8 pessoas)\n');
  console.log(`  Você:       http://localhost:${PORT}`);
  for (const l of links()) console.log(`  ${l.vpn ? 'Amigos:    ' : 'Rede local:'} ${l.url}   (${l.name})`);
  console.log('\n  Deixe esta janela aberta enquanto jogam. Ctrl+C fecha.\n');
});
