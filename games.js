// Jogos que valem fichas. Tudo é decidido aqui no servidor; view(p) entrega a
// cada um só o que pode ver. p = -1 é quem está assistindo.
//
// A mesa `t` (ver openTable em server.js):
//   t.n, t.names, t.stake, t.starter, t.gone[p], t.here()
//   t.chips(p), t.take(p, v), t.contrib[p], t.pot()
//   t.timer(ms, fn, mostrar)   um relógio por jogo; marcar outro cancela o anterior
//   t.finish({wins, reason, payouts, prize, rank})
// Cada jogo devolve { act(p, m), view(p), drop(p) }; drop = a pessoa saiu.
const { randomInt } = require('crypto');

class Illegal extends Error {}
const no = (msg) => { throw new Illegal(msg); };
const shuffle = (list) => {
  const d = [...list];
  for (let i = d.length - 1; i > 0; i--) { const j = randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
};
const range = (n) => Array.from({ length: n }, (_, i) => i);
const join = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} e ${list.at(-1)}`);
const newDeck = () => shuffle(range(52).map((i) => ({ r: 2 + (i % 13), s: Math.floor(i / 13) })));

// ---------------------------------------------------------------- 21
function bjTotal(cards) {
  let sum = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 14) { aces++; sum += 11; } else sum += Math.min(c.r, 10);
  }
  while (sum > 21 && aces) { sum -= 10; aces--; }
  return sum;
}

function vinteUm(t) {
  const deck = newDeck();
  const hands = range(t.n).map(() => [deck.pop(), deck.pop()]);
  const done = hands.map((h) => bjTotal(h) === 21);
  let over = false;

  function check() {
    if (over || !done.every((d, p) => d || t.gone[p])) return;
    over = true;
    const tot = hands.map(bjTotal);
    const score = hands.map((h, p) => (t.gone[p] || tot[p] > 21 ? 0 : tot[p] === 21 && h.length === 2 ? 22 : tot[p]));
    const top = Math.max(...score);
    if (!top) return t.finish({ reason: 'Todo mundo estourou.' });
    const wins = range(t.n).filter((p) => score[p] === top);
    const who = join(wins.map((p) => t.names[p]));
    t.finish({ wins, reason: `${who} ${wins.length > 1 ? 'dividem o pote' : 'levou'} com ${top === 22 ? '21 de mão' : top}.` });
  }
  t.timer(900, check);

  return {
    act(p, m) {
      if (over || done[p]) no('Você já parou.');
      if (m.do === 'hit') {
        hands[p].push(deck.pop());
        if (bjTotal(hands[p]) >= 21) done[p] = true;
      } else if (m.do === 'stand') done[p] = true;
      else no('Jogada inválida.');
      check();
    },
    drop() {
      const h = t.here();
      if (h.length === 1) { over = true; return t.finish({ wins: h, reason: 'Os outros saíram da mesa.' }); }
      check();
    },
    view: (p) => ({
      hands: hands.map((h, q) => ({
        // só a primeira carta dos outros fica aberta até o fim
        cards: over || q === p ? h : h.map((c, k) => (k === 0 ? c : null)),
        total: over || q === p ? bjTotal(h) : null, done: done[q],
      })),
    }),
  };
}

// ---------------------------------------------------------------- Duelo de tiro
function duelo(t) {
  const LIVES = 2;
  const lives = Array(t.n).fill(LIVES);
  const spotsFor = (k) => (k <= 3 ? 5 : k <= 5 ? 8 : 10);
  let round = 1, phase = 'pick', picks = Array(t.n).fill(null), last = null;
  let spots = spotsFor(t.n);
  const alive = () => range(t.n).filter((p) => lives[p] > 0 && !t.gone[p]);

  function start() {
    picks = Array(t.n).fill(null);
    spots = spotsFor(alive().length);
    phase = 'pick';
  } // sem tempo limite: o tiro sai quando todos tiverem escolhido
  function check() {
    if (phase === 'pick' && alive().every((p) => picks[p])) reveal();
  }
  function reveal() {
    phase = 'reveal';
    const al = alive();
    const shots = picks.map((k, p) => (k && al.includes(p) ? { ...k, hits: al.filter((q) => q !== p && picks[q].hide === k.aim) } : null));
    const hurt = range(t.n).map((p) => shots.filter((s) => s && s.hits.includes(p)).length);
    last = { shots, hurt, spots };
    t.timer(5200, () => {
      const before = alive();
      // vários tiros no mesmo esconderijo tiram só uma vida
      hurt.forEach((h, p) => { if (h && lives[p] > 0) lives[p]--; });
      if (!ended(before)) { round++; start(); }
    });
  }
  function ended(before) {
    const al = alive();
    if (al.length > 1) return false;
    const wins = al.length ? al : before.filter((p) => !t.gone[p]);
    t.finish(al.length
      ? { wins, reason: `${t.names[al[0]]} ficou de pé na rodada ${round}.` }
      : { wins, reason: `${join(wins.map((p) => t.names[p]))} caíram juntos e dividem o pote.` });
    return true;
  }
  start();

  return {
    act(p, m) {
      if (m.do !== 'pick') no('Jogada inválida.');
      if (phase !== 'pick') no('Espere a próxima rodada.');
      if (!lives[p]) no('Você já caiu.');
      if (picks[p]) no('Você já escolheu.');
      const ok = (s) => Number.isInteger(s) && s >= 0 && s < spots;
      if (!ok(m.hide) || !ok(m.aim)) no('Escolha onde se esconder e onde atirar.');
      if (m.hide === m.aim) no('Você não pode atirar no próprio esconderijo.');
      if (last && last.shots[p]?.hide === m.hide) no('Não dá para repetir o esconderijo da rodada passada.');
      picks[p] = { hide: m.hide, aim: m.aim };
      check();
    },
    drop(p) {
      if (phase === 'reveal') return; // resolve quando a cena acabar
      const before = alive();
      lives[p] = 0;
      if (!ended(before)) check();
    },
    view: (p) => ({
      round, phase, spots: phase === 'reveal' ? last.spots : spots, lives, max: LIVES,
      picked: picks.map(Boolean), mine: p >= 0 ? picks[p] : null,
      ban: p >= 0 && last?.shots[p] ? last.shots[p].hide : null,
      last,
    }),
  };
}

// ---------------------------------------------------------------- Dado mentiroso
function dados(t) {
  const count = Array(t.n).fill(t.n > 5 ? 3 : 4);
  let dice, bid = null, turn = t.starter, phase = 'bid', rev = null;
  const alive = (p) => count[p] > 0 && !t.gone[p];
  const total = () => count.reduce((a, c, p) => a + (alive(p) ? c : 0), 0);
  const after = (p) => { do p = (p + 1) % t.n; while (!alive(p)); return p; };
  const roll = () => { dice = count.map((c, p) => (alive(p) ? range(c).map(() => randomInt(1, 7)).sort() : [])); };
  function fresh(p) {
    const left = range(t.n).filter(alive);
    if (left.length === 1) return t.finish({ wins: left, reason: `${t.names[left[0]]} foi o último com dados.` });
    bid = null; rev = null; phase = 'bid';
    turn = alive(p) ? p : after(p);
    roll();
  }
  roll();

  return {
    act(p, m) {
      if (phase !== 'bid' || turn !== p) no('Não é sua vez.');
      if (m.do === 'bid') {
        const { q, f } = m;
        if (!Number.isInteger(q) || !Number.isInteger(f) || f < 2 || f > 6 || q < 1 || q > total()) no('Aposta inválida.');
        if (bid && !(q > bid.q || (q === bid.q && f > bid.f))) no('Precisa aumentar a quantidade, ou manter e subir o número.');
        bid = { q, f, by: p };
        turn = after(p);
      } else if (m.do === 'doubt') {
        if (!bid) no('Ainda não há aposta para duvidar.');
        const found = dice.flat().filter((d) => d === 1 || d === bid.f).length;
        const loser = found >= bid.q ? p : bid.by;
        rev = { found, loser, doubter: p };
        phase = 'reveal';
        t.timer(6500, () => { count[loser]--; fresh(loser); });
      } else no('Jogada inválida.');
    },
    drop(p) {
      if (phase === 'reveal') { count[p] = 0; const l = rev.loser; return t.timer(3000, () => { if (count[l]) count[l]--; fresh(l); }); }
      count[p] = 0;
      fresh(p);
    },
    view: (p) => ({
      phase, turn: phase === 'bid' ? turn : -1, total: total(), bid, rev,
      dice: dice.map((d, q) => (q === p || phase === 'reveal' ? d : d.map(() => null))),
    }),
  };
}

// ---------------------------------------------------------------- Pôquer (Texas Hold'em)
const HANDS = ['Carta alta', 'Par', 'Dois pares', 'Trinca', 'Sequência', 'Flush', 'Full house', 'Quadra', 'Straight flush'];

function score5(cards) {
  const rs = cards.map((c) => c.r).sort((a, b) => b - a);
  const by = {};
  for (const r of rs) by[r] = (by[r] || 0) + 1;
  const groups = Object.entries(by).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const flush = cards.every((c) => c.s === cards[0].s);
  let high = 0;
  if (groups.length === 5) {
    if (rs[0] - rs[4] === 4) high = rs[0];
    else if (rs[0] === 14 && rs[1] === 5) high = 5; // A-2-3-4-5
  }
  const [a, b] = [groups[0][0], groups[1][0]];
  const cat = high && flush ? 8 : a === 4 ? 7 : a === 3 && b === 2 ? 6 : flush ? 5 : high ? 4 : a === 3 ? 3 : a === 2 && b === 2 ? 2 : a === 2 ? 1 : 0;
  const kick = high ? [high] : groups.map((g) => g[1]);
  let v = cat;
  for (let k = 0; k < 5; k++) v = v * 15 + (kick[k] || 0);
  return { v, cat };
}
function best(cards) {
  let top = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const s = score5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
      if (!top || s.v > top.v) top = s;
    }
  return top;
}
// Divide o pote em camadas (potes paralelos): cada camada vai para a melhor mão
// entre quem pagou por ela e não largou.
function splitPot(contrib, value, first = 0) {
  const pay = contrib.map(() => 0), n = contrib.length;
  let low = 0;
  for (const lvl of [...new Set(contrib.filter((c) => c > 0))].sort((a, b) => a - b)) {
    const pool = contrib.reduce((a, c) => a + Math.max(0, Math.min(c, lvl) - low), 0);
    let who = range(n).filter((p) => contrib[p] >= lvl && value[p] !== null);
    if (!who.length) who = range(n).filter((p) => value[p] !== null); // sobra de quem largou
    const top = Math.max(...who.map((p) => value[p]));
    const w = who.filter((p) => value[p] === top).sort((a, b) => ((a - first + n) % n) - ((b - first + n) % n));
    w.forEach((p, k) => { pay[p] += Math.floor(pool / w.length) + (k < pool % w.length ? 1 : 0); });
    low = lvl;
  }
  return pay;
}

function poquer(t) {
  const deck = newDeck(), N = t.n;
  const hole = range(N).map(() => [deck.pop(), deck.pop()]);
  const board = [], dealer = t.starter;
  const folded = Array(N).fill(false);
  let bets = Array(N).fill(0), acted = Array(N).fill(false), notes = Array(N).fill('');
  let turn = -1, show = false, over = false;

  const inHand = () => range(N).filter((p) => !folded[p]);
  const canAct = (p) => !folded[p] && t.chips(p) > 0;
  const top = () => Math.max(...bets);
  const nextFrom = (p) => { // próximo que ainda precisa falar nesta rodada
    for (let k = 1; k <= N; k++) {
      const q = (p + k) % N;
      if (canAct(q) && (!acted[q] || bets[q] < top())) return q;
    }
    return -1;
  };
  function advance(p) {
    const h = inHand();
    if (h.length === 1) { over = true; turn = -1; return t.finish({ wins: h, reason: `Todo mundo largou. ${t.names[h[0]]} levou sem mostrar.` }); }
    turn = nextFrom(p);
    if (turn >= 0) return;
    street();
  }
  function street() {
    bets = Array(N).fill(0); acted = Array(N).fill(false);
    if (board.length === 5) return showdown();
    if (inHand().filter(canAct).length < 2) return runout();
    notes = notes.map((s, p) => (folded[p] ? s : ''));
    deal();
    turn = nextFrom(dealer);
  }
  const deal = () => { for (let k = board.length ? 1 : 3; k > 0; k--) board.push(deck.pop()); };
  function runout() { // não há mais quem aposte: abre tudo e vira o resto da mesa
    turn = -1; show = true;
    t.timer(1400, () => { if (board.length === 5) return showdown(); deal(); runout(); });
  }
  function showdown() {
    turn = -1; show = true; over = true;
    const s = hole.map((h, p) => (folded[p] ? null : best([...h, ...board])));
    const payouts = splitPot(t.contrib, s.map((x) => x && x.v), (dealer + 1) % N);
    const topV = Math.max(...s.filter(Boolean).map((x) => x.v));
    const wins = range(N).filter((p) => s[p] && s[p].v === topV);
    t.finish({ wins, payouts, reason: `${join(wins.map((p) => t.names[p]))} com ${HANDS[s[wins[0]].cat].toLowerCase()}.` });
  }
  const limits = (p) => {
    const call = Math.min(top() - bets[p], t.chips(p));
    const others = inHand().filter((q) => q !== p);
    // não adianta apostar mais do que o adversário mais rico consegue pagar
    const cover = Math.max(...others.map((q) => t.chips(q) + bets[q])) - top();
    const max = Math.max(0, Math.min(t.chips(p) - call, cover));
    return { call, max, min: Math.min(max, t.stake) };
  };
  street0();
  function street0() {
    if (inHand().filter(canAct).length < 2) return runout();
    turn = nextFrom(dealer);
  }

  return {
    act(p, m) {
      if (turn !== p) no('Não é sua vez.');
      const { call, max, min } = limits(p);
      if (m.do === 'fold') { folded[p] = true; notes[p] = 'largou'; }
      else if (m.do === 'call') {
        t.take(p, call); bets[p] += call; acted[p] = true;
        notes[p] = !call ? 'passou' : t.chips(p) ? `pagou ${call}` : 'all-in';
      } else if (m.do === 'raise') {
        if (!max) no('Não dá mais para aumentar.');
        if (!Number.isInteger(m.by) || m.by < min || m.by > max) no(`O aumento vai de ${min} a ${max}.`);
        t.take(p, call + m.by); bets[p] += call + m.by;
        acted = acted.map((_, q) => q === p);
        notes[p] = !t.chips(p) ? 'all-in' : call ? `aumentou ${m.by}` : `apostou ${m.by}`;
      } else no('Jogada inválida.');
      advance(p);
    },
    drop(p) {
      if (folded[p] || over) return;
      folded[p] = true; notes[p] = 'saiu';
      const h = inHand();
      if (h.length === 1) return advance(p);
      if (turn === p) advance(p);
    },
    view: (p) => ({
      board, turn, dealer, show, bets, folded, notes,
      hole: hole.map((h, q) => (q === p || (show && !folded[q]) ? h : [null, null])),
      hand: hole.map((h, q) => (board.length && (q === p || (show && !folded[q])) ? HANDS[best([...h, ...board]).cat] : null)),
      limits: turn === p && p >= 0 ? limits(p) : null,
    }),
  };
}

// ---------------------------------------------------------------- Roleta (contra a banca)
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const OUTSIDE = {
  red: [2, (n) => RED.has(n)], black: [2, (n) => n > 0 && !RED.has(n)],
  even: [2, (n) => n > 0 && n % 2 === 0], odd: [2, (n) => n % 2 === 1],
  low: [2, (n) => n >= 1 && n <= 18], high: [2, (n) => n >= 19],
  d1: [3, (n) => n >= 1 && n <= 12], d2: [3, (n) => n >= 13 && n <= 24], d3: [3, (n) => n >= 25],
};
function betPays(key, n) { // multiplicador total devolvido (0 = perdeu)
  if (OUTSIDE[key]) return OUTSIDE[key][1](n) ? OUTSIDE[key][0] : 0;
  return +key === n ? 36 : 0;
}

function roleta(t) {
  let phase = 'bet', bets = range(t.n).map(() => ({})), ready = Array(t.n).fill(false), result = null, spin = 0, last = null;
  const history = [];
  const sum = (b) => Object.values(b).reduce((a, n) => a + n, 0);

  function check() {
    if (phase !== 'bet' || !t.here().every((p) => ready[p])) return;
    phase = 'spin'; result = randomInt(37); spin++;
    t.timer(6200, () => {
      const net = bets.map((b, p) => {
        const won = Object.entries(b).reduce((a, [k, v]) => a + v * betPays(k, result), 0);
        t.settle(p, won);
        return won - sum(b);
      });
      last = { n: result, net, played: bets.map((b) => sum(b) > 0) };
      history.unshift(result); history.length = Math.min(history.length, 12);
      bets = bets.map(() => ({})); ready = ready.map(() => false); phase = 'bet';
    });
  }
  return {
    act(p, m) {
      if (phase !== 'bet') no('A bola está rolando.');
      if (ready[p]) no('Você já confirmou.');
      if (m.do === 'bet') {
        const key = String(m.on);
        const isNumber = /^\d{1,2}$/.test(key) && +key <= 36 && String(+key) === key;
        if (!Object.hasOwn(OUTSIDE, key) && !isNumber) no('Aposta inválida.');
        if (!m.amount) no('Aposta inválida.');
        t.take(p, m.amount);
        bets[p][key] = (bets[p][key] || 0) + m.amount;
      } else if (m.do === 'clear') {
        t.settle(p, sum(bets[p])); bets[p] = {};
      } else if (m.do === 'ready') { ready[p] = true; check(); } else no('Jogada inválida.');
    },
    locked: () => phase === 'spin',
    drop(p) { // na fase de aposta devolve; com a bola rolando a aposta vale
      if (phase === 'bet') { t.settle(p, sum(bets[p])); bets[p] = {}; check(); }
    },
    view(p) {
      const others = {};
      bets.forEach((b, q) => { if (q !== p) for (const [k, v] of Object.entries(b)) others[k] = (others[k] || 0) + v; });
      return { phase, spin, result, history, mine: p >= 0 ? bets[p] : {}, others, total: p >= 0 ? sum(bets[p]) : 0, ready, last: phase === 'bet' ? last : null };
    },
  };
}

module.exports = {
  Illegal, no, shuffle, range, join, bjTotal, best, betPays, splitPot,
  games: {
    vinteUm: { min: 2, stake: true, make: vinteUm },
    poquer: { min: 2, stake: true, make: poquer },
    duelo: { min: 2, stake: true, make: duelo },
    dados: { min: 2, stake: true, make: dados },
    roleta: { min: 1, house: true, make: roleta },
  },
};
