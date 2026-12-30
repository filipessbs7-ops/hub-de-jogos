// Jogos de grupo, sem aposta: a casa paga o prêmio. Mesmo contrato de games.js.
// Para mudar palavras e perguntas, edite as listas PALAVRAS e PROVAVEL.
const { randomInt } = require('crypto');
const { no, shuffle, range, join } = require('./games');
const { finishByPoints } = require('./musica');

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const any = (list) => list[randomInt(list.length)];
// Mais votado; null se empatou ou ninguém votou. Votos -1 são "pular".
function mostVoted(votes, n) {
  const c = Array(n + 1).fill(0);
  for (const v of votes) if (v !== null) c[v < 0 ? n : v]++;
  const top = Math.max(...c), who = range(n + 1).filter((i) => c[i] === top);
  return top && who.length === 1 && who[0] < n ? who[0] : null;
}

// ---------------------------------------------------------------- Três verdades e uma mentira
function verdades(t) {
  const N = t.n;
  const draft = range(N).map(() => ({ f: ['', '', '', ''], lie: 0 }));
  const sent = Array(N).fill(false), pts = Array(N).fill(0);
  let phase = 'write', queue = [], cur = -1, cards = null, votes = Array(N).fill(null), gain = [];

  const complete = (p) => draft[p].f.every(Boolean);
  const voters = () => t.here().filter((p) => p !== cur);
  t.timer(180_000, begin, true);

  function begin() {
    queue = shuffle(t.here().filter(complete));
    if (!queue.length) return t.finish({ reason: 'Ninguém escreveu as quatro frases a tempo.' });
    next();
  }
  function next() {
    queue = queue.filter((p) => !t.gone[p]);
    if (!queue.length) return finishByPoints(t, pts, 'pontos');
    cur = queue.shift();
    cards = shuffle(draft[cur].f.map((s, i) => ({ s, lie: i === draft[cur].lie })));
    votes = Array(N).fill(null);
    phase = 'vote';
    t.timer(45_000, reveal, true);
  }
  function reveal() {
    phase = 'reveal';
    gain = Array(N).fill(0);
    votes.forEach((v, p) => {
      if (v === null) return;
      if (cards[v].lie) gain[p] += 100; else gain[cur] += 50; // enganou alguém
    });
    gain.forEach((g, p) => { pts[p] += g; });
    t.timer(9000, next);
  }
  function check() {
    if (phase === 'write' && t.here().every((p) => sent[p])) begin();
    else if (phase === 'vote' && voters().every((p) => votes[p] !== null)) reveal();
  }
  return {
    act(p, m) {
      if (m.do === 'draft' || m.do === 'send') {
        if (phase !== 'write' || sent[p]) { if (m.do === 'draft') return 'quiet'; no('O tempo de escrever acabou.'); }
        if (Array.isArray(m.f)) draft[p] = { f: range(4).map((i) => text(m.f[i], 90)), lie: [0, 1, 2, 3].includes(m.lie) ? m.lie : 0 };
        if (m.do === 'draft') return 'quiet';
        if (!complete(p)) no('Preencha as quatro frases.');
        if (new Set(draft[p].f.map(plain)).size < 4) no('As quatro frases precisam ser diferentes.');
        sent[p] = true;
      } else if (m.do === 'vote') {
        if (phase !== 'vote') no('Espere a votação.');
        if (p === cur) no('As frases são suas.');
        if (votes[p] !== null) no('Você já votou.');
        if (!Number.isInteger(m.o) || !cards[m.o]) no('Voto inválido.');
        votes[p] = m.o;
      } else no('Jogada inválida.');
      check();
    },
    drop(p) { if (phase === 'vote' && p === cur) return next(); check(); },
    view: (p) => ({
      phase, pts, sent, cur, left: queue.length, voted: votes.map((v) => v !== null),
      mine: p >= 0 ? votes[p] : null,
      cards: cards && phase !== 'write' ? cards.map((c) => (phase === 'reveal' ? c : { s: c.s })) : null,
      votes: phase === 'reveal' ? votes : null, gain: phase === 'reveal' ? gain : null,
    }),
  };
}

// ---------------------------------------------------------------- Cidade Dorme
function cidade(t) {
  const N = t.n;
  const deck = shuffle([...Array(N >= 7 ? 2 : 1).fill('assassino'), 'anjo', 'detetive', ...Array(N).fill('cidadao')].slice(0, N));
  const alive = Array(N).fill(true);
  let night = 1, phase = 'night', did = Array(N).fill(null), votes = Array(N).fill(null), ready = Array(N).fill(false);
  let lastSave = null, news = null, over = false;
  const found = []; // o que o detetive descobriu: {p, bad}
  const log = [];
  const living = () => range(N).filter((p) => alive[p]);
  const killers = () => living().filter((p) => deck[p] === 'assassino');

  function ended() {
    const k = killers().length, rest = living().length - k;
    if (k && k < rest) return false;
    over = true;
    const side = k ? 'assassino' : 'cidade';
    const wins = t.here().filter((p) => (deck[p] === 'assassino') === (side === 'assassino'));
    const bad = join(range(N).filter((p) => deck[p] === 'assassino').map((p) => t.names[p]));
    t.finish({ wins, prize: k ? 200 : 100, reason: k ? `O crime venceu. Assassino: ${bad}.` : `A cidade venceu. Assassino: ${bad}.` });
    return true;
  }
  function goNight() { phase = 'night'; did = Array(N).fill(null); news = null; t.timer(45_000, dawn, true); }
  function dawn() {
    const hits = killers().map((p) => did[p]).filter((x) => x !== null && x >= 0 && alive[x]);
    const target = hits.length ? any(hits) : null;
    const angel = living().find((p) => deck[p] === 'anjo');
    const save = angel !== undefined ? did[angel] : null;
    lastSave = save;
    const dead = target !== null && target !== save ? target : null;
    if (dead !== null) alive[dead] = false;
    news = { kind: 'dawn', dead, saved: target !== null && target === save, role: dead !== null ? deck[dead] : null };
    log.push(dead !== null ? `Noite ${night}: ${t.names[dead]} morreu.` : `Noite ${night}: ninguém morreu.`);
    phase = 'dawn';
    t.timer(7000, () => { if (!ended()) { phase = 'talk'; ready = Array(N).fill(false); t.timer(150_000, goVote, true); } });
  }
  function goVote() { phase = 'vote'; votes = Array(N).fill(null); t.timer(45_000, judge, true); }
  function judge() {
    const out = mostVoted(votes, N);
    if (out !== null) alive[out] = false;
    news = { kind: 'judge', dead: out, role: out !== null ? deck[out] : null, votes: [...votes] };
    log.push(out !== null ? `Dia ${night}: a cidade expulsou ${t.names[out]}.` : `Dia ${night}: ninguém foi expulso.`);
    phase = 'judge';
    t.timer(8000, () => { if (!ended()) { night++; goNight(); } });
  }
  function check() {
    const l = living();
    if (phase === 'night' && l.every((p) => did[p] !== null)) dawn();
    else if (phase === 'talk' && l.every((p) => ready[p])) goVote();
    else if (phase === 'vote' && l.every((p) => votes[p] !== null)) judge();
  }
  goNight();

  return {
    muted: (p) => p >= 0 && !alive[p] && !over, // morto não fala
    act(p, m) {
      if (!alive[p]) no('Você está fora. Só assista.');
      const okTarget = Number.isInteger(m.o) && m.o >= 0 && m.o < N && alive[m.o];
      if (m.do === 'night') {
        if (phase !== 'night') no('Não é noite.');
        if (did[p] !== null) no('Você já agiu.');
        const role = deck[p];
        if (role === 'cidadao') did[p] = -1;
        else {
          if (!okTarget) no('Escolha alguém.');
          if (role === 'assassino' && deck[m.o] === 'assassino') no('Escolha alguém que não seja assassino.');
          if (role === 'anjo' && m.o === lastSave) no('Você protegeu essa pessoa na noite passada.');
          if (role === 'detetive') {
            if (m.o === p) no('Investigue outra pessoa.');
            found.push({ p: m.o, bad: deck[m.o] === 'assassino' });
          }
          did[p] = m.o;
        }
      } else if (m.do === 'ready') {
        if (phase !== 'talk') no('Ainda não.');
        ready[p] = true;
      } else if (m.do === 'vote') {
        if (phase !== 'vote') no('Não é hora de votar.');
        if (votes[p] !== null) no('Você já votou.');
        if (m.o !== -1 && (!okTarget || m.o === p)) no('Voto inválido.');
        votes[p] = m.o;
      } else no('Jogada inválida.');
      check();
    },
    drop(p) {
      if (!alive[p]) return;
      alive[p] = false;
      log.push(`${t.names[p]} saiu da cidade.`);
      if (phase === 'dawn' || phase === 'judge') return; // o fim da cena confere quem venceu
      if (!ended()) check();
    },
    view(p) {
      const role = p >= 0 ? deck[p] : null, seesAll = over || (p >= 0 && !alive[p]);
      return {
        phase, night, alive, role, log, news, killers: N >= 7 ? 2 : 1,
        roles: deck.map((r, q) => (seesAll || q === p || (role === 'assassino' && r === 'assassino') || (!alive[q] && !t.gone[q]) ? r : null)),
        did: p >= 0 ? did[p] : null, acted: phase === 'night' ? living().filter((q) => did[q] !== null).length : 0,
        mates: role === 'assassino' && phase === 'night' ? range(N).filter((q) => q !== p && alive[q] && deck[q] === 'assassino').map((q) => ({ p: q, o: did[q] })) : [],
        found: role === 'detetive' ? found : [], lastSave: role === 'anjo' ? lastSave : null,
        ready, voted: votes.map((v) => v !== null), vote: p >= 0 ? votes[p] : null,
      };
    },
  };
}

// ---------------------------------------------------------------- Impostor
const PALAVRAS = {
  'Sertanejo': ['Marília Mendonça', 'Gusttavo Lima', 'Chitãozinho & Xororó', 'Ana Castela', 'Luan Santana', 'Leonardo', 'Jorge & Mateus', 'Zezé Di Camargo & Luciano', 'Bruno & Marrone', 'Michel Teló'],
  'Coisas da roça': ['Berrante', 'Porteira', 'Trator', 'Curral', 'Fogão a lenha', 'Chapéu', 'Carro de boi', 'Rede', 'Viola', 'Espora'],
  'Comida': ['Pamonha', 'Churrasco', 'Feijoada', 'Pão de queijo', 'Coxinha', 'Brigadeiro', 'Pastel', 'Açaí', 'Galinhada', 'Cachorro-quente'],
  'Bichos': ['Boi', 'Galinha', 'Cavalo', 'Onça', 'Jacaré', 'Papagaio', 'Capivara', 'Tatu', 'Cachorro', 'Cobra'],
  'Lugares': ['Praia', 'Rodeio', 'Boteco', 'Igreja', 'Motel', 'Hospital', 'Escola', 'Posto de gasolina', 'Shopping', 'Cemitério'],
  'Profissões': ['Peão', 'Caminhoneiro', 'Professor', 'Dentista', 'Garçom', 'Policial', 'Padre', 'Cabeleireiro', 'Pedreiro', 'Motoboy'],
  'Objetos': ['Celular', 'Geladeira', 'Guarda-chuva', 'Espelho', 'Escova de dentes', 'Travesseiro', 'Controle remoto', 'Panela de pressão', 'Tesoura', 'Mala'],
  'Festa': ['Carnaval', 'Festa junina', 'Casamento', 'Aniversário', 'Réveillon', 'Formatura', 'Chá de bebê', 'Churrasco na laje', 'Show', 'Karaokê'],
};
const recent = []; // evita repetir palavra na mesma noite
function impostor(t) {
  const N = t.n;
  const theme = any(Object.keys(PALAVRAS));
  const pool = PALAVRAS[theme].filter((w) => !recent.includes(w));
  const word = any(pool.length ? pool : PALAVRAS[theme]);
  recent.push(word); if (recent.length > 30) recent.shift();
  const options = [word, ...shuffle(PALAVRAS[theme].filter((w) => w !== word)).slice(0, 5)].sort((a, b) => a.localeCompare(b));
  const fake = randomInt(N), order = shuffle(range(N)), laps = N <= 5 ? 2 : 1;
  const hints = range(N).map(() => []);
  let step = 0, phase = 'hint', votes = Array(N).fill(null), over = false;
  const turn = () => order[step % N];

  function next() {
    while (step < laps * N && t.gone[turn()]) step++;
    if (step >= laps * N) { phase = 'vote'; return t.timer(90_000, judge, true); }
    t.timer(45_000, () => { hints[turn()].push('…'); step++; next(); }, true);
  }
  function end(impostorWins, reason) {
    over = true;
    const wins = t.here().filter((p) => (p === fake) === impostorWins);
    t.finish({ wins, prize: impostorWins ? 200 : 100, reason });
  }
  function judge() {
    const out = mostVoted(votes, N);
    phase = 'reveal';
    if (out !== fake) return t.timer(4500, () => end(true, `${t.names[fake]} era o impostor e escapou. A palavra era ${word}.`));
    phase = 'guess';
    t.timer(30_000, () => end(false, `${t.names[fake]} era o impostor e não chutou. A palavra era ${word}.`), true);
  }
  next();
  return {
    act(p, m) {
      if (m.do === 'hint') {
        if (phase !== 'hint' || turn() !== p) no('Não é sua vez.');
        const h = text(m.text, 24);
        if (!h) no('Escreva uma dica.');
        // o impostor não recebe aviso: isso confirmaria a palavra para ele
        if (p !== fake && (plain(word).split(' ').includes(plain(h)) || plain(h).includes(plain(word)))) no('Não vale entregar a palavra.');
        hints[p].push(h); step++; next();
      } else if (m.do === 'vote') {
        if (phase !== 'vote') no('Não é hora de votar.');
        if (votes[p] !== null) no('Você já votou.');
        if (!Number.isInteger(m.o) || m.o < 0 || m.o >= N || m.o === p) no('Voto inválido.');
        votes[p] = m.o;
        if (t.here().every((q) => votes[q] !== null)) judge();
      } else if (m.do === 'guess') {
        if (phase !== 'guess' || p !== fake) no('Só o impostor chuta.');
        if (!options.includes(m.word)) no('Palavra inválida.');
        const right = m.word === word;
        end(right, right ? `${t.names[fake]} foi pego, mas acertou a palavra: ${word}.` : `${t.names[fake]} era o impostor e chutou ${m.word}. Era ${word}.`);
      } else no('Jogada inválida.');
    },
    drop(p) {
      if (p === fake) return end(false, `${t.names[fake]} era o impostor e fugiu.`);
      if (t.here().length < 3) return end(true, 'Sobrou pouca gente para achar o impostor.');
      if (phase === 'hint' && turn() === p) next();
      else if (phase === 'vote' && t.here().every((q) => votes[q] !== null)) judge();
    },
    view: (p) => ({
      phase, theme, hints, order, laps, turn: phase === 'hint' ? turn() : -1,
      fake: over || phase === 'guess' || phase === 'reveal' ? fake : null, amFake: p === fake,
      word: over || (p >= 0 && p !== fake) ? word : null,
      voted: votes.map((v) => v !== null), vote: p >= 0 ? votes[p] : null, votes: phase === 'hint' || phase === 'vote' ? null : votes,
      options: phase === 'guess' ? options : null,
    }),
  };
}

// ---------------------------------------------------------------- Stop
const TEMAS = ['Nome', 'Lugar', 'Bicho', 'Comida', 'Objeto', 'Profissão', 'Cantor ou dupla', 'Música sertaneja'];
function stop(t) {
  const N = t.n, ROUNDS = 3, C = TEMAS.length;
  const letters = shuffle([...'ABCDEFGLMPRSTV']).slice(0, ROUNDS);
  const pts = Array(N).fill(0);
  let r = 0, phase = 'write', ans, contest, ready, stopper = null, score = null;

  function start() {
    phase = 'write'; stopper = null; score = null;
    ans = range(N).map(() => Array(C).fill(''));
    ready = Array(N).fill(false);
    contest = range(N).map(() => range(C).map(() => new Set()));
    t.timer(120_000, review, true);
  }
  function review() { phase = 'review'; count(); t.timer(75_000, close, true); }
  const fits = (s) => plain(s).startsWith(letters[r].toLowerCase()) && plain(s).length > 1;
  function count() {
    const need = Math.floor((t.here().length - 1) / 2) + 1; // maioria dos outros
    const valid = ans.map((row, p) => row.map((s, c) => fits(s) && contest[p][c].size < need));
    score = ans.map((row, p) => row.map((s, c) => {
      if (!valid[p][c]) return 0;
      return range(N).some((q) => q !== p && valid[q][c] && plain(ans[q][c]) === plain(s)) ? 5 : 10;
    }));
  }
  function close() {
    count();
    score.forEach((row, p) => { pts[p] += row.reduce((a, b) => a + b, 0); });
    if (++r >= ROUNDS) { r = ROUNDS - 1; return finishByPoints(t, pts, 'pontos'); }
    start();
  }
  start();
  return {
    act(p, m) {
      if (m.do === 'draft' || m.do === 'stop') {
        if (phase !== 'write') { if (m.do === 'draft') return 'quiet'; no('Já deram stop.'); }
        if (Array.isArray(m.f)) ans[p] = range(C).map((i) => text(m.f[i], 40));
        if (m.do === 'draft') return 'quiet';
        if (!ans[p].every(fits)) no(`Preencha tudo com a letra ${letters[r]} antes de dar stop.`);
        if (stopper === null) { stopper = p; t.timer(5000, review, true); }
      } else if (m.do === 'contest') {
        if (phase !== 'review') no('Não é hora de contestar.');
        if (!Number.isInteger(m.p) || !Number.isInteger(m.c) || !ans[m.p] || m.c < 0 || m.c >= C || m.p === p) no('Contestação inválida.');
        const s = contest[m.p][m.c];
        if (!s.delete(p)) s.add(p);
        count();
      } else if (m.do === 'ready') {
        if (phase !== 'review') no('Ainda não.');
        ready[p] = true;
        if (t.here().every((q) => ready[q])) close();
      } else no('Jogada inválida.');
    },
    drop() { if (phase === 'review') { count(); if (t.here().every((q) => ready[q])) close(); } },
    view: (p) => ({
      phase, round: r + 1, rounds: ROUNDS, letter: letters[r], themes: TEMAS, pts, stopper, ready,
      rows: phase === 'review' ? ans.map((row, q) => row.map((s, c) => ({ s, pts: score[q][c], n: contest[q][c].size, mine: contest[q][c].has(p) }))) : null,
    }),
  };
}

// ---------------------------------------------------------------- Quem é mais provável
const PROVAVEL = ['mandar mensagem para ex de madrugada', 'chorar ouvindo Marília Mendonça', 'dormir no meio da festa', 'esquecer o próprio aniversário',
  'virar cantor sertanejo', 'largar tudo e ir morar na roça', 'gastar o salário no primeiro dia', 'cair de um touro mecânico em dois segundos',
  'casar em Las Vegas', 'se perder com o GPS ligado', 'rir na hora errada', 'comer o lanche dos outros', 'chegar atrasado no próprio casamento',
  'brigar com um atendente de telemarketing', 'ficar famoso por um vídeo vergonhoso', 'levar fora e fazer uma música', 'adotar dez cachorros',
  'cair em golpe no Pix', 'fingir que conhece a música e cantar errado', 'sobreviver a um apocalipse zumbi', 'virar milionário e não contar para ninguém',
  'pedir a conta e sumir', 'responder a mensagem três dias depois', 'começar academia e parar na mesma semana', 'dançar em cima da mesa',
  'ganhar a loteria e perder o bilhete', 'falar mal de alguém no grupo errado', 'entrar num reality show', 'botar a culpa no lag', 'dormir de roupa e bota'];
const asked = new Set();
function provavel(t) {
  const N = t.n, ROUNDS = 8;
  if (PROVAVEL.length - asked.size < ROUNDS) asked.clear();
  const qs = shuffle(PROVAVEL.filter((q) => !asked.has(q))).slice(0, ROUNDS);
  qs.forEach((q) => asked.add(q));
  const pts = Array(N).fill(0), fame = Array(N).fill(0);
  let r = 0, phase = 'vote', votes, gain = [], top = [];
  function start() { phase = 'vote'; votes = Array(N).fill(null); t.timer(30_000, reveal, true); }
  function reveal() {
    phase = 'reveal';
    const c = range(N).map((p) => votes.filter((v) => v === p).length), max = Math.max(...c);
    top = max ? range(N).filter((p) => c[p] === max) : [];
    top.forEach((p) => { fame[p]++; });
    gain = votes.map((v) => (v !== null && top.includes(v) ? 50 : 0));
    gain.forEach((g, p) => { pts[p] += g; });
    t.timer(7000, () => { if (++r >= ROUNDS) { r = ROUNDS - 1; return finishByPoints(t, pts, 'pontos'); } start(); });
  }
  const check = () => { if (phase === 'vote' && t.here().every((p) => votes[p] !== null)) reveal(); };
  start();
  return {
    act(p, m) {
      if (m.do !== 'vote' || phase !== 'vote') no('Espere a próxima pergunta.');
      if (votes[p] !== null) no('Você já votou.');
      if (!Number.isInteger(m.o) || m.o < 0 || m.o >= N) no('Voto inválido.');
      votes[p] = m.o; check();
    },
    drop: check,
    view: (p) => ({
      phase, q: qs[r], round: r + 1, rounds: ROUNDS, pts, fame, voted: votes.map((v) => v !== null), vote: p >= 0 ? votes[p] : null,
      votes: phase === 'reveal' ? votes : null, top: phase === 'reveal' ? top : null, gain: phase === 'reveal' ? gain : null,
    }),
  };
}

module.exports = {
  mostVoted, PALAVRAS,
  games: {
    cidade: { min: 4, make: cidade },
    verdades: { min: 3, make: verdades },
    impostor: { min: 3, make: impostor },
    stop: { min: 2, make: stop },
    provavel: { min: 3, make: provavel },
  },
};
