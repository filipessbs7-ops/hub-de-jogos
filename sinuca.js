// Sinuca (bola 8): dois times, lisas contra listradas, e a 8 por último.
// Como no futebol de botão, a física roda aqui e cada tela repete os quadros prontos.
const { randomInt } = require('crypto');
const { no, shuffle, range, join } = require('./games');

const FAST = +process.env.FAST || 1;
const TURN = 60_000, FPS = 30, MAX = 160; // depois de 160 tacadas ganha quem tiver menos bolas na mesa
const W = 1000, H = 500, R = 13, POWER = 1900;
const HOME = [250, 250], SPOT = [740, 250];
const JAW = 37, MID = 26; // abertura das caçapas do canto e do meio
// caçapas: x, y, raio em que a bola cai
const POCKETS = [[0, 0, 26], [W / 2, -12, 20], [W, 0, 26], [0, H, 26], [W / 2, H + 12, 20], [W, H, 26]];
const JAWS = [[JAW, 0], [W / 2 - MID, 0], [W / 2 + MID, 0], [W - JAW, 0], [JAW, H], [W / 2 - MID, H], [W / 2 + MID, H], [W - JAW, H], [0, JAW], [0, H - JAW], [W, JAW], [W, H - JAW]];
const GRUPOS = ['lisas', 'listradas'];
const groupOf = (n) => (n < 8 ? 0 : 1); // só para bolas diferentes da 0 e da 8

// Bola fora da mesa = null. Devolve { pos, frames, hits, pots: [[bola, ms]], first }.
function simulate(from, vx, vy, hz = 480) {
  const b = from.map((o) => (o ? { x: o[0], y: o[1], vx: 0, vy: 0, on: true } : { x: -99, y: -99, vx: 0, vy: 0, on: false }));
  const dt = 1 / hz, every = hz / FPS, frames = [], hits = [], pots = [];
  let first = null;
  b[0].vx = vx; b[0].vy = vy;
  const snap = () => frames.push(b.map((o) => [o.x, o.y]));
  const hit = (s, v) => { if (v > 40 && hits.length < 60) hits.push([Math.round(s * dt * 1000), Math.min(1, v / 1200)]); };
  const bounce = (o, nx, ny, depth, s) => {
    o.x += nx * depth; o.y += ny * depth;
    const v = o.vx * nx + o.vy * ny;
    if (v < 0) { o.vx -= 1.78 * v * nx; o.vy -= 1.78 * v * ny; hit(s, -v * 0.5); }
  };
  snap();
  for (let s = 1; s <= 12 * hz; s++) {
    let moving = false;
    for (const o of b) {
      const v = o.on ? Math.hypot(o.vx, o.vy) : 0;
      o.go = v > 0; // bola parada não precisa de conta
      if (!v) continue;
      const lose = (230 + 0.25 * v) * dt;
      if (v <= lose) { o.vx = o.vy = 0; continue; }
      o.vx *= 1 - lose / v; o.vy *= 1 - lose / v;
      o.x += o.vx * dt; o.y += o.vy * dt;
      moving = true;
    }
    if (!moving) break;
    for (let p = 0; p < b.length; p++) for (let q = p + 1; q < b.length; q++) {
      const a = b[p], c = b[q];
      if (!(a.go || c.go) || !a.on || !c.on) continue;
      const dx = c.x - a.x, dy = c.y - a.y;
      if (dx > 2 * R || dx < -2 * R || dy > 2 * R || dy < -2 * R) continue;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d >= 2 * R) continue;
      const nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
      a.go = c.go = true;
      a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      const v = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (v <= 0) continue;
      if (p === 0 && first === null) first = q;
      const j = 0.975 * v;
      a.vx -= j * nx; a.vy -= j * ny; c.vx += j * nx; c.vy += j * ny;
      hit(s, v);
    }
    b.forEach((o, k) => {
      if (!o.on || !o.go) return;
      let hole = POCKETS.find(([x, y, r]) => Math.hypot(o.x - x, o.y - y) < r);
      if (!hole && (o.x < -R || o.x > W + R || o.y < -R || o.y > H + R)) hole = [...POCKETS].sort((m, n) => Math.hypot(o.x - m[0], o.y - m[1]) - Math.hypot(o.x - n[0], o.y - n[1]))[0];
      if (hole) { [o.x, o.y] = hole; o.vx = o.vy = 0; o.on = false; pots.push([k, Math.round(s * dt * 1000)]); return; }
      for (const [x, y] of JAWS) {
        const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy);
        if (d < R && d > 0) bounce(o, dx / d, dy / d, R - d, s);
      }
      if (o.x > JAW && o.x < W - JAW && Math.abs(o.x - W / 2) > MID) {
        if (o.y < R) bounce(o, 0, 1, R - o.y, s);
        if (o.y > H - R) bounce(o, 0, -1, o.y - H + R, s);
      }
      if (o.y > JAW && o.y < H - JAW) {
        if (o.x < R) bounce(o, 1, 0, R - o.x, s);
        if (o.x > W - R) bounce(o, -1, 0, o.x - W + R, s);
      }
    });
    if (s % every === 0) snap();
  }
  snap();
  return { pos: b.map((o) => (o.on ? [o.x, o.y] : null)), frames, hits, pots, first };
}

function rack() {
  const pos = Array(16).fill(null), mix = shuffle([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]);
  const low = mix.findIndex((n) => n < 8), a = mix.splice(low, 1)[0], high = mix.findIndex((n) => n > 8), c = mix.splice(high, 1)[0];
  const corners = shuffle([a, c]);
  pos[0] = [...HOME];
  let k = 0;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
    const n = row === 2 && i === 1 ? 8 : row === 4 && i === 0 ? corners[0] : row === 4 && i === 4 ? corners[1] : mix[k++];
    pos[n] = [SPOT[0] + row * (R * 1.74), SPOT[1] + (i - row / 2) * (2 * R + 0.4) + (Math.random() - 0.5) * 0.3];
  }
  return pos;
}
const inside = (x, y) => x >= R && x <= W - R && y >= R && y <= H - R;
const free = (pos, x, y, me = 0) => inside(x, y) && pos.every((o, k) => k === me || !o || Math.hypot(o[0] - x, o[1] - y) >= 2 * R);
function spot(pos, [x, y], me) { // lugar livre mais perto de (x, y)
  for (let d = 0; d < 500; d += 6) for (let a = 0; a < 12; a++) {
    const u = x + Math.cos(a * Math.PI / 6) * d, v = y + Math.sin(a * Math.PI / 6) * d;
    if (free(pos, u, v, me)) return [u, v];
  }
  return [x, y];
}
// bolas que o time pode tocar primeiro
function legal(pos, group) {
  const on = range(16).filter((n) => n && pos[n]);
  if (group === null) return on.filter((n) => n !== 8);
  const mine = on.filter((n) => n !== 8 && groupOf(n) === group);
  return mine.length ? mine : [8];
}
// group = grupo de quem jogou (null = mesa aberta)
function judge(pos, group, sim, opening) {
  const down = sim.pots.map(([n]) => n), ok = legal(pos, group);
  const foul = down.includes(0) ? 'A branca caiu.' : sim.first === null ? 'A branca não tocou em nenhuma bola.'
    : !ok.includes(sim.first) ? (sim.first === 8 ? 'Tocou primeiro na 8.' : 'Tocou primeiro na bola do outro time.') : null;
  const balls = down.filter((n) => n && n !== 8), eight = down.includes(8);
  const takes = group === null && !foul && !opening && balls.length ? groupOf(balls[0]) : group;
  const keep = !foul && (group === null ? balls.length > 0 : balls.some((n) => groupOf(n) === group));
  const end = eight && !opening ? (!foul && ok[0] === 8 ? 'win' : 'lose') : null;
  return { foul, balls, eight, takes, keep, end };
}

const r1 = (v) => Math.round(v * 10) / 10;
function pack(sim) { // manda só as bolas que se mexeram
  const f0 = sim.frames[0], ids = range(16).filter((k) => sim.frames.some((f) => Math.abs(f[k][0] - f0[k][0]) + Math.abs(f[k][1] - f0[k][1]) > 0.05));
  return { ids, fps: FPS, f: sim.frames.map((f) => ids.flatMap((k) => [r1(f[k][0]), r1(f[k][1])])) };
}

function sinuca(t) {
  const teams = [[], []], idx = [0, 0], group = [null, null];
  shuffle(range(t.n)).forEach((p, k) => teams[k % 2].push(p));
  let pos = rack(), side = randomInt(2), turn = -1, phase = 'aim', hand = false, opening = true, shots = 0, step = 0;
  let path = null, hits = [], pots = [], began = 0, note = '';
  const squad = (s) => teams[s].filter((p) => !t.gone[p]);
  const left = (g) => range(16).filter((n) => n && n !== 8 && pos[n] && groupOf(n) === g);
  const names = (s) => join(squad(s).map((p) => t.names[p]));

  function aim(s, same = -1) {
    const team = squad(s);
    side = s; phase = 'aim'; path = null; hits = []; pots = []; step++;
    turn = same >= 0 && !t.gone[same] ? same : team[idx[s]++ % team.length];
    t.timer(TURN, () => { note = `${t.names[turn]} demorou. Bola na mão para o outro time.`; shots++; hand = true; next(1 - s); }, true);
  }
  function next(s, same) {
    if (shots >= MAX) {
      const n = teams.map((_, k) => (group[k] === null ? 0 : left(group[k]).length));
      turn = -1;
      if (n[0] === n[1]) return t.finish({ reason: `Empate depois de ${MAX} tacadas.` });
      return win(n[0] < n[1] ? 0 : 1, `Limite de ${MAX} tacadas: sobraram menos bolas para`);
    }
    aim(s, same);
  }
  function win(s, why) { turn = -1; t.finish({ wins: squad(s), prize: 150, reason: `${why} ${names(s)}.` }); }

  function shoot(p, vx, vy) {
    const before = pos, sim = simulate(pos, vx, vy), res = judge(before, group[side], sim, opening), first = opening;
    phase = 'move'; turn = -1; note = ''; hand = opening = false; shots++; step++;
    path = pack(sim); hits = sim.hits; pots = sim.pots; began = Date.now();
    t.timer(sim.frames.length * 1000 / FPS + 400, () => {
      pos = sim.pos;
      path = null; pots = []; hits = [];
      if (res.end === 'win') return win(side, `${t.names[p]} matou a 8. Vitória de`);
      if (res.end === 'lose') return win(1 - side, `${t.names[p]} matou a 8 ${res.foul ? 'com falta' : 'antes da hora'}. Vitória de`);
      if (first && !pos[8]) pos[8] = spot(pos, SPOT, 8); // caiu na saída: volta para a mesa
      if (!pos[0]) pos[0] = spot(pos, HOME, 0);
      const said = [];
      if (res.takes !== group[side]) {
        group[side] = res.takes; group[1 - side] = 1 - res.takes;
        said.push(`${t.names[p]} ficou com as ${GRUPOS[res.takes]}.`);
      }
      if (res.foul) { hand = true; said.push(`Falta de ${t.names[p]}: ${res.foul}`); }
      else if (res.keep) said.push(`${t.names[p]} matou e joga de novo.`);
      note = said.join(' ');
      if (res.keep) next(side, p); else next(1 - side);
    });
  }
  aim(side);

  return {
    act(p, m) {
      if (m.do !== 'shot') no('Jogada inválida.');
      if (phase !== 'aim' || turn !== p) no('Não é sua vez.');
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) no('Tacada inválida.');
      const f = Math.hypot(m.x, m.y); // (x, y) = direção; o tamanho é a força, de 0 a 1
      if (f < 0.03) no('Bata com um pouco mais de força.');
      if (hand && m.cx !== undefined) {
        if (!Number.isFinite(m.cx) || !Number.isFinite(m.cy) || !free(pos, m.cx, m.cy)) no('A branca não cabe aí.');
        pos = pos.map((o, k) => (k ? o : [m.cx, m.cy]));
      }
      const k = POWER * Math.min(1, f) / f;
      shoot(p, m.x * k, m.y * k);
    },
    drop(p) {
      const s = teams[0].includes(p) ? 0 : 1;
      if (!squad(s).length) return win(1 - s, 'O outro time abandonou a mesa. Vitória de');
      if (phase === 'aim' && turn === p) aim(side);
    },
    view: () => ({
      phase, turn, side, step, teams, group, hand, opening, shots, max: MAX, note, left: group.map((g) => (g === null ? null : left(g))),
      pos: pos.map((o) => o && o.map(r1)), path, hits, pots, at: phase === 'move' ? (Date.now() - began) * FAST : 0,
    }),
  };
}

// ---------- bot ----------
const clear = (pos, [x0, y0], [x1, y1], skip) => { // o caminho reto entre dois pontos está livre?
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  return pos.every((o, k) => {
    if (!o || skip.includes(k)) return true;
    const s = Math.max(0, Math.min(l, ((o[0] - x0) * dx + (o[1] - y0) * dy) / l));
    return Math.hypot(o[0] - x0 - dx * s / l, o[1] - y0 - dy * s / l) >= 2 * R;
  });
};
// tacadas diretas possíveis, da mais fácil para a mais difícil
function plans(pos, targets) {
  const out = [], [cx, cy] = pos[0];
  for (const n of targets) for (const [px, py] of POCKETS) {
    const [bx, by] = pos[n], gx = Math.max(12, Math.min(W - 12, px)), gy = Math.max(6, Math.min(H - 6, py));
    const d = Math.hypot(gx - bx, gy - by) || 1, ux = (gx - bx) / d, uy = (gy - by) / d;
    const ghost = [bx - ux * 2 * R, by - uy * 2 * R], l = Math.hypot(ghost[0] - cx, ghost[1] - cy) || 1;
    const ax = (ghost[0] - cx) / l, ay = (ghost[1] - cy) / l, cut = ax * ux + ay * uy;
    if (cut < 0.3 || !clear(pos, pos[0], ghost, [0, n]) || !clear(pos, pos[n], [gx, gy], [0, n])) continue;
    out.push({ ax, ay, hard: (l + 1.4 * d) / cut });
  }
  return out.sort((a, b) => a.hard - b.hard);
}
function bot(g, p, mem) {
  if (g.turn !== p) return null;
  if (mem.sinuca?.step === g.step && mem.sinuca.x === g.pos[0][0]) return mem.sinuca.move;
  let pos = g.pos;
  const mine = g.group[g.side], targets = legal(pos, mine);
  let best = null;
  const attempt = (ps, ax, ay, f) => {
    const sim = simulate(ps, ax * f * POWER, ay * f * POWER, 240), r = judge(ps, mine, sim, g.opening);
    const value = r.end === 'win' ? 5000 : r.end === 'lose' ? -5000 : (r.foul ? -900 : 0) + (r.keep ? 1000 : 0) - f * 60 + Math.random() * 40;
    if (!best || value > best.value) best = { value, ax, ay, f, ps };
  };
  if (g.opening) best = { ax: 1, ay: 0, f: 1, ps: pos };
  else {
    const starts = [pos];
    if (g.hand) for (let i = 0; i < 40; i++) {
      const x = R + Math.random() * (W - 2 * R), y = R + Math.random() * (H - 2 * R);
      if (free(pos, x, y)) starts.push(pos.map((o, k) => (k ? o : [x, y])));
    }
    const all = starts.flatMap((ps) => plans(ps, targets).slice(0, 5).map((o) => ({ ...o, ps }))).sort((a, b) => a.hard - b.hard).slice(0, 8);
    for (const o of all) for (const f of [0.35, 0.6]) attempt(o.ps, o.ax, o.ay, f);
    if (!best || best.value < 0) { // sem bola fácil: procura ao menos não fazer falta
      for (let i = 0; i < 32; i++) attempt(pos, Math.cos(i * Math.PI / 16), Math.sin(i * Math.PI / 16), 0.45);
    }
  }
  const a = Math.atan2(best.ay, best.ax) + (Math.random() + Math.random() - 1) * 0.018, f = Math.min(1, best.f * (0.93 + Math.random() * 0.14));
  const move = { do: 'shot', x: Math.cos(a) * f, y: Math.sin(a) * f };
  if (best.ps !== pos) { move.cx = best.ps[0][0]; move.cy = best.ps[0][1]; }
  mem.sinuca = { step: g.step, x: g.pos[0][0], move };
  return move;
}

module.exports = { bot, simulate, judge, rack, legal, W, H, R, POWER, games: { sinuca: { min: 2, make: sinuca } } };
