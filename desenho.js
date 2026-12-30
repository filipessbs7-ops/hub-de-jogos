// Desenhar e adivinhar. Um desenha a palavra, os outros escrevem palpites.
// Os traços vão por t.push (leve); o estado comum só leva a contagem deles.
const { randomUUID, randomInt } = require('crypto');
const { no, shuffle, range } = require('./games');
const { finishByPoints } = require('./musica');
const { confere, plain } = require('./quiz');

const W = 800, H = 500, CORES = 14, MAX_PONTOS = 60_000;
const lista = (s) => s.split(',').map((x) => x.trim());
// Para pôr mais palavras, é só escrever aqui, separadas por vírgula.
const PALAVRAS = {
  bichos: ['Bichos', lista('Cachorro, Gato, Cavalo, Vaca, Galinha, Porco, Elefante, Girafa, Leão, Macaco, Cobra, Tartaruga, Peixe, Tubarão, Baleia, Polvo, Borboleta, Abelha, Aranha, Formiga, Coruja, Pinguim, Jacaré, Sapo, Coelho, Rato, Pato, Papagaio, Canguru, Caranguejo, Caracol, Dinossauro, Urso, Morcego, Tatu, Capivara')],
  comidas: ['Comidas e bebidas', lista('Pizza, Hambúrguer, Cachorro-quente, Sorvete, Bolo, Ovo frito, Banana, Abacaxi, Melancia, Uva, Maçã, Morango, Cenoura, Milho, Pastel, Coxinha, Churrasco, Pão, Queijo, Pipoca, Batata frita, Brigadeiro, Café, Cerveja, Suco, Picolé, Pirulito, Sushi, Macarrão, Feijoada, Coco, Pimenta')],
  objetos: ['Objetos', lista('Guarda-chuva, Óculos, Relógio, Celular, Televisão, Geladeira, Fogão, Cadeira, Cama, Escada, Chave, Tesoura, Martelo, Serrote, Lâmpada, Vela, Mala, Mochila, Sapato, Chapéu, Camisa, Violão, Bateria, Microfone, Livro, Lápis, Bola, Balão, Dado, Garrafa, Copo, Panela, Vassoura, Privada, Chuveiro, Escova de dentes, Espelho, Ventilador, Câmera, Coroa')],
  roca: ['Roça e sertanejo', lista('Berrante, Trator, Porteira, Viola, Sanfona, Bota, Chapéu, Boi, Rodeio, Peão, Laço, Espora, Curral, Cerca, Fogueira, Milharal, Rede, Carroça, Poço, Galinheiro, Moinho, Espantalho, Cachaça, Caminhonete, Pescaria, Cachoeira, Fogão a lenha, Leite, Ferradura, Celeiro, Enxada, Bandeirinha')],
  lugares: ['Lugares e natureza', lista('Praia, Montanha, Vulcão, Ilha, Deserto, Cachoeira, Lua, Sol, Estrela, Arco-íris, Nuvem, Chuva, Raio, Árvore, Flor, Cacto, Cogumelo, Casa, Castelo, Igreja, Escola, Hospital, Prisão, Circo, Ponte, Farol, Pirâmide, Torre Eiffel, Cristo Redentor, Cemitério, Estádio, Piscina, Semáforo, Planeta')],
  acoes: ['Pessoas e ações', lista('Dormir, Nadar, Correr, Pescar, Dançar, Cantar, Chorar, Beijo, Casamento, Aniversário, Bombeiro, Médico, Policial, Palhaço, Pirata, Astronauta, Fantasma, Bruxa, Vampiro, Sereia, Rei, Bebê, Vovó, Ladrão, Pedreiro, Goleiro, Surfista, Karaokê, Academia, Ressaca, Susto, Ronco')],
  transporte: ['Transportes', lista('Carro, Moto, Bicicleta, Ônibus, Caminhão, Trem, Avião, Helicóptero, Navio, Barco, Submarino, Foguete, Ambulância, Skate, Patinete, Balão, Trator, Táxi, Carroça, Disco voador')],
};
const LISTS = { tudo: 'Tudo misturado', ...Object.fromEntries(Object.entries(PALAVRAS).map(([k, v]) => [k, v[0]])) };
const palavrasDe = (k) => (k === 'tudo' ? [...new Set(Object.values(PALAVRAS).flatMap((v) => v[1]))] : PALAVRAS[k][1]);

// ---------- desenhos prontos, para o bot também ter a vez dele ----------
const arco = (x, y, rx, ry = rx, a = 0, b = 360, n = 18) => range(n + 1).flatMap((i) => { const w = (a + (b - a) * i / n) * Math.PI / 180; return [Math.round(x + rx * Math.cos(w)), Math.round(y + ry * Math.sin(w))]; });
// cada item: [cor, grossura, pontos]; cores na ordem da paleta do index.html
const RABISCOS = {
  Sol: [[4, 6, arco(400, 250, 80)], ...range(8).map((i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return [4, 6, [400 + c * 105, 250 + s * 105, 400 + c * 160, 250 + s * 160].map(Math.round)]; })],
  Casa: [[0, 6, [260, 240, 260, 420, 540, 420, 540, 240]], [2, 8, [230, 250, 400, 110, 570, 250, 230, 250]], [9, 6, [370, 420, 370, 310, 440, 310, 440, 420]], [6, 5, [290, 280, 340, 280, 340, 330, 290, 330, 290, 280]], [0, 6, [480, 175, 480, 120, 515, 120, 515, 205]]],
  Árvore: [[9, 14, [380, 430, 380, 280]], [9, 14, [420, 430, 420, 280]], [5, 10, arco(400, 200, 110, 95)], [2, 9, arco(360, 190, 9)], [2, 9, arco(440, 170, 9)], [2, 9, arco(410, 240, 9)], [5, 8, [200, 432, 600, 432]]],
  Flor: [[5, 8, [400, 250, 405, 340, 400, 440]], [5, 6, [400, 380, 450, 340, 470, 350, 402, 392]], ...range(6).map((i) => [8, 6, arco(400 + 52 * Math.cos(i * Math.PI / 3), 190 + 52 * Math.sin(i * Math.PI / 3), 30)]), [4, 10, arco(400, 190, 20)]],
  Peixe: [[6, 7, arco(380, 250, 140, 80)], [6, 7, [515, 250, 600, 180, 600, 320, 515, 250]], [0, 8, arco(300, 230, 7)], [0, 5, [245, 270, 270, 280, 295, 272]], [6, 5, arco(370, 250, 30, 45, -80, 80)], [6, 5, arco(430, 250, 30, 45, -80, 80)]],
  Gato: [[0, 6, arco(400, 270, 110, 95)], [0, 6, [305, 220, 300, 110, 365, 180]], [0, 6, [435, 180, 500, 110, 495, 220]], [5, 9, arco(360, 250, 9)], [5, 9, arco(440, 250, 9)], [8, 7, [390, 285, 410, 285, 400, 297, 390, 285]], [0, 4, [375, 318, 400, 300, 425, 318]], [0, 3, [320, 285, 230, 270]], [0, 3, [320, 300, 230, 310]], [0, 3, [480, 285, 570, 270]], [0, 3, [480, 300, 570, 310]]],
  Carro: [[2, 7, [200, 330, 200, 270, 290, 255, 345, 185, 480, 185, 540, 255, 610, 270, 610, 330, 200, 330]], [0, 9, arco(290, 335, 38)], [0, 9, arco(520, 335, 38)], [6, 5, [310, 252, 352, 203, 405, 203, 405, 252, 310, 252]], [6, 5, [422, 203, 470, 203, 512, 252, 422, 252, 422, 203]]],
  Sorvete: [[9, 7, [330, 250, 400, 440, 470, 250, 330, 250]], [9, 3, [350, 300, 440, 270]], [9, 3, [370, 350, 455, 300]], [8, 8, arco(400, 210, 72, 72, 150, 390)], [2, 9, arco(400, 122, 14)]],
  Estrela: [[4, 8, range(11).flatMap((i) => { const r = i % 2 ? 70 : 170, a = -Math.PI / 2 + i * Math.PI / 5; return [Math.round(400 + r * Math.cos(a)), Math.round(260 + r * Math.sin(a))]; })]],
  Balão: [[2, 7, arco(400, 190, 95, 115)], [2, 6, [400, 305, 388, 322, 412, 322, 400, 305]], [0, 3, [400, 322, 415, 360, 390, 400, 405, 450]], [1, 6, arco(370, 150, 25, 35, 190, 260)]],
  Óculos: [[0, 9, arco(300, 250, 75)], [0, 9, arco(500, 250, 75)], [0, 9, [375, 245, 400, 230, 425, 245]], [0, 9, [226, 235, 170, 210]], [0, 9, [574, 235, 630, 210]]],
  Guarda_chuva: [[7, 8, arco(400, 250, 170, 140, 180, 360)], [7, 6, [230, 250, 285, 225, 345, 250, 400, 225, 455, 250, 515, 225, 570, 250]], [9, 8, [400, 110, 400, 400]], [9, 8, arco(375, 400, 25, 28, 0, 180)]],
  Cogumelo: [[2, 8, arco(400, 240, 150, 120, 180, 360)], [2, 8, [250, 240, 550, 240]], [0, 6, [350, 242, 340, 400, 460, 400, 450, 242]], [2, 6, arco(340, 190, 20)], [2, 6, arco(440, 170, 24)]],
  Foguete: [[0, 7, [350, 370, 350, 200, 400, 90, 450, 200, 450, 370, 350, 370]], [6, 7, arco(400, 220, 26)], [2, 7, [350, 300, 300, 390, 350, 370]], [2, 7, [450, 300, 500, 390, 450, 370]], [3, 9, [370, 380, 385, 450, 400, 390, 415, 450, 430, 380]]],
  Fantasma: [[0, 7, [310, 420, 310, 210, 340, 130, 400, 105, 460, 130, 490, 210, 490, 420, 460, 390, 430, 420, 400, 390, 370, 420, 340, 390, 310, 420]], [0, 12, arco(370, 210, 8, 13)], [0, 12, arco(430, 210, 8, 13)], [0, 6, arco(400, 275, 16, 22)]],
  Cobra: [[5, 16, [180, 380, 240, 320, 300, 370, 360, 420, 420, 360, 470, 300, 530, 340, 580, 300, 575, 230]], [5, 10, arco(575, 205, 30, 24)], [0, 6, arco(585, 198, 4)], [2, 4, [605, 205, 640, 205, 655, 195]], [2, 4, [640, 205, 655, 215]]],
};
const nomeRabisco = (k) => k.replace('_', '-');
const pedacos = (k) => RABISCOS[k].flatMap(([cor, gr, p], id) => { // em pedaços, para o traço ir aparecendo
  const out = [];
  for (let i = 0; i < p.length - 2; i += 12) out.push(['l', id + 1, cor, gr, p.slice(i, i + 14)]);
  return out;
});

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const vale = (o) => Array.isArray(o) && ((o[0] === 'l' && int(o[1], 0, 1e6) && int(o[2], 0, CORES - 1) && int(o[3], 1, 60) && Array.isArray(o[4]) && o[4].length >= 2 && o[4].length <= 400 && o[4].length % 2 === 0
  && o[4].every((v, i) => int(v, -20, (i % 2 ? H : W) + 20)))
  || (o[0] === 'f' && int(o[1], 0, 1e6) && int(o[2], 0, CORES - 1) && int(o[3], 0, W - 1) && int(o[4], 0, H - 1))
  || ((o[0] === 'u' || o[0] === 'c') && o.length === 1));

const segredo = new Map(), usadas = new Set(); // segredo: só para os bots adivinharem às vezes

function desenho(t) {
  const N = t.n, voltas = t.opts.cfg.voltas, TEMPO = t.opts.cfg.tempo * 1000;
  const todas = palavrasDe(t.opts.list), pts = Array(N).fill(0);
  let fila = shuffle(range(N)), volta = 1, phase = 'choose', quem = -1, opcoes = [], palavra = null, k = '';
  let ops = [], pontos = 0, acertou = [], gain = [], chutes = [], n = 0, began = 0, letras = [];

  function next() {
    larga();
    while (fila.length && t.gone[fila[0]]) fila.shift();
    if (!fila.length) {
      if (++volta > voltas) { volta = voltas; return finishByPoints(t, pts, 'pontos'); }
      fila = shuffle(range(N).filter((p) => !t.gone[p]));
      if (fila.length > 1 && fila[0] === quem) fila.push(fila.shift());
    }
    quem = fila.shift(); phase = 'choose'; palavra = null; k = randomUUID(); ops = []; pontos = 0; chutes = []; letras = [];
    acertou = Array(N).fill(false); gain = Array(N).fill(0);
    let livres = todas.filter((w) => !usadas.has(w));
    if (livres.length < 3) { todas.forEach((w) => usadas.delete(w)); livres = todas; }
    opcoes = shuffle(livres).slice(0, 3);
    t.timer(15_000, () => comeca(opcoes[randomInt(3)]), true);
  }
  const larga = () => segredo.delete(k);
  function comeca(w) {
    palavra = w; usadas.add(w); segredo.set(k, w); phase = 'draw'; began = Date.now();
    const eu = k, pos = shuffle([...w].map((c, i) => i).filter((i) => /[\p{L}]/u.test(w[i])));
    // no máximo um terço das letras, em dois momentos
    const dar = Math.max(1, Math.floor(pos.length / 3)), ja = Math.ceil(dar / 2), abre = (q) => () => { if (k === eu && phase === 'draw') letras = pos.slice(0, q); };
    if (pos.length > 2) { t.later(TEMPO * .5, abre(ja)); if (dar > ja) t.later(TEMPO * .75, abre(dar)); }
    t.timer(TEMPO, mostra, true);
  }
  function mostra() {
    phase = 'reveal';
    const outros = range(N).filter((p) => p !== quem && (acertou[p] || !t.gone[p])), x = acertou.filter(Boolean).length;
    if (x && !t.gone[quem]) gain[quem] = Math.round(50 + 100 * x / outros.length); // desenho bom vale para quem desenhou
    gain.forEach((g, p) => { pts[p] += g; });
    t.timer(6000, next);
  }
  const check = () => { if (phase === 'draw' && t.here().every((p) => p === quem || acertou[p])) mostra(); };
  next();

  return {
    muted: (p) => phase === 'draw' && p >= 0 && (p === quem || acertou[p]),
    live: () => ({ k, ops }),
    act(p, m) {
      if (m.do === 'choose') {
        if (phase !== 'choose' || p !== quem) no('Espere a sua vez de desenhar.');
        if (!opcoes.includes(m.word)) no('Palavra inválida.');
        return comeca(m.word);
      }
      if (m.do === 'rabisco') { // bot: escolhe algo que sabe desenhar
        if (phase !== 'choose' || p !== quem) no('Espere a sua vez de desenhar.');
        const l = Object.keys(RABISCOS).map(nomeRabisco), novos = l.filter((w) => !usadas.has(w)), pool = novos.length ? novos : l;
        return comeca(pool[randomInt(pool.length)]);
      }
      if (phase !== 'draw') no('Espere a próxima palavra.');
      if (m.do === 'draw') {
        if (p !== quem) no('Só quem está na vez desenha.');
        if (m.k !== k) return 'quiet'; // traço atrasado da vez passada
        if (!Array.isArray(m.ops) || !m.ops.length || m.ops.length > 40 || !m.ops.every(vale)) no('Traço inválido.');
        pontos += m.ops.reduce((a, o) => a + (o[4]?.length || 1), 0);
        if (pontos > MAX_PONTOS) no('O desenho ficou grande demais.');
        t.push({ k, i: ops.length, ops: m.ops }, p);
        ops.push(...m.ops);
        return 'quiet';
      }
      if (m.do === 'pula') { if (p !== quem) no('Só quem está desenhando pode pular.'); return mostra(); }
      if (m.do !== 'chute') no('Jogada inválida.');
      if (p === quem) no('Você está desenhando.');
      if (acertou[p]) no('Você já acertou.');
      const s = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!plain(s)) no('Escreva um palpite.');
      const c = confere(s, [palavra], todas.filter((w) => w !== palavra));
      if (c === 'sim') {
        acertou[p] = true;
        gain[p] = 100 + Math.round(100 * Math.max(0, 1 - (Date.now() - began) / TEMPO));
        chutes.push({ n: ++n, p, ok: true });
        check();
      } else chutes.push({ n: ++n, p, s, perto: c === 'quase' });
      chutes = chutes.slice(-40);
    },
    drop(p) {
      if (t.here().length < 2) { larga(); return finishByPoints(t, pts, 'pontos'); }
      if (p === quem && phase === 'choose') return next();
      if (p === quem && phase === 'draw') return mostra();
      check();
    },
    view(p) {
      const sabe = phase === 'reveal' || (p >= 0 && (p === quem || acertou[p]));
      return {
        phase, k, n: ops.length, quem, volta, voltas, pts, list: LISTS[t.opts.list], acertou, gain: phase === 'reveal' ? gain : null,
        opcoes: phase === 'choose' && p === quem ? opcoes : null,
        palavra: palavra && sabe ? palavra : null,
        forca: palavra ? [...palavra].map((c, i) => (!/[\p{L}]/u.test(c) || letras.includes(i) ? c : '_')) : null,
        // "quase" só aparece para quem chutou
        chutes: chutes.map((c) => ({ ...c, perto: c.perto && c.p === p })),
      };
    },
  };
}

function bot(g, p, mem) {
  const m = mem.desenho?.k === g.k ? mem.desenho : (mem.desenho = { k: g.k, i: 0, sabe: Math.random() < .65, espera: 12 + randomInt(45), chutes: 1 + randomInt(3) });
  if (g.quem === p) {
    if (g.phase === 'choose') return { do: 'rabisco' };
    if (g.phase !== 'draw') return null;
    const nome = Object.keys(RABISCOS).find((x) => nomeRabisco(x) === g.palavra), l = nome ? pedacos(nome) : [];
    return m.i < l.length ? { do: 'draw', k: g.k, ops: [l[m.i]], then: () => { m.i++; } } : null;
  }
  if (g.phase !== 'draw' || g.acertou[p]) return null;
  // pensa em passos de meio segundo; chuta errado algumas vezes antes de acertar
  if (--m.espera > 0) return null;
  if (m.chutes > 0) return { do: 'chute', text: outraPalavra(g.k), then: () => { m.chutes--; m.espera = 15 + randomInt(35); } };
  return m.sabe && segredo.has(g.k) ? { do: 'chute', text: segredo.get(g.k) } : null;
}
const outraPalavra = (k) => { const l = palavrasDe('tudo').filter((w) => w !== segredo.get(k)); return l[randomInt(l.length)]; };

module.exports = {
  bot, RABISCOS, pedacos, PALAVRAS,
  games: {
    desenho: { min: 2, lists: LISTS, make: desenho, config: [
      { key: 'voltas', name: 'Voltas', start: 2, options: [[1, '1 volta'], [2, '2 voltas'], [3, '3 voltas'], [5, '5 voltas']] },
      { key: 'tempo', name: 'Tempo por desenho', start: 80, options: [[50, '50 segundos'], [80, '80 segundos'], [120, '2 minutos']] },
    ] },
  },
};
