// Quiz de adivinhar: bandeiras, capitais, Marvel, DC, filmes por emoji, craques e personagens.
// Para pôr mais perguntas, é só acrescentar linhas nas listas abaixo.
// Bandeiras vêm do flagcdn.com e heróis do superhero-api (precisa de internet no PC do servidor).
const { randomUUID } = require('crypto');
const { no, shuffle, range } = require('./games');
const { finishByPoints } = require('./musica');

const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(o|a|os|as|the) (?=.)/, '');
const linhas = (s) => s.trim().split('\n').map((l) => l.trim()).filter(Boolean);

// código:nome|outros nomes aceitos:capital
const PAISES = linhas(`
br:Brasil:Brasília
ar:Argentina:Buenos Aires
uy:Uruguai:Montevidéu
py:Paraguai:Assunção
cl:Chile:Santiago
pe:Peru:Lima
co:Colômbia:Bogotá
ve:Venezuela:Caracas
ec:Equador:Quito
bo:Bolívia:
us:Estados Unidos|EUA|USA|Estados Unidos da América:Washington
ca:Canadá:Ottawa
mx:México:Cidade do México
cu:Cuba:Havana
jm:Jamaica:Kingston
ht:Haiti:Porto Príncipe
do:República Dominicana:Santo Domingo
pa:Panamá:Cidade do Panamá
cr:Costa Rica:San José
gt:Guatemala:Cidade da Guatemala
pt:Portugal:Lisboa
es:Espanha:Madri
fr:França:Paris
it:Itália:Roma
de:Alemanha:Berlim
gb:Reino Unido|Inglaterra|Grã-Bretanha:Londres
ie:Irlanda:Dublin
nl:Holanda|Países Baixos:Amsterdã
be:Bélgica:Bruxelas
ch:Suíça:Berna
at:Áustria:Viena
se:Suécia:Estocolmo
no:Noruega:Oslo
dk:Dinamarca:Copenhague
fi:Finlândia:Helsinque
is:Islândia:Reykjavik
pl:Polônia:Varsóvia
cz:República Tcheca|Tchéquia|República Checa:Praga
sk:Eslováquia:Bratislava
si:Eslovênia:Liubliana
hr:Croácia:Zagreb
rs:Sérvia:Belgrado
hu:Hungria:Budapeste
ro:Romênia:Bucareste
bg:Bulgária:Sófia
gr:Grécia:Atenas
tr:Turquia:Ancara
ua:Ucrânia:Kiev
ru:Rússia:Moscou
va:Vaticano:
al:Albânia:Tirana
cn:China:Pequim
jp:Japão:Tóquio
kr:Coreia do Sul:Seul
kp:Coreia do Norte:Pyongyang
in:Índia:Nova Délhi
pk:Paquistão:Islamabad
af:Afeganistão:Cabul
ir:Irã:Teerã
iq:Iraque:Bagdá
il:Israel:
sa:Arábia Saudita:Riade
ae:Emirados Árabes Unidos|Emirados Árabes|Emirados:Abu Dhabi
qa:Catar|Qatar:Doha
lb:Líbano:Beirute
sy:Síria:Damasco
np:Nepal:Catmandu
th:Tailândia:Bangkok
vn:Vietnã:Hanói
ph:Filipinas:Manila
my:Malásia:Kuala Lumpur
mn:Mongólia:Ulan Bator
kz:Cazaquistão:Astana
eg:Egito:Cairo
ma:Marrocos:Rabat
dz:Argélia:Argel
tn:Tunísia:Túnis
ng:Nigéria:Abuja
gh:Gana:Acra
sn:Senegal:Dacar
cm:Camarões:Iaundé
ci:Costa do Marfim:
za:África do Sul:
ao:Angola:Luanda
mz:Moçambique:Maputo
ke:Quênia:Nairóbi
et:Etiópia:Adis Abeba
cv:Cabo Verde:Praia
au:Austrália:Camberra
nz:Nova Zelândia:Wellington
`).map((l) => { const [cod, nomes, capital] = l.split(':'); return { cod, nomes: nomes.split('|'), capital }; });

// arquivo da imagem:nome|outros nomes aceitos
const herois = (s) => linhas(s).map((l) => { const i = l.indexOf(':'); return { img: `https://cdn.jsdelivr.net/gh/akabab/superhero-api@0.3.0/api/images/md/${l.slice(0, i)}.jpg`, nomes: l.slice(i + 1).split('|') }; });
const MARVEL = herois(`
346-iron-man:Homem de Ferro|Iron Man|Tony Stark
149-captain-america:Capitão América|Captain America|Steve Rogers
332-hulk:Hulk|Bruce Banner
620-spider-man:Homem-Aranha|Spider-Man|Peter Parker
107-black-widow:Viúva Negra|Black Widow|Natasha Romanoff
106-black-panther:Pantera Negra|Black Panther|T'Challa
226-doctor-strange:Doutor Estranho|Doctor Strange|Dr Estranho|Stephen Strange
717-wolverine:Wolverine|Logan
579-scarlet-witch:Feiticeira Escarlate|Scarlet Witch|Wanda|Wanda Maximoff
655-thanos:Thanos
414-loki:Loki
303-groot:Groot
566-rocket-raccoon:Rocket Raccoon|Rocket|Rocky Raccoon
630-star-lord:Senhor das Estrelas|Star-Lord|Peter Quill
275-gamora:Gamora
234-drax-the-destroyer:Drax|Drax o Destruidor
487-nebula:Nebulosa|Nebula
280-ghost-rider:Motoqueiro Fantasma|Ghost Rider
423-magneto:Magneto
527-professor-x:Professor Xavier|Professor X|Charles Xavier
480-mystique:Mística|Mystique
638-storm:Tempestade|Storm|Ororo
196-cyclops:Ciclope|Cyclops
567-rogue:Vampira|Rogue
274-gambit:Gambit
75-beast:Fera|Beast
490-nightcrawler:Noturno|Nightcrawler
339-iceman:Homem de Gelo|Iceman
536-quicksilver:Mercúrio|Quicksilver
201-daredevil:Demolidor|Daredevil|Matt Murdock
530-punisher:Justiceiro|Punisher|Frank Castle
112-blade:Blade
333-human-torch:Tocha Humana|Human Torch
658-thing:Coisa|The Thing
344-invisible-woman:Mulher Invisível|Invisible Woman
598-silver-surfer:Surfista Prateado|Silver Surfer
222-doctor-doom:Doutor Destino|Doctor Doom|Dr Destino
225-doctor-octopus:Doutor Octopus|Doctor Octopus|Doc Ock|Dr Octopus
299-green-goblin:Duende Verde|Green Goblin
688-venom-ii:Venom
162-carnage:Carnificina|Carnage
680-ultron:Ultron
489-nick-fury:Nick Fury
714-winter-soldier:Soldado Invernal|Winter Soldier|Bucky|Bucky Barnes
703-war-machine:Máquina de Combate|War Machine
251-falcon:Falcão|Falcon
708-wasp:Vespa|Wasp
31-ant-man-ii:Homem-Formiga|Ant-Man
550-red-skull:Caveira Vermelha|Red Skull
321-hela:Hela
470-moon-knight:Cavaleiro da Lua|Moon Knight
589-she-hulk:Mulher-Hulk|She-Hulk
391-kingpin:Rei do Crime|Kingpin
273-galactus:Galactus
498-odin:Odin
99-black-cat:Gata Negra|Black Cat
`);
const DC = herois(`
70-batman:Batman|Bruce Wayne
720-wonder-woman:Mulher-Maravilha|Wonder Woman|Diana
38-aquaman:Aquaman
263-flash:Flash|The Flash
194-cyborg:Ciborgue|Cyborg
370-joker:Coringa|Joker
309-harley-quinn:Arlequina|Harley Quinn
165-catwoman:Mulher-Gato|Catwoman
514-penguin:Pinguim|Penguin
558-riddler:Charada|Riddler
678-two-face:Duas-Caras|Two-Face|Harvey Dent
60-bane:Bane
522-poison-ivy:Hera Venenosa|Poison Ivy
298-green-arrow:Arqueiro Verde|Green Arrow
306-hal-jordan:Lanterna Verde|Green Lantern|Hal Jordan
643-supergirl:Supergirl|Super Moça
405-lex-luthor:Lex Luthor|Luthor
204-darkseid:Darkseid
230-doomsday:Apocalypse|Doomsday|Apocalipse
95-black-adam:Adão Negro|Black Adam
76-beast-boy:Mutano|Beast Boy
542-raven:Ravena|Raven
632-starfire:Estelar|Starfire
216-deathstroke:Exterminador|Deathstroke|Slade
214-deadshot:Pistoleiro|Deadshot
367-john-constantine:Constantine|John Constantine
432-martian-manhunter:Caçador de Marte|Ajax|Martian Manhunter
315-hawkgirl:Mulher-Gavião|Hawkgirl
730-zatanna:Zatanna
386-killer-croc:Crocodilo|Killer Croc
457-mister-freeze:Senhor Frio|Mr Freeze|Mister Freeze|Sr Frio
565-robin-vi:Robin
17-alfred-pennyworth:Alfred|Alfred Pennyworth
569-rorschach:Rorschach
`);

const EMOJI = linhas(`
🦁👑:O Rei Leão|Rei Leão
🚢🧊💔:Titanic
🦈🏖️😱:Tubarão
👻🚫🔫:Os Caça-Fantasmas|Caça-Fantasmas
🐠🔎🌊:Procurando Nemo|Nemo
🐀👨‍🍳🍲:Ratatouille
🎈🏠👴:Up|Up Altas Aventuras
❄️👸⛄:Frozen
🦖🏞️🚙:Jurassic Park|Parque dos Dinossauros
💍🌋🧙:O Senhor dos Anéis|Senhor dos Anéis
⚡👓🧙:Harry Potter
🤖❤️🌱:WALL-E|Wall e
🏴‍☠️🚢💀:Piratas do Caribe
🚗💨👨‍👩‍👧‍👦:Velozes e Furiosos
🦇🌃🃏:Batman|O Cavaleiro das Trevas|Cavaleiro das Trevas
🏠👦🎄:Esqueceram de Mim
🐼🥋🍜:Kung Fu Panda
👽🚲🌕:E.T.|ET o Extraterrestre|ET
🧸🤠🚀:Toy Story
👹🧅👸:Shrek
🍫🏭🎩:A Fantástica Fábrica de Chocolate|Fantástica Fábrica de Chocolate
🚗⏰⚡:De Volta para o Futuro
🕷️👦🏙️:Homem-Aranha
🐒🏙️✈️:King Kong
🥊🇺🇸🏆:Rocky|Rocky Balboa
🌪️👠🦁:O Mágico de Oz|Mágico de Oz
💊🕶️💻:Matrix
🎭💣🗳️:V de Vingança
👗👠😈:O Diabo Veste Prada|Diabo Veste Prada
🧜‍♀️🌊🦀:A Pequena Sereia|Pequena Sereia
🐘👂🎪:Dumbo
🥀👹👸:A Bela e a Fera|Bela e a Fera
🧞🏺🐒:Aladdin
🍎👸7️⃣:Branca de Neve|Branca de Neve e os Sete Anões
😀😭😡🧠:Divertida Mente
🚀🌽⏳:Interestelar
🔵👽🏹🌳:Avatar
🤡🎈👦:It|It a Coisa
🐧🚢🦒🦁:Madagascar
🧊🦣🐿️🌰:A Era do Gelo|Era do Gelo
`).map((l) => { const i = l.lastIndexOf(':'); return { emoji: l.slice(0, i), nomes: l.slice(i + 1).split('|') }; });

// três dicas, da mais difícil para a mais fácil
const dicas = (s) => linhas(s).map((l) => { const i = l.indexOf(':'); return { nomes: l.slice(0, i).split('|'), dicas: l.slice(i + 1).split(';').map((x) => x.trim()) }; });
const CRAQUES = dicas(`
Pelé:Foi jogar nos Estados Unidos no fim da carreira;Ganhou três Copas do Mundo;É o Rei do futebol
Garrincha:Defendeu o Botafogo por muitos anos;Tinha as pernas tortas;Era o Anjo das Pernas Tortas
Ronaldo|Ronaldo Fenômeno|Fenômeno:Começou no Cruzeiro;Fez os dois gols da final de 2002;É chamado de Fenômeno
Ronaldinho Gaúcho|Ronaldinho:Começou no Grêmio;Encantou o Barcelona e foi campeão da Libertadores pelo Atlético Mineiro;Rei dos dribles e do sorrisão, conhecido como Bruxo
Romário:Jogou no PSV e no Barcelona;Foi o craque da Copa de 1994;Baixinho que virou senador
Neymar|Neymar Jr:Saiu do Santos para a Europa;Jogou no Barcelona e no PSG;Menino Ney
Zico:Jogou na Udinese, da Itália;Virou ídolo e técnico no Japão;Galinho de Quintino, maior ídolo do Flamengo
Kaká:Revelado no São Paulo;Brilhou no Milan;Foi o melhor do mundo em 2007
Rivaldo:Passou por Palmeiras e Barcelona;Era camisa 10 do Brasil em 2002;Canhoto, melhor do mundo em 1999
Roberto Carlos:Jogou no Palmeiras antes de ir para a Europa;Lateral-esquerdo do Real Madrid;Tem nome de cantor e um chute fortíssimo de falta
Cafu:Lateral-direito que jogou na Roma e no Milan;Disputou três finais de Copa seguidas;Foi o capitão que levantou a taça de 2002
Marta:Brilhou no futebol da Suécia;Nasceu em Dois Riachos, em Alagoas;Eleita seis vezes a melhor jogadora do mundo
Sócrates:Era formado em medicina;Capitão do Brasil na Copa de 1982;Doutor do Corinthians e do toque de calcanhar
Taffarel:Jogou na Itália e na Turquia;Defendeu pênalti na final de 1994;Sai que é sua!
Rogério Ceni:Virou técnico depois de parar;Goleiro que fez mais de 100 gols;Maior ídolo do São Paulo
Adriano|Adriano Imperador|Imperador:Revelado no Flamengo;Virou ídolo da Inter de Milão;É chamado de Imperador
Maradona|Diego Maradona:Virou ídolo na cidade de Nápoles;Fez um gol com a mão na Copa de 1986;Maior ídolo argentino antes de Messi
Messi|Lionel Messi:Saiu criança de Rosário para a Europa;Passou por Barcelona, PSG e Inter Miami;Campeão da Copa de 2022 pela Argentina
Cristiano Ronaldo|CR7:Nasceu na Ilha da Madeira;Jogou no Manchester United, no Real Madrid e na Juventus;Siiiiu!
Zidane|Zinedine Zidane:Francês que jogou na Juventus e no Real Madrid;Fez dois gols na final de 1998 contra o Brasil;Foi expulso em uma final por dar uma cabeçada
Mbappé|Kylian Mbappé:Campeão do mundo ainda adolescente;Fez três gols em uma final de Copa e perdeu;Atacante francês que trocou o PSG pelo Real Madrid
Vinicius Junior|Vini Jr|Vinicius Jr|Vini:Saiu do Flamengo muito jovem;Fez gol em final de Champions pelo Real Madrid;Ponta que comemora dançando
Gabigol|Gabriel Barbosa:Revelado no Santos;Fez os dois gols da virada na final da Libertadores de 2019;Hoje tem gol dele
Haaland|Erling Haaland:Jogou no Borussia Dortmund;Centroavante norueguês enorme;Artilheiro do Manchester City
Beckham|David Beckham:Meia inglês famoso pelas faltas;Jogou no Manchester United e no Real Madrid;Casado com uma Spice Girl
Buffon|Gianluigi Buffon:Foi campeão do mundo em 2006;Jogou décadas na Juventus;Goleiro italiano
Neuer|Manuel Neuer:Campeão do mundo em 2014;Joga com os pés e sai muito da área;Goleiro alemão do Bayern
Ibrahimović|Ibrahimovic|Ibra|Zlatan:É faixa preta de taekwondo;Sueco que passou por Milan, Barcelona e PSG;Fala de si mesmo como se fosse um deus
`);
const PERSONAGENS = dicas(`
Goku|Son Goku:Come sem parar;Veio de outro planeta quando era bebê;Solta o Kamehameha
Vegeta:É príncipe de um planeta que explodiu;Rival orgulhoso do herói;Baixinho saiyajin de Dragon Ball Z
Naruto|Naruto Uzumaki:Adora lámen;Tem uma raposa presa dentro dele;Ninja loiro que quer ser Hokage
Luffy|Monkey D Luffy:Usa chapéu de palha;Tem corpo de borracha;Quer ser o rei dos piratas
Pikachu:Tem bochechas vermelhas;Não gosta de ficar na pokébola;Rato amarelo que solta choque
Bob Esponja|Bob Esponja Calça Quadrada:Trabalha em uma lanchonete;Mora em um abacaxi;Seu melhor amigo é o Patrick
Patrick|Patrick Estrela:Mora embaixo de uma pedra;É rosa e não é muito esperto;Estrela-do-mar amiga do Bob Esponja
Homer Simpson|Homer:Trabalha em uma usina nuclear;Ama rosquinha e cerveja;D'oh!
Scooby-Doo|Scooby:Faz tudo por um biscoito;Viaja em uma van resolvendo mistério;Cachorro medroso amigo do Salsicha
Mônica:Usa vestido vermelho;Tem os dentes grandes;Bate nos meninos com um coelho azul
Cebolinha:Tem cinco fios de cabelo;Vive bolando planos infalíveis;Tloca o R pelo L
Cascão:Tem um porquinho de estimação;Foge da chuva;Nunca tomou banho
Magali:Usa vestido amarelo;Tem um gato chamado Mingau;Come uma melancia inteira
Chaves:Não tem família na vila;Adora sanduíche de presunto;Mora em um barril
Seu Madruga:Vive devendo o aluguel;Pai da Chiquinha;Deve 14 meses para o Senhor Barriga
Quico|Kiko:Usa roupa de marinheiro;Tem bochechas enormes;Filho da Dona Florinda
Chapolin|Chapolin Colorado:Tem uma marreta;Usa anteninhas de vinil;Não contavam com minha astúcia!
Shrek:Mora no pântano;Casou com uma princesa;Ogro verde
Elsa:Fugiu e fez um castelo na montanha;Tem uma irmã chamada Anna;Rainha que solta gelo pelas mãos
Simba:Cresceu longe de casa com dois amigos;O tio tomou o trono do pai dele;Filhote de leão que vira rei
Buzz Lightyear|Buzz:Achava que não era brinquedo;Tem asas e um laser no braço;Ao infinito e além!
Woody:Tem uma cobra na bota;Tem o nome do dono escrito no pé;Caubói de Toy Story
Mickey|Mickey Mouse:Tem um cachorro chamado Pluto;Usa short vermelho e luvas brancas;Rato mais famoso do mundo
Pernalonga:Vive fugindo de um caçador;Está sempre comendo cenoura;O que é que há, velhinho?
Pica-Pau:Tem uma risada inconfundível;Tem topete vermelho;Ave que vive fazendo buraco em árvore
Tom:Nunca consegue o que persegue;É cinza e apanha muito;Gato que corre atrás do Jerry
Mario|Super Mario:Tem um irmão chamado Luigi;Come cogumelo e fica grande;Encanador de boné vermelho
Sonic:Coleciona anéis;Odeia o Doutor Eggman;Ouriço azul muito rápido
Harry Potter:Morava embaixo da escada;Tem uma cicatriz na testa;Bruxo de Hogwarts
Darth Vader:Respira fazendo barulho;Usa capa e capacete pretos;Luke, eu sou seu pai
Yoda|Mestre Yoda:Tem mais de 800 anos;Fala com as palavras fora de ordem;Mestre jedi verde e baixinho
Jack Sparrow|Capitão Jack Sparrow:Tem uma bússola que não aponta para o norte;Comandou o Pérola Negra;Capitão de Piratas do Caribe
Popeye:Trabalha no mar;É apaixonado pela Olívia Palito;Fica forte comendo espinafre
Garfield:Odeia segunda-feira;Ama lasanha;Gato laranja e preguiçoso
`);

const bandeiras = PAISES.map((x) => ({ img: `https://flagcdn.com/w640/${x.cod}.png`, bandeira: true, nomes: x.nomes, ask: 'De que país é esta bandeira?' }));
const TEMAS = {
  paises: ['Países pela bandeira', bandeiras],
  capitais: ['Países pela capital', PAISES.filter((x) => x.capital).map((x) => ({ big: x.capital, nomes: x.nomes, ask: 'É a capital de qual país?' }))],
  marvel: ['Personagens da Marvel', MARVEL.map((x) => ({ ...x, ask: 'Que personagem da Marvel é este?' }))],
  dc: ['Personagens da DC', DC.map((x) => ({ ...x, ask: 'Que personagem da DC é este?' }))],
  emoji: ['Filmes por emoji', EMOJI.map((x) => ({ ...x, ask: 'Que filme é este?' }))],
  craques: ['Craques do futebol', CRAQUES.map((x) => ({ ...x, ask: 'Que craque é este?' }))],
  personagens: ['Desenhos, filmes e jogos', PERSONAGENS.map((x) => ({ ...x, ask: 'Que personagem é este?' }))],
};
for (const [, itens] of Object.values(TEMAS)) for (const x of itens) x.tema = itens;
const LISTS = { ...Object.fromEntries(Object.entries(TEMAS).map(([k, v]) => [k, v[0]])), tudo: 'Tudo misturado' };

function dist(a, b) {
  let row = range(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// 'sim', 'quase' ou 'nao'. Perdoa erro de digitação, menos se for o nome de outra resposta do tema (Áustria e Austrália).
function confere(texto, nomes, outros = []) {
  const g = plain(texto).replace(/ /g, '');
  if (!g) return 'nao';
  const certo = nomes.map((n) => plain(n).replace(/ /g, ''));
  if (certo.includes(g)) return 'sim';
  if (outros.some((n) => plain(n).replace(/ /g, '') === g)) return 'nao';
  let quase = false;
  for (const n of certo) {
    const d = dist(g, n), livre = n.length >= 9 ? 2 : n.length >= 5 ? 1 : 0;
    if (d <= livre) return 'sim';
    if (n.length >= 4 && d <= livre + 1) quase = true;
  }
  return quase ? 'quase' : 'nao';
}

const cache = new Map(), fotos = new Map(); // endereço de fora -> imagem; endereço aleatório -> imagem
async function baixa(url) {
  if (!cache.has(url)) {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error('Imagem ' + r.status);
    cache.set(url, { data: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'image/jpeg' });
  }
  const id = randomUUID();
  fotos.set(id, cache.get(url));
  return id;
}

const vistos = new Set(); // evita repetir na mesma noite
const segredo = new Map(); // só para os bots: pergunta -> resposta
function sorteia(tema, n) {
  if (tema !== 'tudo') { const l = shuffle(TEMAS[tema][1]); return [...l.filter((x) => !vistos.has(x)), ...l.filter((x) => vistos.has(x))].slice(0, n); }
  const filas = shuffle(Object.keys(TEMAS)).map((k) => sorteia(k, n)), out = [];
  for (let i = 0; out.length < n; i++) out.push(filas[i % filas.length][Math.floor(i / filas.length)]);
  return out;
}

function quiz(t) {
  const escreve = t.opts.cfg.modo === 0, total = t.opts.cfg.rounds, TEMPO = escreve ? 30_000 : 15_000;
  const pts = Array(t.n).fill(0), itens = sorteia(t.opts.list, total + 6);
  let phase = 'load', r = 0, q = null, proxima = null, id = '', picks = [], gain = [], began = 0, abertas = 0, letra = false;
  // prepara a próxima pergunta; as que não baixarem são puladas
  const prepara = async () => {
    while (itens.length) {
      const x = itens.shift();
      try {
        const foto = x.img ? await baixa(x.img) : null;
        const errados = shuffle(x.tema.filter((y) => y !== x)).slice(0, 3).map((y) => y.nomes[0]);
        const options = shuffle([x.nomes[0], ...errados]);
        return { x, foto, options, right: options.indexOf(x.nomes[0]) };
      } catch { /* tenta outra */ }
    }
    return null;
  };
  const falha = (e) => { console.error(e.message); if (t.alive()) { t.finish({ reason: 'Não consegui baixar as imagens. Confira a internet do PC que abriu a sala.' }); t.refresh(); } };
  const larga = () => { if (q?.foto) fotos.delete(q.foto); segredo.delete(id); };
  proxima = prepara();
  next().catch(falha);

  async function next() {
    if (r >= total) return fim();
    const nova = await proxima;
    larga();
    if (!t.alive()) { if (nova?.foto) fotos.delete(nova.foto); return; }
    if (!nova) return r ? fim() : falha(new Error('Nenhuma imagem disponível'));
    q = nova; vistos.add(q.x); id = randomUUID(); r++; phase = 'play'; began = Date.now(); abertas = 1; letra = false;
    segredo.set(id, q.x.nomes[0]);
    picks = Array(t.n).fill(null); gain = Array(t.n).fill(0);
    proxima = r < total ? prepara() : null;
    const eu = id, depois = (f, fn) => t.later(TEMPO * f, () => { if (id === eu && phase === 'play') fn(); });
    if (q.x.dicas) { depois(.25, () => { abertas = 2; }); depois(.5, () => { abertas = 3; }); }
    if (escreve) depois(.7, () => { letra = true; });
    t.timer(TEMPO, mostra, true);
    t.refresh();
  }
  function mostra() {
    phase = 'reveal';
    gain = picks.map((k) => (k && k.ok ? 100 + Math.round(100 * Math.max(0, 1 - k.ms / TEMPO)) : 0));
    gain.forEach((g, p) => { pts[p] += g; });
    t.timer(4500, () => { next().catch(falha); });
  }
  function fim() { larga(); finishByPoints(t, pts, 'pontos'); t.refresh(); }
  const check = () => { if (phase === 'play' && t.here().every((p) => picks[p])) mostra(); };
  const tempo = () => Date.now() - began;

  return {
    muted: (p) => phase === 'play' && p >= 0 && !!picks[p]?.ok, // quem acertou não conta no chat
    act(p, m) {
      if (phase !== 'play') no('Espere a próxima pergunta.');
      if (picks[p]) no('Você já respondeu.');
      if (escreve && m.do === 'chute') {
        const s = String(m.text ?? '').trim().slice(0, 60);
        if (!s) no('Escreva um nome.');
        const c = confere(s, q.x.nomes, q.x.tema.filter((y) => y !== q.x).flatMap((y) => y.nomes));
        if (c !== 'sim') no(c === 'quase' ? `Quase! “${s}” está perto.` : `Não é “${s}”.`);
        picks[p] = { ok: true, ms: tempo() };
      } else if (escreve && m.do === 'desisto') picks[p] = { ok: false, ms: 0 };
      else if (!escreve && m.do === 'answer') {
        if (!Number.isInteger(m.o) || !q.options[m.o]) no('Resposta inválida.');
        picks[p] = { ok: m.o === q.right, o: m.o, ms: tempo() };
      } else no('Jogada inválida.');
      check();
    },
    drop: check,
    view(p) {
      const x = q?.x, open = phase === 'reveal', mine = p >= 0 && phase !== 'load' ? picks[p] : null, nome = x?.nomes[0] || '';
      return {
        phase, id, list: LISTS[t.opts.list], escreve, round: r, rounds: total, pts,
        ask: x?.ask, big: x?.big || null, emoji: x?.emoji || null, foto: q?.foto || null, bandeira: !!x?.bandeira, borra: escreve && !x?.bandeira, tempo: TEMPO,
        dicas: x?.dicas ? x.dicas.slice(0, open ? 3 : abertas) : [],
        letra: letra && !open ? nome.split(' ').map((w) => [...w].map((c, i) => (i ? '_' : c)).join(' ')).join('   ') : null,
        options: q && !escreve ? q.options : [], mine: mine && { o: mine.o ?? null, ok: escreve ? mine.ok : null },
        picked: picks.map(Boolean), acertou: escreve ? picks.map((k) => !!k?.ok) : null,
        reveal: open ? { nome, right: q.right, gain } : null,
      };
    },
  };
}

// o bot decide uma vez por pergunta se sabe a resposta
function bot(g, p, mem) {
  if (g.phase !== 'play' || g.mine) return null;
  if (!g.escreve) return { do: 'answer', o: Math.random() < .45 ? g.options.indexOf(segredo.get(g.id)) : Math.floor(Math.random() * g.options.length) };
  if (mem.quiz?.id !== g.id) mem.quiz = { id: g.id, sabe: Math.random() < .5 };
  return mem.quiz.sabe ? { do: 'chute', text: segredo.get(g.id) } : { do: 'desisto' };
}

module.exports = {
  plain, confere, bot, TEMAS, foto: (id) => fotos.get(id),
  games: {
    quiz: { min: 1, lists: LISTS, make: quiz, config: [
      { key: 'modo', name: 'Resposta', start: 0, options: [[0, 'escrever o nome'], [1, 'quatro opções']] },
      { key: 'rounds', name: 'Perguntas', start: 10, options: [[5, '5 perguntas'], [10, '10 perguntas'], [20, '20 perguntas']] },
    ] },
  },
};
