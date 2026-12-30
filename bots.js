// Bots para testar ou completar a sala. Cada função recebe só a visão que um
// jogador comum teria (g), o próprio índice (p) e devolve a jogada ou null.
const { randomInt } = require('crypto');
const { shuffle, range, best } = require('./games');

const NAMES = ['Bot Tião', 'Bot Zeca', 'Bot Nena', 'Bot Chico', 'Bot Rita', 'Bot Juca', 'Bot Dora', 'Bot Bento', 'Bot Lurdes'];
const any = (l) => l[randomInt(l.length)];
const luck = (x) => Math.random() < x;

const FRASES = ['Já dormi dentro de um ônibus parado', 'Nunca aprendi a andar de bicicleta', 'Tenho medo de galinha', 'Já ganhei um concurso de dança', 'Não gosto de chocolate',
  'Já caí de um cavalo', 'Sei tocar berrante', 'Já perdi um voo por causa de pastel', 'Tenho três irmãos', 'Já cantei em um casamento', 'Nunca vi o mar', 'Já quebrei o braço duas vezes',
  'Falo dormindo', 'Já conheci um cantor famoso', 'Coleciono chaveiros', 'Já comi pimenta por aposta', 'Nunca assisti Titanic', 'Já fui goleiro do time da escola', 'Tenho alergia a camarão', 'Já fiquei preso em um elevador'];

// Nome, Lugar, Bicho, Comida, Objeto, Profissão, Cantor ou dupla, Música sertaneja
const STOP = {
  A: ['Amanda', 'Aracaju', 'Anta', 'Arroz', 'Abajur', 'Advogado', 'Ana Castela', 'Ai Se Eu Te Pego'], B: ['Bruno', 'Bahia', 'Baleia', 'Bolo', 'Balde', 'Bombeiro', 'Bruno & Marrone', 'Boate Azul'],
  C: ['Carlos', 'Curitiba', 'Cavalo', 'Coxinha', 'Cadeira', 'Cozinheiro', 'Chitãozinho & Xororó', 'Cuida Bem Dela'], D: ['Daniela', 'Diadema', 'Dromedário', 'Doce de leite', 'Dado', 'Dentista', 'Daniel', 'Dormi na Praça'],
  E: ['Eduardo', 'Espanha', 'Elefante', 'Empada', 'Espelho', 'Eletricista', 'Eduardo Costa', 'Evidências'], F: ['Fernanda', 'Fortaleza', 'Foca', 'Feijoada', 'Faca', 'Farmacêutico', 'Fernando & Sorocaba', 'Fio de Cabelo'],
  G: ['Gabriel', 'Goiânia', 'Gato', 'Goiabada', 'Garrafa', 'Garçom', 'Gusttavo Lima', 'Galopeira'], L: ['Lucas', 'Londrina', 'Leão', 'Lasanha', 'Lanterna', 'Leiteiro', 'Leonardo', 'Leão'],
  M: ['Mariana', 'Manaus', 'Macaco', 'Macarrão', 'Martelo', 'Médico', 'Marília Mendonça', 'Menino da Porteira'], P: ['Paulo', 'Paraná', 'Pato', 'Pamonha', 'Panela', 'Professor', 'Paula Fernandes', 'Pense em Mim'],
  R: ['Renata', 'Recife', 'Rato', 'Rapadura', 'Relógio', 'Repórter', 'Rick & Renner', 'Romaria'], S: ['Sandra', 'Salvador', 'Sapo', 'Sopa', 'Sofá', 'Soldador', 'Sérgio Reis', 'Supera'],
  T: ['Tiago', 'Tocantins', 'Tatu', 'Tapioca', 'Tesoura', 'Taxista', 'Trio Parada Dura', 'Telefone Mudo'], V: ['Vanessa', 'Vitória', 'Vaca', 'Vatapá', 'Vassoura', 'Veterinário', 'Victor & Leo', 'Vida Boa'],
};

// Dicas do Impostor: três por palavra (ver PALAVRAS em festa.js)
const DICAS = Object.fromEntries(`Marília Mendonça:sofrência,rainha,Goiás|Gusttavo Lima:embaixador,fazenda,balada|Chitãozinho & Xororó:clássico,irmãos,karaokê|Ana Castela:boiadeira,jovem,chapéu|Luan Santana:romântico,meteoro,fãs|Leonardo:piada,irmão,pescaria|Jorge & Mateus:dupla,casal,estrada|Zezé Di Camargo & Luciano:filme,pai,amor|Bruno & Marrone:praça,bebida,violão|Michel Teló:sanfona,mundo,dança
Berrante:som,boiada,sopro|Porteira:entrada,madeira,menino|Trator:roda,lavoura,motor|Curral:gado,cerca,leite|Fogão a lenha:fumaça,avó,brasa|Chapéu:cabeça,sol,aba|Carro de boi:antigo,rangido,lento|Rede:descanso,balanço,varanda|Viola:cordas,moda,caipira|Espora:bota,metal,rodeio
Pamonha:milho,palha,carro de som|Churrasco:domingo,fogo,amigos|Feijoada:sábado,preto,pesada|Pão de queijo:Minas,café,forno|Coxinha:festa,frango,frita|Brigadeiro:aniversário,doce,colher|Pastel:feira,óleo,vento|Açaí:roxo,gelado,Pará|Galinhada:Goiás,panela,arroz|Cachorro-quente:rua,molho,lanche
Boi:pasto,chifre,pesado|Galinha:ovo,pena,quintal|Cavalo:corrida,sela,crina|Onça:pinta,mata,perigo|Jacaré:rio,dente,Pantanal|Papagaio:verde,fala,pirata|Capivara:lagoa,calma,parque|Tatu:casca,buraco,bola|Cachorro:amigo,osso,passeio|Cobra:rasteja,veneno,bote
Praia:areia,férias,sal|Rodeio:arena,peão,Barretos|Boteco:mesa,petisco,conversa|Igreja:sino,silêncio,domingo|Motel:casal,espelho,hora|Hospital:branco,espera,cuidado|Escola:recreio,caderno,sinal|Posto de gasolina:estrada,cheiro,parada|Shopping:vitrine,escada,passeio|Cemitério:flor,silêncio,saudade
Peão:arena,coragem,bota|Caminhoneiro:estrada,noite,carga|Professor:quadro,paciência,prova|Dentista:cadeira,medo,boca|Garçom:bandeja,gorjeta,pedido|Policial:farda,sirene,rua|Padre:batina,domingo,conselho|Cabeleireiro:tesoura,espelho,fofoca|Pedreiro:tijolo,sol,força|Motoboy:pressa,capacete,entrega
Celular:bateria,bolso,vício|Geladeira:cozinha,frio,ímã|Guarda-chuva:esquecido,água,cabo|Espelho:reflexo,parede,vaidade|Escova de dentes:manhã,banheiro,cerdas|Travesseiro:noite,macio,cabeça|Controle remoto:sofá,pilha,sumiço|Panela de pressão:barulho,feijão,medo|Tesoura:corte,papel,ponta|Mala:viagem,roupa,rodinha
Carnaval:fantasia,rua,fevereiro|Festa junina:fogueira,quadrilha,bandeirinha|Casamento:branco,choro,aliança|Aniversário:vela,idade,parabéns|Réveillon:contagem,branco,fogos|Formatura:beca,foto,diploma|Chá de bebê:fralda,brincadeira,barriga|Churrasco na laje:sol,vizinho,pagode|Show:palco,luz,multidão|Karaokê:microfone,vergonha,desafinado`
  .split(/[|\n]/).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1).trim().split(',')]; }));

const BRAIN = {
  vinteUm: (g, p) => (g.hands[p].done ? null : { do: g.hands[p].total < 16 || (g.hands[p].total === 16 && luck(.4)) ? 'hit' : 'stand' }),
  poquer(g, p) {
    if (g.turn !== p) return null;
    const [a, b] = g.hole[p], l = g.limits;
    let force = (a.r + b.r) / 40 + (a.r === b.r ? .35 : 0) + (a.s === b.s ? .06 : 0);
    if (g.board.length) {
      const mine = best([a, b, ...g.board]).cat, table = g.board.length === 5 ? best(g.board).cat : 0;
      force = [.22, .5, .72, .82, .9, .92, .96, .99, 1][mine] - (table === mine ? .25 : 0);
    }
    if (luck(.08)) force += .35; // blefe
    if (l.max && force > .68 && luck(.55)) return { do: 'raise', by: Math.max(l.min, Math.min(l.max, l.min * (1 + randomInt(4)))) };
    return { do: !l.call || force > .3 + Math.min(.4, l.call / 500) ? 'call' : 'fold' };
  },
  duelo(g, p) {
    if (g.phase !== 'pick' || g.mine || !g.lives[p]) return null;
    const hide = any(range(g.spots).filter((s) => s !== g.ban));
    return { do: 'pick', hide, aim: any(range(g.spots).filter((s) => s !== hide)) };
  },
  dados(g, p) {
    if (g.turn !== p) return null;
    const mine = g.dice[p], have = (f) => mine.filter((d) => d === f || d === 1).length;
    const guess = (f) => have(f) + (g.total - mine.length) / 3; // quantos deve haver na mesa
    if (g.bid && (g.bid.q >= g.total || g.bid.q > guess(g.bid.f) + .8 + Math.random())) return { do: 'doubt' };
    const options = [2, 3, 4, 5, 6].map((f) => ({ f, q: !g.bid ? Math.max(1, Math.floor(guess(f)) - 1) : f > g.bid.f ? g.bid.q : g.bid.q + 1 })).filter((o) => o.q <= g.total);
    const o = shuffle(options).sort((x, y) => (guess(y.f) - y.q) - (guess(x.f) - x.q))[0];
    return { do: 'bid', q: o.q, f: o.f };
  },
  roleta(g, p) {
    if (g.phase !== 'bet' || g.ready[p]) return null;
    return g.total || luck(.1) ? { do: 'ready' } : { do: 'bet', on: any(['red', 'black', 'even', 'odd', 'd1', 'd2', 'd3', String(randomInt(37))]), amount: any([10, 10, 25]) };
  },
  cidade(g, p) {
    if (!g.alive[p]) return null;
    const others = range(g.alive.length).filter((q) => g.alive[q] && q !== p);
    if (g.phase === 'night') {
      if (g.did !== null) return null;
      if (g.role === 'cidadao') return { do: 'night', o: -1 };
      if (g.role === 'assassino') return { do: 'night', o: g.mates.find((m) => m.o !== null)?.o ?? any(others.filter((q) => g.roles[q] !== 'assassino')) };
      if (g.role === 'anjo') return { do: 'night', o: any([...others, p].filter((q) => q !== g.lastSave)) };
      const fresh = others.filter((q) => !g.found.some((f) => f.p === q));
      return { do: 'night', o: any(fresh.length ? fresh : others) };
    }
    if (g.phase === 'talk') return g.ready[p] ? null : { do: 'ready' };
    if (g.phase !== 'vote' || g.vote !== null) return null;
    const bad = g.found.find((f) => f.bad && g.alive[f.p]);
    if (bad) return { do: 'vote', o: bad.p };
    const open = others.filter((q) => g.roles[q] !== 'assassino' && !g.found.some((f) => f.p === q));
    return { do: 'vote', o: !open.length || luck(.15) ? -1 : any(open) };
  },
  verdades(g, p) {
    if (g.phase === 'write') return g.sent[p] ? null : { do: 'send', f: shuffle(FRASES).slice(0, 4), lie: randomInt(4) };
    return g.phase === 'vote' && g.cur !== p && g.mine === null ? { do: 'vote', o: randomInt(4) } : null;
  },
  impostor(g, p) {
    const words = Object.keys(DICAS), said = g.hints.flat();
    if (g.turn === p) {
      const pool = g.word ? DICAS[g.word] : words.flatMap((w) => DICAS[w]);
      const free = pool.filter((h) => !said.includes(h));
      return { do: 'hint', text: any(free.length ? free : pool) };
    }
    if (g.phase === 'vote' && g.vote === null) return { do: 'vote', o: any(range(g.hints.length).filter((q) => q !== p)) };
    if (g.phase === 'guess' && g.amFake) {
      const fit = (w) => (DICAS[w] || []).filter((h) => said.includes(h)).length;
      return { do: 'guess', word: shuffle(g.options).sort((a, b) => fit(b) - fit(a))[0] };
    }
    return null;
  },
  stop(g, p, mem) {
    if (g.phase === 'review') return g.ready[p] ? null : { do: 'ready' };
    if (mem.stop === g.round + g.letter) return null;
    return { do: 'draft', f: STOP[g.letter].map((w) => (luck(.75) ? w : '')), then: () => { mem.stop = g.round + g.letter; } };
  },
  provavel: (g) => (g.phase === 'vote' && g.vote === null ? { do: 'vote', o: randomInt(g.voted.length) } : null),
  musica: (g) => (g.phase === 'play' && g.mine === null ? { do: 'answer', o: randomInt(g.options.length) } : null),
};
BRAIN.cantor = BRAIN.musica;
BRAIN.blefe = require('./blefe').bot;
BRAIN.botao = require('./botao').bot;
BRAIN.sinuca = require('./sinuca').bot;
BRAIN.quiz = require('./quiz').bot;
BRAIN.desenho = require('./desenho').bot;
BRAIN.cobras = require('./cobras').bot;
Object.assign(BRAIN, require('./banca').BRAIN);
// tempo de "pensar", em ms: [mínimo, máximo]
const THINK = { quiz: [4000, 13000], desenho: [500, 900], cobras: [0, 1], botao: [1200, 2600], sinuca: [1500, 3200], blefe: [1800, 4500], musica: [4000, 14000], cantor: [4000, 14000], poquer: [900, 2200], dados: [1200, 2800], vinteUm: [700, 1800], cidade: [2500, 7000], impostor: [2000, 4500], stop: [4000, 9000], verdades: [2500, 7000] };

Object.assign(THINK, require('./banca').THINK);

module.exports = { NAMES, BRAIN, THINK, DICAS, STOP };
