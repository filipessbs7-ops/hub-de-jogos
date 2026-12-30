// Futebol de botão: dois times, um peteleco por vez. A física roda aqui e cada
// tela só repete os quadros prontos, então todo mundo vê exatamente a mesma jogada.
const { randomInt } = require('crypto');
const { no, shuffle, range, join } = require('./games');

const FAST = +process.env.FAST || 1;
const EXTRA = 10; // empatou no limite de lances: até 10 de gol de ouro
const TURN = 30_000, STUCK = 8; // lances seguidos sem ninguém tocar na bola
const FPS = 30;

// Campo de 1000 x 600; os gols ficam nos lados, entre G0 e G1.
const W = 1000, H = 600, G0 = 215, G1 = 385, NET = 48, CORNER = 70;
const POWER = 1300, ROCKET = 1.75; // velocidade do peteleco mais forte
const TIMES = ['Vermelho', 'Azul'];
// Peças: 0 = bola; depois os botões do time 0 e os do time 1. O primeiro de cada time é o goleiro.
const GK = [45, 300], KEEPER = 36, WALL = 64;
const LINHA = { // posição dos botões de linha, conforme quantos há no time (contando o goleiro)
  2: [[300, 300]],
  3: [[260, 190], [260, 410]],
  4: [[180, 300], [330, 170], [330, 430]],
  5: [[190, 190], [190, 410], [400, 180], [400, 420]],
  6: [[190, 190], [190, 410], [330, 300], [410, 120], [410, 480]],
  7: [[180, 180], [180, 420], [260, 300], [390, 120], [390, 480], [385, 300]],
  8: [[170, 170], [170, 430], [190, 300], [300, 220], [300, 380], [410, 120], [410, 480]],
  9: [[170, 140], [170, 460], [170, 300], [290, 210], [290, 390], [410, 110], [410, 490], [385, 300]],
  10: [[160, 120], [160, 240], [160, 360], [160, 480], [290, 200], [290, 400], [410, 110], [410, 490], [385, 300]],
  11: [[160, 110], [160, 237], [160, 363], [160, 490], [285, 170], [285, 300], [285, 430], [410, 90], [410, 510], [395, 300]],
};
const fields = {};
function field(size) {
  if (fields[size]) return fields[size];
  const team = [GK, ...LINHA[size]], start = [[W / 2, H / 2], ...team, ...team.map(([x, y]) => [W - x, y])];
  const keeper = (i) => i === 1 || i === size + 1;
  return (fields[size] = {
    size, start, keeper, side: (i) => (i <= size ? 0 : 1),
    radius: start.map((_, i) => (i === 0 ? 12 : keeper(i) ? KEEPER : size > 8 ? 24 : 27)),
    mass: start.map((_, i) => (i === 0 ? 0.35 : keeper(i) ? 2.5 : 1)),
  });
}

// Superpoderes: cada um vale por um lance.
const PODERES = {
  foguete: ['Foguete', 'Seu peteleco sai quase duas vezes mais forte.'],
  gigante: ['Gigante', 'O botão que você jogar dobra de tamanho neste lance.'],
  fantasma: ['Fantasma', 'O botão que você jogar atravessa os adversários.'],
  teleguiada: ['Bola teleguiada', 'Depois do toque, a bola faz curva para o gol.'],
  bomba: ['Bomba', 'No primeiro toque explode e joga tudo para longe.'],
  dupla: ['Jogada dupla', 'Você joga de novo logo em seguida.'],
  muralha: ['Muralha', 'Seu goleiro fica enorme até o time jogar de novo.'],
};
const HAND = 3; // poderes que cada um consegue guardar
const BLAST = 240;

// Raios em vigor: walls = times com a muralha de pé; big = botão gigante.
const radii = (F, walls, big = 0) => F.radius.map((r, k) => (k && k === big ? Math.max(r * 2, 60) : F.keeper(k) && walls[F.side(k)] ? WALL : r));

// Devolve { pos, frames, hits, goal, touched, boom }. goal = lado que marcou, ou null.
function simulate(F, from, i, vx, vy, { hz = 480, power = null, R = F.radius } = {}) {
  const b = from.map(([x, y], k) => ({ x, y, vx: 0, vy: 0, r: R[k], m: F.mass[k] * (k && k === i && power === 'gigante' ? 3 : 1) }));
  const me = F.side(i), passes = (q) => power === 'fantasma' && F.side(q) !== me;
  let boom = null;
  const dt = 1 / hz, every = hz / FPS, frames = [], hits = [];
  let goal = null, touched = false, stopAt = 9 * hz;
  b[i].vx = vx; b[i].vy = vy;
  const snap = () => frames.push(b.map((o) => [o.x, o.y]));
  const hit = (s, v) => { if (v > 60 && hits.length < 40) hits.push([Math.round(s * dt * 1000), Math.min(1, v / POWER)]); };
  // bate numa superfície parada cuja normal (nx, ny) aponta para dentro do campo
  function bounce(o, nx, ny, depth, e, s) {
    o.x += nx * depth; o.y += ny * depth;
    const v = o.vx * nx + o.vy * ny;
    if (v >= 0) return;
    o.vx -= (1 + e) * v * nx; o.vy -= (1 + e) * v * ny;
    hit(s, -v);
  }
  function walls(o, ball, s) {
    const e = 0.7, r = o.r;
    if (ball) {
      for (const px of [0, W]) for (const py of [G0, G1]) { // traves
        const dx = o.x - px, dy = o.y - py, d = Math.hypot(dx, dy);
        if (d < r && d > 0) bounce(o, dx / d, dy / d, r - d, e, s);
      }
      if (o.x < 0 || o.x > W) { // dentro da rede
        if (o.y < G0 + r) bounce(o, 0, 1, G0 + r - o.y, 0.2, s);
        if (o.y > G1 - r) bounce(o, 0, -1, o.y - G1 + r, 0.2, s);
        if (o.x < r - NET) bounce(o, 1, 0, r - NET - o.x, 0.15, s);
        if (o.x > W + NET - r) bounce(o, -1, 0, o.x - W - NET + r, 0.15, s);
        return;
      }
    }
    const cx = o.x < CORNER ? CORNER : o.x > W - CORNER ? W - CORNER : null;
    const cy = o.y < CORNER ? CORNER : o.y > H - CORNER ? H - CORNER : null;
    if (cx !== null && cy !== null) { // canto arredondado: a bola não fica presa
      const dx = cx - o.x, dy = cy - o.y, d = Math.hypot(dx, dy), over = d - (CORNER - r);
      if (over > 0) bounce(o, dx / d, dy / d, over, e, s);
      return;
    }
    if (o.y < r) bounce(o, 0, 1, r - o.y, e, s);
    if (o.y > H - r) bounce(o, 0, -1, o.y - H + r, e, s);
    if (ball && o.y > G0 && o.y < G1) return; // boca do gol
    if (o.x < r) bounce(o, 1, 0, r - o.x, e, s);
    if (o.x > W - r) bounce(o, -1, 0, o.x - W + r, e, s);
  }
  function explode(x, y, s) {
    boom = [Math.round(s * dt * 1000), Math.round(x), Math.round(y)];
    b.forEach((o, k) => {
      const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1;
      if (k === i || d > BLAST) return;
      const v = 1100 * (1 - d / BLAST) / Math.sqrt(o.m);
      o.vx += dx / d * v; o.vy += dy / d * v;
      if (!k) touched = true;
    });
    hit(s, POWER);
  }
  snap();
  for (let s = 1; s <= stopAt; s++) {
    let moving = false;
    b.forEach((o, k) => {
      const v = Math.hypot(o.vx, o.vy);
      o.go = v > 0; // peça parada não precisa de conta
      if (!v) return;
      const lose = (k ? 700 : 280 + 0.9 * v) * dt; // o botão raspa mais que a bola
      if (v <= lose) { o.vx = o.vy = 0; return; }
      o.vx *= 1 - lose / v; o.vy *= 1 - lose / v;
      o.x += o.vx * dt; o.y += o.vy * dt;
      moving = true;
    });
    if (power === 'teleguiada' && touched && goal === null) { // a bola vira aos poucos para o gol
      const o = b[0], v = Math.hypot(o.vx, o.vy);
      if (v > 0) {
        const want = Math.atan2(H / 2 - o.y, (me ? 0 : W) - o.x), now = Math.atan2(o.vy, o.vx);
        const diff = Math.atan2(Math.sin(want - now), Math.cos(want - now)), a = now + Math.max(-3.5 * dt, Math.min(3.5 * dt, diff));
        o.vx = Math.cos(a) * v; o.vy = Math.sin(a) * v;
      }
    }
    for (let p = 0; p < b.length; p++) for (let q = p + 1; q < b.length; q++) {
      const a = b[p], c = b[q];
      if (!a.go && !c.go) continue;
      const dx = c.x - a.x, dy = c.y - a.y, min = a.r + c.r;
      if (dx > min || dx < -min || dy > min || dy < -min) continue;
      if ((p === i && passes(q)) || (q === i && p && passes(p))) continue;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d >= min) continue;
      const nx = dx / d, ny = dy / d, ia = 1 / a.m, ic = 1 / c.m, push = (min - d) / (ia + ic);
      a.go = c.go = true;
      a.x -= nx * push * ia; a.y -= ny * push * ia; c.x += nx * push * ic; c.y += ny * push * ic;
      const v = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (v <= 0) continue;
      if (p === 0) touched = true;
      const j = (1 + (p === 0 ? 0.85 : 0.75)) * v / (ia + ic);
      a.vx -= j * ia * nx; a.vy -= j * ia * ny; c.vx += j * ic * nx; c.vy += j * ic * ny;
      hit(s, v);
      if (power === 'bomba' && !boom && (p === i || q === i)) explode(a.x + nx * a.r, a.y + ny * a.r, s);
    }
    b.forEach((o, k) => walls(o, k === 0, s));
    if (goal === null && (b[0].x < -b[0].r || b[0].x > W + b[0].r)) {
      goal = b[0].x < 0 ? 1 : 0;
      stopAt = Math.min(stopAt, s + Math.round(0.6 * hz));
    }
    if (s % every === 0) snap();
    if (!moving) break;
  }
  snap();
  return { pos: frames.at(-1), frames, hits, goal, touched, boom };
}

// Separa peças que ficaram umas em cima das outras (gigante, fantasma e muralha).
function settle(F, from, R) {
  const o = from.map((a) => [...a]);
  const fit = () => o.forEach((a, k) => { a[0] = Math.max(R[k], Math.min(W - R[k], a[0])); a[1] = Math.max(R[k], Math.min(H - R[k], a[1])); });
  fit(); // antes de checar: a bola pode ter parado em cima da linha do gol
  for (let n = 0; n < 80; n++) {
    let bad = false;
    for (let p = 0; p < o.length; p++) for (let q = p + 1; q < o.length; q++) {
      let dx = o[q][0] - o[p][0], dy = o[q][1] - o[p][1];
      if (Math.abs(dy) < 0.5) dy = dy < 0 ? -0.5 : 0.5; // alinhadas: escolhe um lado
      const d = Math.hypot(dx, dy), over = R[p] + R[q] - d;
      if (over <= 0.01) continue;
      bad = true;
      const wp = 1 / R[p] ** 2, wq = 1 / R[q] ** 2, k = (over + 0.05) / d / (wp + wq);
      o[p][0] -= dx * k * wp; o[p][1] -= dy * k * wp; o[q][0] += dx * k * wq; o[q][1] += dy * k * wq;
    }
    fit();
    if (!bad) return o;
  }
  // ainda há peça espremida: vai para o lugar livre mais perto
  const over = (k, x, y) => o.some(([a, c], q) => q !== k && Math.hypot(a - x, c - y) < R[k] + R[q]);
  for (const k of range(o.length).sort((a, b) => R[a] - R[b])) {
    const [x, y] = o[k];
    if (!over(k, x, y)) continue;
    search: for (let d = 5; d < 700; d += 5) for (let a = 0; a < 16; a++) {
      const u = x + Math.cos(a * Math.PI / 8) * d, v = y + Math.sin(a * Math.PI / 8) * d;
      if (u < R[k] || u > W - R[k] || v < R[k] || v > H - R[k] || over(k, u, v)) continue;
      o[k] = [u, v];
      break search;
    }
  }
  return o;
}
function glide(frames, a, b) {
  if (b.some((o, k) => Math.abs(o[0] - a[k][0]) + Math.abs(o[1] - a[k][1]) > 0.05)) {
    for (let s = 1; s <= 10; s++) frames.push(a.map(([x, y], k) => [x + (b[k][0] - x) * s / 10, y + (b[k][1] - y) * s / 10]));
  }
}
// Terminado o lance, o goleiro volta para o lugar se não houver nada no caminho.
function returnKeepers(F, pos, frames, R, tidy) {
  const out = tidy ? settle(F, pos, R) : pos.map((o) => [...o]);
  for (const k of [1, F.size + 1]) {
    const x = Math.max(GK[0], R[k]), home = [k === 1 ? x : W - x, GK[1]];
    if (out.every(([a, c], q) => q === k || Math.hypot(a - home[0], c - home[1]) > R[k] + R[q])) out[k] = home;
  }
  glide(frames, pos, out);
  return out;
}
const r1 = (v) => Math.round(v * 10) / 10;
const flat = (pos) => pos.flat().map(r1);
// manda só as peças que saíram do lugar
function pack(frames) {
  const ids = range(frames[0].length).filter((k) => frames.some((f) => Math.abs(f[k][0] - frames[0][k][0]) + Math.abs(f[k][1] - frames[0][k][1]) > 0.05));
  return { ids, fps: FPS, f: frames.map((f) => ids.flatMap((k) => [r1(f[k][0]), r1(f[k][1])])) };
}

function botao(t) {
  const cfg = { goals: 3, size: 6, powers: 0, ...t.opts?.cfg }, F = field(cfg.size), START = F.start;
  const GOALS = cfg.goals, MOVES = GOALS <= 3 ? 40 : GOALS * 14; // partida longa ganha mais lances
  const hands = range(t.n).map(() => []), walls = [false, false];
  let R = F.radius, used = null, boom = null;
  const teams = [[], []], side0 = randomInt(2);
  shuffle(range(t.n)).forEach((p, k) => teams[k % 2].push(p));
  const score = [0, 0], idx = [0, 0];
  let pos = START, side = side0, turn = -1, phase = 'aim', path = null, hits = [], began = 0;
  let moves = 0, step = 0, idle = 0, last = null, note = '';
  const squad = (s) => teams[s].filter((p) => !t.gone[p]);
  const decided = () => Math.max(...score) >= GOALS || (moves >= MOVES && score[0] !== score[1]) || moves >= MOVES + EXTRA;

  function aim(s, again = -1) { // again = quem usou a jogada dupla
    const team = squad(s), more = again >= 0 && !t.gone[again];
    side = s; phase = 'aim'; path = boom = used = null; hits = []; step++;
    turn = more ? again : team[idx[s]++ % team.length];
    if (!more) {
      walls[s] = false;
      const h = hands[turn], fresh = Object.keys(PODERES).filter((k) => !h.includes(k));
      if (cfg.powers && h.length < HAND) h.push(fresh[randomInt(fresh.length)]);
    }
    R = radii(F, walls);
    t.timer(TURN, () => { note = `${t.names[turn]} demorou e perdeu a vez.`; moves++; idle++; follow(1 - side); }, true);
  }
  function follow(s, again) {
    if (decided()) return end();
    if (idle >= STUCK) { idle = 0; pos = START; walls.fill(false); note = 'Ninguém tocava na bola. Tudo de volta ao centro.'; }
    aim(s, again);
  }
  function flick(p, i, vx, vy, power) {
    const boost = power === 'foguete' ? ROCKET : 1;
    R = radii(F, walls, power === 'gigante' ? i : 0);
    const sim = simulate(F, power === 'gigante' ? settle(F, pos, R) : pos, i, vx * boost, vy * boost, { power, R });
    if (power) hands[p].splice(hands[p].indexOf(power), 1);
    if (power === 'muralha') walls[side] = true;
    used = power && { p, k: power }; boom = sim.boom;
    const after = sim.goal === null ? returnKeepers(F, sim.pos, sim.frames, radii(F, walls), !!power || walls.includes(true)) : sim.pos;
    phase = 'move'; turn = -1; note = ''; moves++; step++;
    idle = sim.touched ? 0 : idle + 1;
    path = pack(sim.frames); hits = sim.hits; began = Date.now();
    t.timer(sim.frames.length * 1000 / FPS + 350, () => {
      pos = after; path = null; hits = [];
      if (sim.goal === null) return power === 'dupla' ? follow(side, p) : follow(1 - side);
      score[sim.goal]++;
      last = { p, side: sim.goal, own: sim.goal !== side };
      phase = 'goal'; step++;
      t.timer(2600, () => {
        if (decided()) return end();
        pos = START; idle = 0; walls.fill(false);
        aim(1 - sim.goal); // quem levou o gol dá a saída
      });
    });
  }
  function end() {
    turn = -1;
    const [a, b] = score;
    if (a === b) return t.finish({ reason: `Empate em ${a} a ${b}.` });
    const s = a > b ? 0 : 1, wins = squad(s);
    t.finish({ wins, prize: 150, reason: `Time ${TIMES[s]} (${join(wins.map((p) => t.names[p]))}) venceu por ${Math.max(a, b)} a ${Math.min(a, b)}.` });
  }
  aim(side);

  return {
    act(p, m) {
      if (m.do !== 'flick') no('Jogada inválida.');
      if (phase !== 'aim' || turn !== p) no('Não é sua vez.');
      if (!Number.isInteger(m.i) || m.i < 1 || m.i >= START.length || F.side(m.i) !== side) no('Escolha um botão do seu time.');
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) no('Peteleco inválido.');
      const power = m.power ?? null;
      if (power !== null && !hands[p].includes(power)) no('Você não tem esse poder.');
      const f = Math.hypot(m.x, m.y); // (x, y) = direção; o tamanho é a força, de 0 a 1
      if (f < 0.03) no('Puxe um pouco mais.');
      const k = POWER * Math.min(1, f) / f;
      flick(p, m.i, m.x * k, m.y * k, power);
    },
    drop(p) {
      const s = teams[0].includes(p) ? 0 : 1;
      if (!squad(s).length) return t.finish({ wins: squad(1 - s), prize: 150, reason: `O time ${TIMES[s]} abandonou o campo.` });
      if (phase === 'aim' && turn === p) aim(side);
    },
    view: (me) => ({
      size: F.size, r: R, powers: !!cfg.powers, hand: hands[me] || [], held: hands.map((h) => h.length), used, boom, walls: [...walls],
      phase, turn, side, step, teams, score, moves, max: MOVES, goals: GOALS, golden: moves >= MOVES, last, note,
      pos: flat(pos), path, hits, at: phase === 'move' ? (Date.now() - began) * FAST : 0,
    }),
  };
}

// O bot testa petelecos na mesma física e joga o melhor, com a mão um pouco trêmula.
function bot(g, p, mem) {
  if (g.turn !== p) return null;
  const key = g.step + g.pos.join();
  if (mem.botao?.key === key) return mem.botao.move;
  const F = field(g.size), pos = range(F.start.length).map((k) => [g.pos[k * 2], g.pos[k * 2 + 1]]);
  const s = g.side, goalX = s ? 0 : W, [bx, by] = pos[0];
  const power = g.hand.length && Math.random() < 0.6 ? g.hand[randomInt(g.hand.length)] : null, boost = power === 'foguete' ? ROCKET : 1;
  let best = null;
  // com muitos botões, só vale testar os mais perto da bola
  const near = range(F.size).map((k) => k + 1 + s * F.size).sort((a, b) => Math.hypot(pos[a][0] - bx, pos[a][1] - by) - Math.hypot(pos[b][0] - bx, pos[b][1] - by)).slice(0, 6);
  for (const i of near) {
    const R = power === 'gigante' ? radii(F, g.walls, i) : g.r, from = power === 'gigante' ? settle(F, pos, R) : pos;
    const [x, y] = pos[i], aims = [[bx - x, by - y]];
    for (const ty of [G0 + 28, H / 2, G1 - 28]) { // encosta atrás da bola, na linha do gol
      const dx = goalX - bx, dy = ty - by, d = Math.hypot(dx, dy) || 1, gap = R[0] + R[i];
      const ax = bx - dx / d * gap - x, ay = by - dy / d * gap - y;
      if (ax * dx + ay * dy > 0) aims.push([ax, ay]);
    }
    for (const [ax, ay] of aims) for (const f of [0.55, 1]) {
      const d = Math.hypot(ax, ay) || 1, ux = ax / d, uy = ay / d;
      const r = simulate(F, from, i, ux * f * POWER * boost, uy * f * POWER * boost, { hz: 240, power, R });
      const value = r.goal === s ? 2000 : r.goal !== null ? -3000 : (r.touched ? 100 : -400) - Math.abs(goalX - r.pos[0][0]) + Math.random() * 120;
      if (!best || value > best.value) best = { value, i, ux, uy, f };
    }
  }
  const a = Math.atan2(best.uy, best.ux) + (Math.random() + Math.random() - 1) * 0.07, f = Math.min(1, best.f * (0.9 + Math.random() * 0.2));
  const move = { do: 'flick', i: best.i, x: Math.cos(a) * f, y: Math.sin(a) * f, power };
  mem.botao = { key, move };
  return move;
}

// opções que quem chama o jogo escolhe: [valor, texto]
const config = [
  { key: 'goals', name: 'Acaba em', start: 3, options: range(10).map((n) => [n + 1, n ? `${n + 1} gols` : '1 gol']) },
  { key: 'size', name: 'Botões por time', start: 6, options: Object.keys(LINHA).map((n) => [+n, `${n} botões por time`]) },
  { key: 'powers', name: 'Modo', start: 0, options: [[0, 'modo normal'], [1, 'com superpoderes']] },
];

module.exports = { bot, simulate, field, radii, settle, PODERES, W, H, POWER, games: { botao: { min: 2, config, powers: PODERES, make: botao } } };
