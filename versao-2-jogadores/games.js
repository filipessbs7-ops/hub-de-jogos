// Regras dos jogos. Tudo é decidido aqui no servidor; cada jogador só recebe
// o que pode ver (view(i) esconde cartas, dados e escolhas do outro).
//
// Cada jogo recebe a mesa `t`:
//   t.stake, t.starter, t.names
//   t.chips(i)          fichas que o jogador ainda tem
//   t.take(i, n)        tira n fichas do jogador e põe no pote
//   t.pot()             total no pote
//   t.finish(w, motivo) encerra: w = 0/1 leva o pote, null = devolve
//   t.later(ms, fn)     agenda algo (cancelado se o jogo acabar)
const { randomInt } = require('crypto');

class Illegal extends Error {}
const no = (msg) => { throw new Illegal(msg); };

function newDeck() {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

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
  const hands = [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]];
  const done = hands.map((h) => bjTotal(h) === 21);
  let over = false;

  function check() {
    if (!done[0] || !done[1]) return;
    over = true;
    const tot = hands.map(bjTotal);
    const score = hands.map((h, i) => (tot[i] > 21 ? 0 : tot[i] === 21 && h.length === 2 ? 22 : tot[i]));
    if (score[0] === score[1]) {
      return t.finish(null, score[0] === 0 ? 'Os dois estouraram.' : `Empate em ${tot[0]}.`);
    }
    const w = score[0] > score[1] ? 0 : 1;
    t.finish(w, score[w] === 22 ? '21 de mão!' : tot[1 - w] > 21
      ? `${t.names[1 - w]} estourou com ${tot[1 - w]}.`
      : `${tot[w]} contra ${tot[1 - w]}.`);
  }
  t.later(900, check);

  return {
    act(i, m) {
      if (over || done[i]) no('Você já parou.');
      if (m.do === 'hit') {
        hands[i].push(deck.pop());
        if (bjTotal(hands[i]) >= 21) done[i] = true;
      } else if (m.do === 'stand') done[i] = true;
      else no('Jogada inválida.');
      check();
    },
    view(i) {
      const o = 1 - i;
      return {
        mine: hands[i], myTotal: bjTotal(hands[i]), myDone: done[i],
        // só a primeira carta do outro fica aberta até o fim
        theirs: over ? hands[o] : hands[o].map((c, k) => (k === 0 ? c : null)),
        theirTotal: over ? bjTotal(hands[o]) : null, theirDone: done[o],
      };
    },
  };
}

// ---------------------------------------------------------------- Duelo de tiro
const SPOTS = 5;
function duelo(t) {
  let round = 1, phase = 'pick';
  const lives = [2, 2];
  let picks = [null, null];
  let last = null; // {hide:[a,b], aim:[a,b], hit:[a,b]}
  const valid = (n) => Number.isInteger(n) && n >= 0 && n < SPOTS;

  return {
    act(i, m) {
      if (m.do !== 'pick') no('Jogada inválida.');
      if (phase !== 'pick') no('Espere a próxima rodada.');
      if (picks[i]) no('Você já escolheu.');
      if (!valid(m.hide) || !valid(m.aim)) no('Escolha onde se esconder e onde atirar.');
      if (last && last.hide[i] === m.hide) no('Não dá para repetir o esconderijo da rodada passada.');
      picks[i] = { hide: m.hide, aim: m.aim };
      if (!picks[0] || !picks[1]) return;
      last = {
        hide: picks.map((p) => p.hide),
        aim: picks.map((p) => p.aim),
        hit: [picks[0].aim === picks[1].hide, picks[1].aim === picks[0].hide],
      };
      phase = 'reveal';
      t.later(4000, () => {
        if (last.hit[0]) lives[1]--;
        if (last.hit[1]) lives[0]--;
        if (!lives[0] && !lives[1]) return t.finish(null, 'Os dois caíram no mesmo tiro.');
        if (!lives[0] || !lives[1]) {
          const w = lives[0] ? 0 : 1;
          return t.finish(w, `${t.names[w]} acertou o tiro final na rodada ${round}.`);
        }
        picks = [null, null];
        round++;
        phase = 'pick';
      });
    },
    view(i) {
      const o = 1 - i;
      return {
        round, phase, myLives: lives[i], theirLives: lives[o],
        myPick: picks[i], theyPicked: !!picks[o],
        last: last && {
          myHide: last.hide[i], theirHide: last.hide[o],
          myAim: last.aim[i], theirAim: last.aim[o],
          iHit: last.hit[i], theyHit: last.hit[o],
        },
      };
    },
  };
}

// ---------------------------------------------------------------- Dado mentiroso
function dados(t) {
  const count = [4, 4];
  let dice, bid = null, turn = t.starter, phase = 'bid', rev = null;
  const roll = () => { dice = count.map((n) => Array.from({ length: n }, () => randomInt(1, 7)).sort()); };
  roll();

  return {
    act(i, m) {
      if (phase !== 'bid' || turn !== i) no('Não é sua vez.');
      if (m.do === 'bid') {
        const { q, f } = m;
        if (!Number.isInteger(q) || !Number.isInteger(f) || f < 2 || f > 6 || q < 1 || q > count[0] + count[1]) no('Aposta inválida.');
        if (bid && !(q > bid.q || (q === bid.q && f > bid.f))) no('Precisa aumentar a quantidade, ou manter e subir o número.');
        bid = { q, f, by: i };
        turn = 1 - i;
      } else if (m.do === 'doubt') {
        if (!bid) no('Ainda não há aposta para duvidar.');
        const total = dice.flat().filter((d) => d === 1 || d === bid.f).length;
        const loser = total >= bid.q ? i : bid.by;
        rev = { total, loser, doubter: i };
        phase = 'reveal';
        t.later(6000, () => {
          count[loser]--;
          if (!count[loser]) return t.finish(1 - loser, `${t.names[loser]} ficou sem dados.`);
          bid = null; rev = null; phase = 'bid'; turn = loser;
          roll();
        });
      } else no('Jogada inválida.');
    },
    view(i) {
      const o = 1 - i;
      return {
        phase, myTurn: phase === 'bid' && turn === i, total: count[0] + count[1],
        mine: dice[i], theirs: phase === 'reveal' ? dice[o] : dice[o].map(() => null),
        bid: bid && { q: bid.q, f: bid.f, mine: bid.by === i },
        rev: rev && { total: rev.total, iLost: rev.loser === i, iDoubted: rev.doubter === i },
      };
    },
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

function poquer(t) {
  const deck = newDeck();
  const hole = [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]];
  const board = [];
  const dealer = t.starter;
  let bets = [0, 0], acted = [false, false], turn = dealer, show = false, note = null;

  const deal = () => { for (let k = board.length ? 1 : 3; k > 0; k--) board.push(deck.pop()); };

  function next() {
    bets = [0, 0]; acted = [false, false];
    if (board.length === 5) return showdown();
    if (!t.chips(0) || !t.chips(1)) return runout();
    deal();
    turn = 1 - dealer;
  }
  function runout() { // alguém está all-in: abre tudo e vira o resto da mesa
    turn = -1; show = true;
    t.later(1300, () => {
      if (board.length === 5) return showdown();
      deal();
      runout();
    });
  }
  function showdown() {
    turn = -1; show = true;
    const s = hole.map((h) => best([...h, ...board]));
    if (s[0].v === s[1].v) return t.finish(null, `Empate: ${HANDS[s[0].cat].toLowerCase()} dos dois lados.`);
    const w = s[0].v > s[1].v ? 0 : 1;
    t.finish(w, s[0].cat === s[1].cat
      ? `${HANDS[s[w].cat]} mais alto para ${t.names[w]}.`.replace('Carta alta mais alto', 'Carta mais alta')
      : `${HANDS[s[w].cat]} contra ${HANDS[s[1 - w].cat].toLowerCase()}.`);
  }
  if (!t.chips(0) || !t.chips(1)) runout();

  const limits = (i) => {
    const call = bets[1 - i] - bets[i];
    const max = Math.max(0, Math.min(t.chips(i) - call, t.chips(1 - i)));
    return { call, max, min: Math.min(max, t.stake) };
  };

  return {
    act(i, m) {
      if (turn !== i) no('Não é sua vez.');
      const o = 1 - i, { call, max, min } = limits(i);
      if (m.do === 'fold') { turn = -1; return t.finish(o, `${t.names[i]} largou a mão.`); }
      if (m.do === 'call') {
        t.take(i, call); bets[i] += call; acted[i] = true;
        note = { by: i, text: call ? `pagou ${call}` : 'passou' };
      } else if (m.do === 'raise') {
        if (!max) no('Não dá mais para aumentar.');
        if (!Number.isInteger(m.by) || m.by < min || m.by > max) no(`O aumento vai de ${min} a ${max}.`);
        t.take(i, call + m.by); bets[i] += call + m.by;
        acted[i] = true; acted[o] = false;
        note = { by: i, text: call ? `aumentou ${m.by}` : `apostou ${m.by}` };
      } else no('Jogada inválida.');
      if (acted[0] && acted[1] && bets[0] === bets[1]) next(); else turn = o;
    },
    view(i) {
      const o = 1 - i;
      return {
        mine: hole[i], theirs: show ? hole[o] : [null, null], board, pot: t.pot(),
        myTurn: turn === i, running: turn === -1, myBet: bets[i], theirBet: bets[o],
        limits: turn === i ? limits(i) : null,
        myHand: board.length ? HANDS[best([...hole[i], ...board]).cat] : null,
        theirHand: show && board.length ? HANDS[best([...hole[o], ...board]).cat] : null,
        note: note && { mine: note.by === i, text: note.text },
      };
    },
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
  let phase = 'bet', bets = [{}, {}], ready = [false, false], result = null, spin = 0;
  const history = [];
  let last = null;
  const sum = (b) => Object.values(b).reduce((a, n) => a + n, 0);

  return {
    act(i, m) {
      if (phase !== 'bet') no('A bola está rolando.');
      if (m.do === 'leave') return t.close();
      if (ready[i]) no('Você já confirmou.');
      if (m.do === 'bet') {
        const key = String(m.on);
        const isNumber = /^\d{1,2}$/.test(key) && +key <= 36 && String(+key) === key;
        if (!Object.hasOwn(OUTSIDE, key) && !isNumber) no('Aposta inválida.');
        t.take(i, m.amount);
        bets[i][key] = (bets[i][key] || 0) + m.amount;
      } else if (m.do === 'clear') {
        t.give(i, sum(bets[i])); bets[i] = {};
      } else if (m.do === 'ready') {
        ready[i] = true;
        if (!ready[0] || !ready[1]) return;
        phase = 'spin'; result = randomInt(37); spin++;
        t.later(6200, () => {
          const net = [0, 1].map((p) => {
            const won = Object.entries(bets[p]).reduce((a, [k, v]) => a + v * betPays(k, result), 0);
            t.settle(p, won);
            return won - sum(bets[p]);
          });
          last = { n: result, net, played: bets.map((b) => sum(b) > 0) };
          history.unshift(result); history.length = Math.min(history.length, 12);
          bets = [{}, {}]; ready = [false, false]; phase = 'bet';
        });
      } else no('Jogada inválida.');
    },
    view(i) {
      const o = 1 - i;
      return {
        phase, spin, result, history, mine: bets[i], theirs: bets[o],
        myTotal: sum(bets[i]), myReady: ready[i], theirReady: ready[o],
        last: last && phase === 'bet' ? { n: last.n, myNet: last.net[i], theirNet: last.net[o], iPlayed: last.played[i], theyPlayed: last.played[o] } : null,
      };
    },
  };
}

module.exports = { Illegal, games: { vinteUm, duelo, dados, poquer, roleta }, bjTotal, best, betPays };
