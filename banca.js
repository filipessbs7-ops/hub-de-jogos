// Jogos contra a banca (cada um aposta quanto quiser por rodada) e jogo da velha.
const { randomInt } = require('crypto');
const { no, shuffle, range, join, bjTotal } = require('./games');

const FAST = +process.env.FAST || 1;
const WAIT = 20_000; // depois que o primeiro confirma, os outros têm esse tempo

// Rodada comum: apostar -> confirmar -> jogar -> pagar -> apostar de novo.
// spec: ok(chave), start(c), view(p), act(p, m), drop(p), again()
function casa(t, spec) {
  const N = t.n, bets = range(N).map(() => ({})), ready = Array(N).fill(false), prev = range(N).map(() => ({}));
  const history = [];
  let phase = 'bet', last = null, round = 1;
  const sum = (b) => Object.values(b).reduce((a, n) => a + n, 0);
  const c = {
    bets, stake: (p) => sum(bets[p]), playing: () => range(N).filter((p) => sum(bets[p]) > 0),
    // won[p] = total devolvido; early = quem já recebeu durante a rodada
    pay(won, info, mark, early = []) {
      t.timer(10, () => {}); // cancela o relógio da rodada, que pode ter acabado antes
      const net = won.map((w, p) => w - sum(bets[p]));
      last = { ...info, net, played: bets.map((b) => sum(b) > 0) };
      won.forEach((w, p) => { t.settle(p, early.includes(p) ? 0 : w); bets[p] = {}; ready[p] = false; });
      history.unshift(mark); history.length = Math.min(history.length, 14);
      phase = 'bet'; round++;
      if (spec.again) spec.again();
    },
  };
  function run() {
    if (!c.playing().length) { ready.fill(false); t.timer(10, () => {}); return; } // ninguém apostou
    bets.forEach((b, p) => { if (sum(b)) prev[p] = { ...b }; });
    phase = 'play'; last = null;
    spec.start(c);
  }
  function check() {
    if (phase !== 'bet') return;
    const h = t.here();
    if (h.every((p) => ready[p])) run();
    else if (h.filter((p) => ready[p]).length === 1) t.timer(WAIT, run, true);
  }
  return {
    act(p, m) {
      if (phase !== 'bet') return spec.act ? spec.act(p, m, c) : no('Espere a rodada terminar.');
      if (ready[p]) no('Você já confirmou.');
      if (m.do === 'bet') {
        const key = String(m.on);
        if (!spec.ok(key) || !Number.isInteger(m.amount) || m.amount < 1) no('Aposta inválida.');
        t.take(p, m.amount);
        bets[p][key] = (bets[p][key] || 0) + m.amount;
      } else if (m.do === 'rebet') {
        if (sum(bets[p]) || !sum(prev[p])) no('Não há aposta para repetir.');
        t.take(p, sum(prev[p])); bets[p] = { ...prev[p] };
      } else if (m.do === 'clear') { t.settle(p, sum(bets[p])); bets[p] = {}; }
      else if (m.do === 'ready') { ready[p] = true; check(); } else no('Jogada inválida.');
    },
    drop(p) { // antes de começar a aposta volta; depois, vale até o fim
      if (phase === 'bet') { t.settle(p, sum(bets[p])); bets[p] = {}; check(); } else if (spec.drop) spec.drop(p, c);
    },
    locked: () => phase !== 'bet',
    view(p) {
      const others = {};
      bets.forEach((b, q) => { if (q !== p) for (const [k, v] of Object.entries(b)) others[k] = (others[k] || 0) + v; });
      return {
        phase, round, ready, last, history, others, stakes: bets.map(sum),
        mine: p >= 0 ? bets[p] : {}, total: p >= 0 ? sum(bets[p]) : 0, prev: p >= 0 ? sum(prev[p]) : 0, ...spec.view(p),
      };
    },
  };
}

// ---------------------------------------------------------------- Aviãozinho
const RISE = 0.12; // multiplicador = e^(RISE * segundos)
const crashPoint = () => Math.min(50, Math.max(1, Math.floor(97 / (1 - randomInt(1e6) / 1e6)) / 100));
function aviao(t) {
  let crash = 1, from = 0, outs = [], c = null;
  const now = () => Math.max(0, Date.now() - from) * FAST;
  const mult = () => Math.floor(Math.exp(RISE * now() / 1000) * 100) / 100;
  const won = (p) => (outs[p] ? Math.floor(c.stake(p) * outs[p]) : 0);
  const end = () => c.pay(range(t.n).map(won), { crash, outs }, crash, range(t.n).filter((p) => outs[p]));
  const settled = () => c.playing().every((p) => outs[p]);
  function out(p, m) {
    outs[p] = m;
    const bet = c.stake(p), w = won(p);
    t.settle(p, w); // recebe na hora
    if (settled()) end();
    return bet;
  }
  return casa(t, {
    ok: (k) => k === 'x',
    start(casaC) { c = casaC; crash = crashPoint(); outs = Array(t.n).fill(null); from = Date.now(); t.timer(Math.log(crash) / RISE * 1000, end); },
    act(p, m) {
      if (m.do !== 'out') no('O avião já decolou.');
      if (!c.stake(p) || outs[p]) no('Você não está neste voo.');
      const x = mult();
      if (x >= crash) no('Tarde demais, o avião já foi.');
      out(p, x);
    },
    drop(p) { const x = mult(); if (c.stake(p) && !outs[p] && x < crash) out(p, x); },
    view: () => ({ outs, at: now(), mult: mult(), rise: RISE }),
  });
}

// ---------------------------------------------------------------- Corrida de cavalos
const CAVALOS = ['Trovão', 'Pé de Pano', 'Sofrência', 'Relâmpago', 'Boiadeiro', 'Mimoso'];
function cavalos(t) {
  let odds, weights, race = null;
  function again() {
    weights = CAVALOS.map(() => randomInt(2, 13));
    const all = weights.reduce((a, b) => a + b, 0);
    odds = weights.map((w) => Math.floor(9.3 * all / w) / 10); // devolve 93% em média
  }
  again();
  return casa(t, {
    ok: (k) => /^[0-5]$/.test(k), again,
    start(c) {
      let r = randomInt(weights.reduce((a, b) => a + b, 0)), win = 0;
      while (r >= weights[win]) r -= weights[win++];
      race = { times: CAVALOS.map((_, h) => (h === win ? 6000 : 6250 + randomInt(1500))), ease: CAVALOS.map(() => randomInt(4)) };
      const paid = odds;
      t.timer(8600, () => {
        race = null;
        c.pay(c.bets.map((b) => Math.floor((b[win] || 0) * paid[win] + 1e-9)), { win, odd: paid[win] }, win);
      });
    },
    view: () => ({ names: CAVALOS, odds, race }),
  });
}

// ---------------------------------------------------------------- Bacará
const shoe = (decks) => shuffle(range(52 * decks).map((i) => ({ r: 2 + (i % 13), s: Math.floor(i / 13) % 4 })));
const bacTotal = (cs) => cs.reduce((a, c) => a + (c.r === 14 ? 1 : c.r >= 10 ? 0 : c.r), 0) % 10;
function bacPlay(d) { // devolve a ordem das cartas: [lado, carta]
  const J = [d.pop()], B = [d.pop()], seq = [['J', J[0]], ['B', B[0]]];
  const give = (h, side) => { const c = d.pop(); h.push(c); seq.push([side, c]); return c; };
  give(J, 'J'); give(B, 'B');
  const j = bacTotal(J), b = bacTotal(B);
  if (j < 8 && b < 8) {
    if (j <= 5) {
      const x = bacTotal([give(J, 'J')]);
      if (b <= 2 || (b === 3 && x !== 8) || (b === 4 && x >= 2 && x <= 7) || (b === 5 && x >= 4 && x <= 7) || (b === 6 && (x === 6 || x === 7))) give(B, 'B');
    } else if (b <= 5) give(B, 'B');
  }
  const tj = bacTotal(J), tb = bacTotal(B);
  return { seq, win: tj > tb ? 'J' : tb > tj ? 'B' : 'E' };
}
function bacPays(b, win) {
  if (win === 'E') return (b.E || 0) * 9 + (b.J || 0) + (b.B || 0); // empate devolve as outras
  return win === 'J' ? (b.J || 0) * 2 : Math.floor((b.B || 0) * 1.95);
}
function bacara(t) {
  let hand = { J: [], B: [] }, deal = 0;
  return casa(t, {
    ok: (k) => ['J', 'B', 'E'].includes(k),
    start(c) {
      const { seq, win } = bacPlay(shoe(6));
      hand = { J: [], B: [] }; deal++;
      const step = () => {
        if (!seq.length) return c.pay(c.bets.map((b) => bacPays(b, win)), { win }, win);
        const [side, card] = seq.shift(); hand[side].push(card);
        t.timer(seq.length ? 900 : 1500, step);
      };
      t.timer(400, step);
    },
    view: () => ({ hand, deal, tot: { J: bacTotal(hand.J), B: bacTotal(hand.B) } }),
  });
}

// ---------------------------------------------------------------- Blackjack
function blackjack(t) {
  let deck, hands = range(t.n).map(() => null), done = [], dealer = [], open = false, deal = 0, c = null;
  const natural = (h) => h.length === 2 && bjTotal(h) === 21;
  function check() { if (!open && c.playing().every((p) => done[p])) house(); }
  function house() {
    open = true;
    const need = c.playing().some((p) => bjTotal(hands[p]) <= 21 && !natural(hands[p]));
    const step = () => {
      if (need && bjTotal(dealer) < 17) { dealer.push(deck.pop()); return t.timer(1000, step); }
      const d = bjTotal(dealer);
      c.pay(hands.map((h, p) => {
        if (!h) return 0;
        const v = bjTotal(h), bet = c.stake(p);
        if (v > 21) return 0;
        if (natural(h)) return natural(dealer) ? bet : Math.floor(bet * 2.5);
        if (natural(dealer)) return 0;
        return d > 21 || v > d ? bet * 2 : v === d ? bet : 0;
      }), {}, d);
    };
    t.timer(1200, step);
  }
  return casa(t, {
    ok: (k) => k === 'x',
    start(x) {
      c = x; deck = shoe(4); deal++; open = false;
      const inn = c.playing();
      hands = range(t.n).map((p) => (inn.includes(p) ? [deck.pop(), deck.pop()] : null));
      dealer = [deck.pop(), deck.pop()];
      done = hands.map((h) => !h || bjTotal(h) === 21);
      t.timer(35_000, () => { done.fill(true); house(); }, true);
      check();
    },
    act(p, m) {
      if (!hands[p]) no('Você ficou de fora desta rodada.');
      if (open || done[p]) no('Você já parou.');
      if (m.do === 'double') {
        if (hands[p].length !== 2) no('Só dá para dobrar com as duas primeiras cartas.');
        const bet = c.stake(p);
        t.take(p, bet); c.bets[p].x += bet;
        hands[p].push(deck.pop()); done[p] = true;
      } else if (m.do === 'hit') { hands[p].push(deck.pop()); if (bjTotal(hands[p]) >= 21) done[p] = true; }
      else if (m.do === 'stand') done[p] = true;
      else no('Jogada inválida.');
      check();
    },
    drop(p) { done[p] = true; check(); },
    view: () => ({
      deal, open, done, hands: hands.map((h) => h && { cards: h, total: bjTotal(h) }),
      dealer: dealer.map((x, i) => (open || i === 0 ? x : null)), dealerTotal: dealer.length ? bjTotal(open ? dealer : dealer.slice(0, 1)) : 0,
    }),
  });
}

// ---------------------------------------------------------------- Caça-níquel
// símbolo: [peso em 20, prêmio de três iguais]. Duas fichas devolvem a aposta.
const SLOT = { sete: [1, 500], estrela: [2, 150], ferradura: [3, 50], chapeu: [4, 20], milho: [5, 10], ficha: [5, 8] };
const STRIP = Object.entries(SLOT).flatMap(([k, [w]]) => Array(w).fill(k));
const slotSpin = () => range(3).map(() => STRIP[randomInt(STRIP.length)]);
const slotPays = (r) => (r[0] === r[1] && r[1] === r[2] ? SLOT[r[0]][1] : r.filter((s) => s === 'ficha').length === 2 ? 1 : 0);
function cacaniquel(t) {
  const pl = range(t.n).map(() => null);
  function settle(p) { const s = pl[p]; s.stop = 3; s.win = s.amount * slotPays(s.reels); t.settle(p, s.win); }
  return {
    act(p, m) {
      if (m.do !== 'spin') no('Jogada inválida.');
      if (pl[p] && pl[p].stop < 3) no('Os rolos ainda estão girando.');
      if (!Number.isInteger(m.amount) || m.amount < 1) no('Aposta inválida.');
      t.take(p, m.amount);
      const s = pl[p] = { reels: slotSpin(), stop: 0, amount: m.amount, win: 0, n: (pl[p]?.n || 0) + 1 };
      [800, 1400, 2200].forEach((ms, k) => setTimeout(() => {
        if (!t.alive() || pl[p] !== s || s.stop === 3) return;
        if (k === 2) settle(p); else s.stop = k + 1;
        t.refresh();
      }, ms / FAST));
    },
    drop() {}, // o giro em andamento termina sozinho
    flush() { pl.forEach((s, p) => { if (s && s.stop < 3) settle(p); }); },
    view: () => ({ table: SLOT, pl: pl.map((s) => s && { reels: s.reels.map((r, i) => (i < s.stop ? r : null)), stop: s.stop, amount: s.amount, win: s.win, n: s.n }) }),
  };
}

// ---------------------------------------------------------------- Jogo da velha
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const lineOf = (b, p) => LINES.find((l) => l.every((i) => b[i] === p)) || null;
function velha(t) { // quem vence fica na mesa; o próximo da fila desafia
  const goal = t.n === 2 ? 3 : 2, max = t.n === 2 ? 7 : 2 * t.n + 3;
  let line = range(t.n).map((k) => (k + t.starter) % t.n);
  const wins = Array(t.n).fill(0);
  let board, x, o, turn, phase, win, round = 0, moves = 0;
  function begin(first = line[1]) {
    round++; moves = 0; board = Array(9).fill(null); win = null; phase = 'play';
    x = first; o = line[0] === first ? line[1] : line[0];
    go(x);
  }
  function go(p) {
    turn = p;
    t.timer(30_000, () => { const f = range(9).filter((i) => board[i] === null); put(p, f[randomInt(f.length)]); }, true);
  }
  function put(p, i) {
    board[i] = p; moves++;
    win = lineOf(board, p);
    if (!win && moves < 9) return go(p === x ? o : x);
    phase = 'show';
    if (win) wins[p]++;
    const champ = win ? p : null;
    t.timer(2600, () => {
      if (champ !== null && wins[champ] >= goal) return end([champ]);
      if (round >= max) return end();
      const out = champ === null ? x : champ === x ? o : x, stay = out === x ? o : x; // na velha, sai quem começou
      const two = line.length === 2;
      line = [stay, ...line.filter((q) => q !== stay && q !== out), out].filter((q) => !t.gone[q]);
      begin(champ === null && two ? line[0] : line[1]);
    });
  }
  function end(w) {
    if (!w) { const top = Math.max(...line.map((p) => wins[p])); w = top ? line.filter((p) => wins[p] === top) : []; }
    t.finish({ wins: w, prize: 150, reason: !w.length ? 'Só deu velha.' : `${join(w.map((p) => t.names[p]))} com ${wins[w[0]]} ${wins[w[0]] === 1 ? 'vitória' : 'vitórias'}.` });
  }
  begin();
  return {
    act(p, m) {
      if (phase !== 'play' || turn !== p) no('Não é sua vez.');
      if (m.do !== 'mark' || !Number.isInteger(m.i) || m.i < 0 || m.i > 8 || board[m.i] !== null) no('Escolha uma casa vazia.');
      put(p, m.i);
    },
    drop(p) {
      line = line.filter((q) => q !== p);
      if (line.length === 1) return t.finish({ wins: line, prize: 150, reason: 'Os outros saíram da mesa.' });
      if (phase === 'play' && (p === x || p === o)) begin();
    },
    view: () => ({ phase, board, x, o, turn: phase === 'play' ? turn : -1, win, wins, goal, round, max, step: `${round}-${moves}`, queue: line.filter((p) => p !== x && p !== o) }),
  };
}

// ---------------------------------------------------------------- bots
const any = (l) => l[randomInt(l.length)];
const betting = (keys, play) => (g, p, mem) => {
  if (g.phase !== 'bet') return play ? play(g, p, mem) : null;
  if (g.ready[p]) return null;
  return g.total || Math.random() < .08 ? { do: 'ready' } : { do: 'bet', on: any(keys), amount: any([10, 10, 25, 50]) };
};
const BRAIN = {
  aviao: betting(['x'], (g, p, mem) => {
    if (!g.stakes[p] || g.outs[p]) return null;
    if (mem.voo !== g.round) { mem.voo = g.round; mem.alvo = 1.15 + Math.random() ** 2 * 4; }
    return g.mult >= mem.alvo ? { do: 'out' } : null;
  }),
  cavalos: betting(['0', '1', '2', '3', '4', '5']),
  bacara: betting(['J', 'J', 'B', 'B', 'E']),
  blackjack: betting(['x'], (g, p) => (!g.hands[p] || g.done[p] || g.open ? null : { do: g.hands[p].total < (g.dealerTotal >= 7 ? 17 : 13) ? 'hit' : 'stand' })),
  cacaniquel: (g, p) => (g.pl[p] && g.pl[p].stop < 3 ? null : { do: 'spin', amount: any([10, 10, 25]) }),
  velha(g, p) {
    if (g.turn !== p) return null;
    const foe = p === g.x ? g.o : g.x, free = range(9).filter((i) => g.board[i] === null);
    const ends = (q) => free.find((i) => lineOf(g.board.map((v, k) => (k === i ? q : v)), q));
    const smart = Math.random() < .8 ? ends(p) ?? ends(foe) ?? (free.includes(4) ? 4 : undefined) : undefined;
    return { do: 'mark', i: smart ?? any(free) };
  },
};
const THINK = { aviao: [100, 500], cavalos: [700, 2500], bacara: [700, 2500], blackjack: [800, 2200], cacaniquel: [1500, 6000], velha: [900, 2200] };

const house = { min: 1, house: true };
module.exports = {
  BRAIN, THINK, crashPoint, bacPlay, bacPays, shoe, slotSpin, slotPays, SLOT,
  games: {
    velha: { min: 2, make: velha },
    aviao: { ...house, make: aviao }, cacaniquel: { ...house, make: cacaniquel }, cavalos: { ...house, make: cavalos },
    bacara: { ...house, make: bacara }, blackjack: { ...house, make: blackjack },
  },
};
