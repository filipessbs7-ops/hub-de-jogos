// Jogos de adivinhar a música ou o cantor. Toca os trechos de 30 segundos que a
// Deezer oferece de graça pela API pública (precisa de internet no PC do servidor).
// Para mudar os artistas, edite as listas abaixo.
const { randomUUID } = require('crypto');
const { no, shuffle, range } = require('./games');

const RAIZ = ['Milionário & José Rico', 'Tião Carreiro & Pardinho', 'Tonico & Tinoco', 'Sérgio Reis', 'Trio Parada Dura', 'João Mineiro & Marciano',
  'Matogrosso & Mathias', 'Chico Rey & Paraná', 'Gino & Geno', 'Teodoro & Sampaio', 'Almir Sater', 'Roberta Miranda', 'Chrystian & Ralf',
  'Gian & Giovani', 'João Paulo & Daniel', 'Cezar & Paulinho'];
const ANOS90 = ['Chitãozinho & Xororó', 'Leandro & Leonardo', 'Zezé Di Camargo & Luciano', 'Leonardo', 'Daniel', 'Bruno & Marrone', 'Edson & Hudson',
  'Rick & Renner', 'Rionegro & Solimões', 'Eduardo Costa', 'César Menotti & Fabiano', 'Victor & Leo', 'João Bosco & Vinícius', 'Guilherme & Santiago'];
const ATUAL = ['Jorge & Mateus', 'Henrique & Juliano', 'Marília Mendonça', 'Maiara & Maraisa', 'Gusttavo Lima', 'Luan Santana', 'Cristiano Araújo',
  'Zé Neto & Cristiano', 'Matheus & Kauan', 'Simone & Simaria', 'Simone Mendes', 'Naiara Azevedo', 'Ana Castela', 'Lauana Prado', 'Hugo & Guilherme',
  'Israel & Rodolffo', 'Murilo Huff', 'Diego & Victor Hugo', 'Michel Teló', 'Fernando & Sorocaba', 'Munhoz & Mariano', 'Luan Pereira',
  'Guilherme & Benuto', 'Clayton & Romário', 'Felipe Araújo', 'Marcos & Belutti', 'Jads & Jadson', 'Paula Fernandes', 'Gustavo Mioto'];
const BRASIL = ['Legião Urbana', 'Raul Seixas', 'Tim Maia', 'Zeca Pagodinho', 'Raça Negra', 'Exaltasamba', 'Thiaguinho', 'Ivete Sangalo', 'Roberto Carlos',
  'Anitta', 'Ludmilla', 'Charlie Brown Jr.', 'Skank', 'Wesley Safadão', 'João Gomes', 'Falamansa', 'Mamonas Assassinas', 'Péricles', 'Sorriso Maroto',
  'Djavan', 'Cazuza', 'Calcinha Preta', 'Alcione', 'Belo', 'Os Paralamas Do Sucesso', 'Titãs', 'Capital Inicial'];
const LISTS = {
  tudo: ['Sertanejo de todas as épocas', [...RAIZ, ...ANOS90, ...ATUAL]],
  atual: ['Sertanejo atual', ATUAL],
  noventa: ['Anos 90 e 2000', ANOS90],
  raiz: ['Modão raiz', RAIZ],
  brasil: ['Brasil sem sertanejo', BRASIL],
};
const NAMES = Object.fromEntries(Object.entries(LISTS).map(([k, v]) => [k, v[0]]));
const ROUNDS = 10, LISTEN = 20_000;

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ e /g, ' & ').replace(/[^a-z0-9&]+/g, ' ').trim();
// tira "(Ao Vivo)", "[feat. ...]", " - Ao Vivo" etc. do título
const clean = (s) => s.replace(/\s*[([].*$/, '').replace(/\s+[-–|]\s+.*$/, '').replace(/\s+(ao vivo|ac[uú]stico)\b.*$/i, '').trim();

async function api(path) {
  const r = await fetch('https://api.deezer.com' + path, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error('Deezer ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('Deezer: ' + j.error.message);
  return j;
}
const ids = new Map(); // nome do artista -> id
async function songsOf(artist) {
  if (!ids.has(artist)) {
    const found = (await api('/search/artist?limit=8&q=' + encodeURIComponent(artist))).data
      .filter((a) => norm(a.name) === norm(artist)).sort((a, b) => b.nb_fan - a.nb_fan)[0];
    if (!found) throw new Error('Artista não encontrado: ' + artist);
    ids.set(artist, found.id);
  }
  const id = ids.get(artist), seen = new Set(), out = [];
  for (const x of (await api(`/artist/${id}/top?limit=50`)).data) {
    const title = clean(x.title);
    if (x.artist.id !== id || !x.preview || !title || /\/|pot[- ]?pourri|medley/i.test(x.title) || seen.has(norm(title))) continue;
    seen.add(norm(title));
    const credits = norm([x.title, ...(x.contributors || []).map((c) => c.name)].join(' '));
    out.push({ artist, title, url: x.preview, cover: x.album.cover_medium, credits });
  }
  return out.slice(0, 18); // só as mais tocadas
}

const clips = new Map(); // endereço aleatório -> áudio
const clip = (id) => clips.get(id);
async function download(song) {
  const r = await fetch(song.url, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error('Trecho ' + r.status);
  const id = randomUUID();
  clips.set(id, { data: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'audio/mpeg' });
  return id;
}

const used = new Set(); // não repete música na mesma noite
async function pick(listKey, mode) {
  const names = LISTS[listKey][1];
  const lots = (await Promise.allSettled(shuffle(names).slice(0, ROUNDS + 4).map(songsOf)))
    .filter((r) => r.status === 'fulfilled' && r.value.length).map((r) => r.value);
  if (lots.length < 4) throw new Error('Poucos artistas responderam');
  const all = lots.flat(), chosen = [];
  for (let k = 0; chosen.length < ROUNDS && k < lots.length * 3; k++) {
    const lot = lots[k % lots.length].filter((s) => !chosen.includes(s));
    const fresh = lot.filter((s) => !used.has(s.artist + s.title));
    const song = shuffle(fresh.length ? fresh : lot)[0];
    if (song) { chosen.push(song); used.add(song.artist + song.title); }
  }
  return shuffle(chosen).map((song) => {
    let wrong;
    if (mode === 'cantor') {
      wrong = shuffle(names.filter((n) => n !== song.artist
        && !song.credits.includes(norm(n)) && !norm(n).includes(norm(song.artist)) && !norm(song.artist).includes(norm(n)))).slice(0, 3);
    } else {
      const other = shuffle(all.filter((s) => norm(s.title) !== norm(song.title)));
      wrong = [...new Map([...other.filter((s) => s.artist === song.artist).slice(0, 2), ...other.filter((s) => s.artist !== song.artist)]
        .map((s) => [norm(s.title), s.title])).values()].slice(0, 3);
    }
    const right = mode === 'cantor' ? song.artist : song.title;
    const options = shuffle([right, ...wrong]);
    return { song, options, right: options.indexOf(right) };
  });
}

function jogo(mode) {
  return (t) => {
    const pts = Array(t.n).fill(0);
    let phase = 'load', rounds = [], r = -1, audio = null, nextAudio = null, picks = [], began = 0, gain = [];
    const fail = (e) => {
      console.error(e.message);
      if (t.alive()) { t.finish({ reason: 'Não consegui baixar as músicas. Confira a internet do PC que abriu a sala.' }); t.refresh(); }
    };
    const fetchClip = async (k) => { // pula músicas cujo trecho não baixar
      while (k < rounds.length) {
        try { return await download(rounds[k].song); } catch { rounds.splice(k, 1); }
      }
      return null;
    };
    pick(t.opts.list, mode).then(async (list) => { rounds = list; nextAudio = fetchClip(0); await next(); }).catch(fail);

    async function next() {
      const a = await nextAudio;
      if (!t.alive()) return void clips.delete(a);
      clips.delete(audio);
      if (!a) return r < 0 ? fail(new Error('Nenhum trecho disponível')) : end();
      audio = a; r++; phase = 'play'; began = Date.now();
      picks = Array(t.n).fill(null); gain = Array(t.n).fill(0);
      nextAudio = fetchClip(r + 1);
      t.timer(LISTEN, reveal, true);
      t.refresh();
    }
    function reveal() {
      phase = 'reveal';
      gain = picks.map((k) => (k && k.o === rounds[r].right ? 100 + Math.round(100 * Math.max(0, 1 - k.ms / LISTEN)) : 0));
      gain.forEach((g, p) => { pts[p] += g; });
      t.timer(6500, () => { next().catch(fail); });
    }
    const check = () => { if (phase === 'play' && t.here().every((p) => picks[p])) reveal(); };
    function end() { clips.delete(audio); audio = null; finishByPoints(t, pts, 'pontos'); t.refresh(); }

    return {
      act(p, m) {
        if (m.do !== 'answer' || phase !== 'play') no('Espere a próxima música.');
        if (picks[p]) no('Você já respondeu.');
        if (!Number.isInteger(m.o) || !rounds[r].options[m.o]) no('Resposta inválida.');
        picks[p] = { o: m.o, ms: Date.now() - began };
        check();
      },
      drop: check,
      view(p) {
        const q = rounds[r], open = phase === 'reveal';
        return {
          mode, phase, list: NAMES[t.opts.list], round: r + 1, rounds: rounds.length, pts, audio,
          options: q ? q.options : [], mine: p >= 0 && picks[p] ? picks[p].o : null, picked: picks.map(Boolean),
          reveal: open ? { right: q.right, title: q.song.title, artist: q.song.artist, cover: q.song.cover, gain, picks: picks.map((k) => (k ? k.o : null)) } : null,
        };
      },
    };
  };
}

// Encerra por pontuação: quem fez mais leva o prêmio da casa.
function finishByPoints(t, pts, unit) {
  const here = t.here(), top = Math.max(0, ...here.map((p) => pts[p]));
  const wins = top ? here.filter((p) => pts[p] === top) : [];
  const rank = range(t.n).map((p) => ({ p, pts: pts[p] })).sort((a, b) => b.pts - a.pts);
  t.finish({ wins, rank, prize: wins.length ? Math.floor(200 / wins.length) : 0, reason: wins.length ? `${wins.map((p) => t.names[p]).join(' e ')} com ${top} ${unit}.` : 'Ninguém pontuou.' });
}

module.exports = {
  clip, finishByPoints, songsOf, pick, LISTS,
  games: {
    musica: { min: 1, lists: NAMES, make: jogo('musica') },
    cantor: { min: 1, lists: NAMES, make: jogo('cantor') },
  },
};
