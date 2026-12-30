// Arena de cobrinhas em tempo real. O servidor simula 20 vezes por segundo e manda só
// a cabeça de cada cobra (t.push); cada tela refaz o corpo pelo caminho da cabeça.
const { no } = require('./games');
const { finishByPoints } = require('./musica');

const DT = .05, VEL = 175, TURBO = 330, INICIO = 10, VOLTA = 3; // VOLTA: segundos até renascer
const CASA = ['Jararaca', 'Sucuri', 'Cascavel', 'Coral', 'Jiboia', 'Naja', 'Surucucu', 'Píton', 'Caninana', 'Urutu'];
const rnd = (a, b) => a + Math.random() * (b - a);
const raio = (m) => 9 + Math.min(20, Math.sqrt(m) * .75);
const tamanho = (m) => 90 + Math.min(2600, m * 5);
const curva = (m) => 4.6 - Math.min(2.4, Math.sqrt(m) * .09); // cobra grande vira mais devagar
const gira = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

function cobras(t) {
  const N = t.n, { minutos, casa } = t.opts.cfg, R = 1100 + 90 * (N + casa), COMIDA = Math.round(R * R / 7500);
  const recorde = Array(N).fill(0), abates = Array(N).fill(0), quedas = Array(N).fill(0), auto = Array(N).fill(false);
  const cobra = new Map(), comida = new Map();
  let fid = 0, tick = 0, novas = [], sumidas = [], nasceram = [], mortes = [], ultimo = Date.now();

  const solta = (x, y, v, c) => { const f = [++fid, Math.round(x), Math.round(y), v, c]; comida.set(fid, f); novas.push(f); };
  const semeia = () => { const a = rnd(0, 7), r = R * .97 * Math.sqrt(Math.random()); solta(r * Math.cos(a), r * Math.sin(a), 1, Math.floor(rnd(0, 8))); };
  function nasce(id) {
    let x = 0, y = 0;
    for (let i = 0; i < 25; i++) { // longe das outras
      const a = rnd(0, 7), r = R * .8 * Math.sqrt(Math.random()); x = r * Math.cos(a); y = r * Math.sin(a);
      if ([...cobra.values()].every((c) => !c.viva || c.corpo.every((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 > 260 ** 2))) break;
    }
    const a = Math.atan2(-y, -x), velha = cobra.get(id);
    const m = id >= 100 ? rnd(INICIO, 60) : INICIO;
    cobra.set(id, { id, x, y, a, quer: a, turbo: false, m, viva: true, corpo: [[x, y]], escudo: 2, cor: id >= 100 ? id - 100 : id, humor: velha?.humor ?? Math.random(), volta: 0 });
    nasceram.push([id, Math.round(x), Math.round(y)]);
  }
  function morre(c, por) {
    c.viva = false; c.volta = VOLTA;
    mortes.push([c.id, por]);
    if (c.id < 100) quedas[c.id]++;
    if (por >= 0 && por < 100) abates[por]++;
    const passos = Math.min(60, Math.max(6, Math.round(c.m / 4))), v = Math.max(1, Math.round(c.m * .75 / passos)); // vira comida no caminho do corpo
    for (let i = 0; i < passos; i++) { const q = c.corpo[Math.floor(i * c.corpo.length / passos)]; solta(q[0] + rnd(-12, 12), q[1] + rnd(-12, 12), v, c.cor % 8); }
  }

  // cobra sem gente no comando: come o que está perto e desvia de corpo e parede
  function pilota(c) {
    const r = raio(c.m), ve = 35 + 110 * c.humor + r * 2; // umas são distraídas e reagem tarde
    let melhor = null, nota = 0;
    if ((tick + c.id) % 4 === 0) {
      for (const f of comida.values()) {
        const dx = f[1] - c.x, dy = f[2] - c.y, d = Math.hypot(dx, dy); if (d > 420) continue;
        const s = f[3] / (d + 40) * (Math.abs(gira(c.a, Math.atan2(dy, dx))) < 1.6 ? 1 : .35);
        if (s > nota) { nota = s; melhor = f; }
      }
      c.quer = melhor ? Math.atan2(melhor[2] - c.y, melhor[1] - c.x) : c.quer + rnd(-.4, .4);
      c.turbo = !!melhor && melhor[3] > 3 && c.m > 25 && c.humor > .4;
    }
    let fx = 0, fy = 0, perto = 1e9;
    for (const o of cobra.values()) {
      if (!o.viva || o === c) continue;
      for (let i = 0; i < o.corpo.length; i += 2) {
        const dx = c.x - o.corpo[i][0], dy = c.y - o.corpo[i][1], d = Math.hypot(dx, dy) - raio(o.m);
        if (d < ve && Math.abs(gira(c.a, Math.atan2(-dy, -dx))) < 1.9) { const w = 1 / Math.max(6, d) ** 2; fx += dx * w; fy += dy * w; perto = Math.min(perto, d); }
      }
    }
    if (perto < ve) { c.quer = Math.atan2(fy, fx); c.turbo = false; }
    if (Math.hypot(c.x, c.y) > R - 130) { c.quer = Math.atan2(-c.y, -c.x); c.turbo = false; }
  }

  function passo() {
    tick++;
    for (const c of cobra.values()) {
      if (!c.viva) { c.volta -= DT; if (c.volta <= 0 && !(c.id < 100 && t.gone[c.id])) nasce(c.id); continue; }
      if (c.id >= 100 || auto[c.id]) pilota(c);
      c.escudo = Math.max(0, c.escudo - DT);
      const max = curva(c.m) * DT, d = gira(c.a, c.quer);
      c.a += Math.max(-max, Math.min(max, d));
      c.corre = c.turbo && c.m > INICIO + 1;
      if (c.corre) { // correr gasta tamanho e deixa rastro
        c.m -= (3 + c.m * .02) * DT; c.gasto = (c.gasto || 0) + DT;
        if (c.gasto > .3) { c.gasto = 0; const q = c.corpo[0]; solta(q[0], q[1], 1, c.cor % 8); }
      }
      const v = c.corre ? TURBO : VEL;
      // arredonda como vai na mensagem: servidor e telas guardam o mesmo caminho
      c.x = Math.round((c.x + Math.cos(c.a) * v * DT) * 10) / 10; c.y = Math.round((c.y + Math.sin(c.a) * v * DT) * 10) / 10;
      c.corpo.push([c.x, c.y]);
      let l = 0, i = c.corpo.length - 1; const L = tamanho(c.m);
      while (i > 0 && l < L) { l += Math.hypot(c.corpo[i][0] - c.corpo[i - 1][0], c.corpo[i][1] - c.corpo[i - 1][1]); i--; }
      if (i > 0) c.corpo.splice(0, i);
      const r = raio(c.m), pega = (r + 16) ** 2;
      for (const f of comida.values()) if ((f[1] - c.x) ** 2 + (f[2] - c.y) ** 2 < pega) { comida.delete(f[0]); sumidas.push(f[0]); c.m += f[3]; }
      if (c.id < 100) recorde[c.id] = Math.max(recorde[c.id], Math.floor(c.m));
    }
    const mortas = [];
    for (const c of cobra.values()) {
      if (!c.viva) continue;
      const r = raio(c.m);
      if (Math.hypot(c.x, c.y) > R - r * .5) { mortas.push([c, -1]); continue; }
      if (c.escudo) continue;
      fora: for (const o of cobra.values()) {
        if (o === c || !o.viva || o.escudo) continue;
        const lim = (r * .7 + raio(o.m) * .85) ** 2;
        for (let i = o.corpo.length - 1; i >= 0; i--) if ((o.corpo[i][0] - c.x) ** 2 + (o.corpo[i][1] - c.y) ** 2 < lim) { mortas.push([c, o.id]); break fora; }
      }
    }
    for (const [c, por] of mortas) morre(c, por);
    for (let i = 0; i < 6 && comida.size < COMIDA; i++) semeia();
    const msg = { n: tick, s: [...cobra.values()].filter((c) => c.viva).map((c) => [c.id, c.x, c.y, Math.floor(c.m * 10) / 10, (c.corre ? 1 : 0) + (c.escudo ? 2 : 0)]) };
    if (novas.length) msg.f = novas; if (sumidas.length) msg.e = sumidas; if (nasceram.length) msg.b = nasceram; if (mortes.length) msg.k = mortes;
    novas = []; sumidas = []; nasceram = []; mortes = [];
    t.push(msg);
  }

  for (let i = 0; i < N; i++) nasce(i);
  for (let i = 0; i < casa; i++) nasce(100 + i);
  while (comida.size < COMIDA) semeia();
  novas = []; nasceram = [];
  const motor = setInterval(() => {
    if (!t.alive()) return clearInterval(motor);
    try { // recupera atraso do relógio do Windows, sem disparar se o PC travar
      let k = 0; while (Date.now() - ultimo >= DT * 1000 && k++ < 4) { ultimo += DT * 1000; passo(); }
      if (Date.now() - ultimo > 500) ultimo = Date.now();
    } catch (e) { console.error(e); clearInterval(motor); }
  }, 15);
  t.timer(minutos * 60_000, () => finishByPoints(t, recorde, 'de tamanho'), true);
  return {
    live: () => ({ n: tick, comida: [...comida.values()], cobras: [...cobra.values()].filter((c) => c.viva).map((c) => ({ id: c.id, m: c.m, corpo: c.corpo })) }),
    act(p, m) {
      if (m.do === 'auto') { auto[p] = true; return 'quiet'; }
      if (m.do !== 'dir') no('Jogada inválida.');
      if (!Number.isFinite(m.a) || Math.abs(m.a) > 100) no('Direção inválida.');
      const c = cobra.get(p);
      auto[p] = false; c.quer = m.a; c.turbo = !!m.t;
      return 'quiet';
    },
    drop(p) {
      const c = cobra.get(p); if (c.viva) morre(c, -1);
    },
    view: (p) => ({ phase: 'play', raio: R, casa: CASA.slice(0, casa), auto: p >= 0 && auto[p], recorde, abates, quedas, inicio: INICIO }),
  };
}

const bot = (g) => (g.auto ? null : { do: 'auto' });

module.exports = {
  bot,
  games: {
    cobras: { min: 1, make: cobras, config: [
      { key: 'minutos', name: 'Tempo', start: 3, options: [[2, '2 minutos'], [3, '3 minutos'], [5, '5 minutos'], [10, '10 minutos']] },
      { key: 'casa', name: 'Cobras da casa', start: 5, options: [[0, 'só a turma'], [5, '5 cobras'], [10, '10 cobras']] },
    ] },
  },
};
