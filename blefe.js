// Bar do Blefe: cartas viradas, "Mentiroso!" e roleta de 6 câmaras.
const { randomInt } = require('crypto');
const { no, shuffle, range } = require('./games');

const TURN = 45_000, CHAMBERS = 6;
const FALAS = ['Mentira feia, hein?', 'Confia em mim.', 'Tá suando por quê?', 'Essa eu pago pra ver.', 'Nunca menti na vida.', 'Puxa o gatilho!', 'Hoje não é meu dia.', 'Joga logo!'];
const truth = (c, table) => c === table || c === 'J'; // J = coringa
// até 4 pessoas: 6 ases, 6 reis, 6 damas e 2 coringas. Acima disso, dois baralhos.
const deckFor = (n) => shuffle(range(n > 4 ? 2 : 1).flatMap(() => [...'AAAAAAKKKKKKQQQQQQJJ']));

function blefe(t) {
  const N = t.n;
  const alive = Array(N).fill(true), shots = Array(N).fill(0), bullet = range(N).map(() => 1 + randomInt(CHAMBERS));
  const says = Array(N).fill(null);
  let hands, table, pile, last, turn = t.starter, phase = 'play', rev = null, shot = null, round = 0, step = 0, talk = 0, decks = 1;

  const living = () => range(N).filter((p) => alive[p]);
  const holding = () => living().filter((p) => hands[p].length);
  const after = (p, ok) => { for (let k = 1; k <= N; k++) { const q = (p + k) % N; if (ok(q)) return q; } return -1; };
  const must = () => !!last && holding().length === 1; // só um com cartas: tem de acusar

  function deal(first) {
    round++;
    const n = living().length, deck = deckFor(n);
    decks = n > 4 ? 2 : 1;
    hands = range(N).map((p) => (alive[p] ? deck.splice(0, 5).sort() : []));
    table = 'AKQ'[randomInt(3)];
    pile = 0; last = null; rev = null; shot = null;
    begin(alive[first] ? first : after(first, (q) => alive[q]));
  }
  function begin(p) {
    phase = 'play'; turn = p; step++;
    t.timer(TURN, () => { // demorou: o jogo joga pela pessoa
      if (must()) return accuse(p);
      const good = hands[p].findIndex((c) => truth(c, table));
      put(p, [good < 0 ? 0 : good]);
    }, true);
  }
  function put(p, idx) {
    const cards = idx.map((i) => hands[p][i]);
    hands[p] = hands[p].filter((_, i) => !idx.includes(i));
    last = { p, cards }; pile += cards.length;
    begin(after(p, (q) => alive[q] && hands[q].length));
  }
  function accuse(p) {
    const lied = last.cards.some((c) => !truth(c, table));
    rev = { by: p, who: last.p, cards: last.cards, lied, loser: lied ? last.p : p };
    phase = 'reveal';
    t.timer(4500, pull);
  }
  function pull() {
    const p = rev.loser;
    if (!alive[p]) return deal(p);
    shots[p]++;
    shot = { p, dead: shots[p] === bullet[p] };
    phase = 'shot';
    t.timer(5000, () => {
      if (shot.dead) alive[p] = false;
      if (!ended()) deal(p);
    });
  }
  function ended() {
    const l = living();
    if (l.length > 1) return false;
    t.finish({ wins: l, prize: 200, reason: `${t.names[l[0]]} foi o último de pé no bar.` });
    return true;
  }
  deal(turn);

  return {
    act(p, m) {
      if (m.do === 'say') {
        if (!Number.isInteger(m.i) || !FALAS[m.i]) no('Frase inválida.');
        says[p] = { i: m.i, n: ++talk, at: Date.now() };
        return;
      }
      if (!alive[p]) no('Você caiu. Agora só assiste.');
      if (phase !== 'play' || turn !== p) no('Não é sua vez.');
      if (m.do === 'liar') {
        if (!last) no('Ninguém jogou ainda nesta rodada.');
        accuse(p);
      } else if (m.do === 'put') {
        const c = m.cards;
        if (must()) no('Só você tem cartas: precisa acusar.');
        if (!Array.isArray(c) || c.length < 1 || c.length > 3 || new Set(c).size !== c.length || !c.every((i) => Number.isInteger(i) && i >= 0 && i < hands[p].length)) no('Escolha de 1 a 3 cartas.');
        put(p, c);
      } else no('Jogada inválida.');
    },
    drop(p) {
      alive[p] = false; hands[p] = [];
      if (ended() || phase !== 'play') return;
      if (last && last.p === p) last = null;
      const h = holding();
      if (!h.length || (h.length === 1 && !last)) return deal(p);
      if (turn === p) begin(after(p, (q) => alive[q] && hands[q].length));
    },
    view: (p) => ({
      phase, round, step, table, pile, alive, shots, chambers: CHAMBERS, decks, falas: FALAS,
      turn: phase === 'play' ? turn : -1, last: last && { p: last.p, n: last.cards.length }, must: must(),
      count: hands.map((h) => h.length), hand: p >= 0 ? hands[p] : [],
      rev, shot, says: says.map((s) => (s && Date.now() - s.at < 5000 ? { i: s.i, n: s.n } : null)),
    }),
  };
}

function bot(g, p, mem) {
  if (g.turn !== p) return null;
  const ok = (c) => truth(c, g.table), mine = g.hand.filter(ok).length;
  if (g.last) {
    const doubt = g.last.n + mine > 8 * g.decks ? 1 : .1 + .13 * (g.last.n - 1) + .07 * mine + (g.count[g.last.p] === 0 ? .15 : 0);
    // decide uma vez por jogada, senão acabaria sempre acusando
    if (mem.step !== g.step) { mem.step = g.step; mem.liar = Math.random() < doubt; }
    if (g.must || mem.liar) return { do: 'liar' };
  }
  const good = shuffle(range(g.hand.length).filter((i) => ok(g.hand[i]))), bad = shuffle(range(g.hand.length).filter((i) => !ok(g.hand[i])));
  const from = bad.length && (!good.length || Math.random() < .3) ? bad : good;
  return { do: 'put', cards: from.slice(0, Math.random() < .35 ? 2 : 1) };
}

module.exports = { bot, games: { blefe: { min: 2, make: blefe } } };
