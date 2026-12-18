// Motor do Stop: regras puras, sem banco e sem rede. O servidor guarda o Estado inteiro e cada
// pessoa recebe a própria Visao (visaoDe): enquanto a rodada corre, ninguém vê a folha dos outros.
//
// Rodada: sai uma letra; cada um preenche os temas com palavras que começam com ela. Quem
// preencher tudo pode gritar STOP. Depois, todos veem as respostas e marcam as que não valem.
// Resposta válida e única vale 10; repetida (igual à de outra pessoa) vale 5; vazia ou anulada, 0.

import { ErroDoJogo, ehBot } from "../plenario/motor";

export { ErroDoJogo, ehBot };

export const MIN_JOGADORES = 2;
export const MAX_JOGADORES = 10;
export const MAX_TEMAS = 12;
export const MIN_TEMAS = 3;
/** Depois do STOP (ou do fim do tempo), alguns segundos para as folhas chegarem ao servidor. */
export const SEGUNDOS_PARA_ENTREGAR = 4;
export const TAMANHO_DA_RESPOSTA = 40;

export const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
/** Letras difíceis: começam fora da partida, quem cria a sala decide. */
export const LETRAS_DIFICEIS = ["K", "Q", "W", "X", "Y", "Z"];

export const TEMAS_PADRAO = [
  "Nome",
  "Animal",
  "Cor",
  "Fruta",
  "Cidade, estado ou país",
  "Objeto",
  "Profissão",
  "Comida",
  "Marca",
  "Filme ou série",
  "Parte do corpo",
  "Esporte",
  "Bebida",
  "Instrumento musical",
  "Personagem",
  "Flor ou planta",
  "Verbo",
  "Adjetivo",
  "Desculpa para faltar à reunião",
  "Promessa de campanha",
];

export type Config = {
  maxJogadores: number;
  rodadas: number;
  segundosPorRodada: number;
  segundosDeVotacao: number;
  /** "fixos": os mesmos temas em toda rodada. "sorteio": a cada rodada, sorteia `quantosTemas` da lista. */
  modoDosTemas: "fixos" | "sorteio";
  temas: string[];
  quantosTemas: number;
  letras: string[];
};

export type Jogador = { id: string; nome: string; ativo: boolean; pontos: number };

export type Fase = "saguao" | "escrevendo" | "entregando" | "votacao" | "resultado" | "fim";

export type Rodada = {
  numero: number;
  letra: string;
  temas: string[];
  prazo: number;
  quemParou: string | null;
  /** Folha de cada pessoa (uma resposta por tema). */
  respostas: Record<string, string[]>;
  /** Quem anulou cada resposta: chave "tema:autor". */
  anuladas: Record<string, string[]>;
  prontos: string[];
  /** Na conferência, o tema que está sendo conferido agora (um de cada vez). */
  temaAtual: number;
  /** Pontos de cada pessoa em cada tema (só depois da votação). */
  pontos: Record<string, number[]> | null;
};

export type Estado = {
  jogo: "stop";
  config: Config;
  anfitriao: string;
  fase: Fase;
  jogadores: Jogador[];
  rodada: Rodada | null;
  letrasUsadas: string[];
  partida: number;
  campeao: string | null;
};

export type Rng = () => number;

const clonar = (e: Estado): Estado => structuredClone(e);
const jogador = (e: Estado, id: string) => e.jogadores.find((j) => j.id === id);
const ativos = (e: Estado) => e.jogadores.filter((j) => j.ativo);

/** Para comparar respostas: minúsculas, sem acento, sem espaço sobrando. */
export const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const comecaCom = (resposta: string, letra: string) => normalizar(resposta).startsWith(letra.toLowerCase());

const limparTema = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 40);

/** Confere e arruma a configuração vinda do formulário. */
export function validarConfig(c: Config): Config {
  const temas = [...new Set((Array.isArray(c.temas) ? c.temas : []).filter((t) => typeof t === "string").map(limparTema).filter(Boolean))].slice(0, 40);
  const letras = [...new Set((Array.isArray(c.letras) ? c.letras : []).map((l) => String(l).toUpperCase()).filter((l) => LETRAS.includes(l)))];
  const n = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || min));
  const modoDosTemas = c.modoDosTemas === "sorteio" ? "sorteio" : "fixos";
  if (modoDosTemas === "fixos" && (temas.length < MIN_TEMAS || temas.length > MAX_TEMAS)) throw new ErroDoJogo(`Escolha de ${MIN_TEMAS} a ${MAX_TEMAS} temas.`);
  const quantosTemas = n(c.quantosTemas, MIN_TEMAS, MAX_TEMAS);
  if (modoDosTemas === "sorteio" && temas.length < quantosTemas) throw new ErroDoJogo("Para sortear, a lista precisa ter pelo menos tantos temas quanto os sorteados por rodada.");
  const rodadas = n(c.rodadas, 1, 15);
  if (letras.length < rodadas) throw new ErroDoJogo("Sobraram poucas letras para o número de rodadas.");
  return {
    maxJogadores: n(c.maxJogadores, MIN_JOGADORES, MAX_JOGADORES),
    rodadas,
    segundosPorRodada: n(c.segundosPorRodada, 30, 300),
    segundosDeVotacao: n(c.segundosDeVotacao, 10, 120),
    modoDosTemas,
    temas,
    quantosTemas,
    letras,
  };
}

function embaralhar<T>(lista: T[], rng: Rng): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}

export function criarEstado(config: Config, anfitriao: { id: string; nome: string }): Estado {
  return {
    jogo: "stop",
    config: validarConfig(config),
    anfitriao: anfitriao.id,
    fase: "saguao",
    jogadores: [{ id: anfitriao.id, nome: anfitriao.nome, ativo: true, pontos: 0 }],
    rodada: null,
    letrasUsadas: [],
    partida: 0,
    campeao: null,
  };
}

export function entrar(estado: Estado, pessoa: { id: string; nome: string }, rng: Rng = Math.random): Estado {
  const e = clonar(estado);
  const ja = jogador(e, pessoa.id);
  if (ja?.ativo) {
    ja.nome = pessoa.nome;
    return e;
  }
  if (ativos(e).length >= e.config.maxJogadores) throw new ErroDoJogo("A sala está cheia.");
  if (ja) {
    ja.ativo = true;
    ja.nome = pessoa.nome;
  } else e.jogadores.push({ id: pessoa.id, nome: pessoa.nome, ativo: true, pontos: 0 });
  // Bot que entra no meio da rodada já preenche a folha.
  if (e.fase === "escrevendo" && e.rodada && ehBot(pessoa.id)) e.rodada.respostas[pessoa.id] = folhaDoBot(e.rodada, rng);
  return e;
}

export function sair(estado: Estado, id: string, agora = Date.now()): Estado {
  const e = clonar(estado);
  const j = jogador(e, id);
  if (!j?.ativo) return e;
  j.ativo = false;
  const pessoas = ativos(e).filter((p) => !ehBot(p.id));
  if (!pessoas.length) {
    for (const b of e.jogadores) b.ativo = false;
    e.fase = "fim";
    return e;
  }
  if (e.anfitriao === id) e.anfitriao = pessoas[0].id;
  if (e.fase === "votacao") conferirProntos(e, agora);
  return e;
}

function novaRodada(e: Estado, rng: Rng, agora: number) {
  const livres = e.config.letras.filter((l) => !e.letrasUsadas.includes(l));
  const letra = (livres.length ? embaralhar(livres, rng) : embaralhar(e.config.letras, rng))[0];
  e.letrasUsadas.push(letra);
  const temas = e.config.modoDosTemas === "sorteio" ? embaralhar(e.config.temas, rng).slice(0, e.config.quantosTemas) : e.config.temas;
  const r: Rodada = {
    numero: (e.rodada?.numero ?? 0) + 1,
    letra,
    temas,
    prazo: agora + e.config.segundosPorRodada * 1000,
    quemParou: null,
    respostas: {},
    anuladas: {},
    prontos: [],
    temaAtual: 0,
    pontos: null,
  };
  for (const j of ativos(e)) if (ehBot(j.id)) r.respostas[j.id] = folhaDoBot(r, rng);
  e.rodada = r;
  e.fase = "escrevendo";
}

export function iniciar(estado: Estado, por: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala começa a partida.");
  if (estado.fase !== "saguao" && estado.fase !== "fim") throw new ErroDoJogo("A partida já começou.");
  if (ativos(estado).length < MIN_JOGADORES) throw new ErroDoJogo(`Precisa de pelo menos ${MIN_JOGADORES} pessoas.`);
  const e = clonar(estado);
  for (const j of e.jogadores) j.pontos = 0;
  e.letrasUsadas = [];
  e.rodada = null;
  e.campeao = null;
  e.partida += 1;
  novaRodada(e, rng, agora);
  return e;
}

const limparFolha = (r: Rodada, respostas: unknown): string[] =>
  r.temas.map((_, i) => (Array.isArray(respostas) && typeof respostas[i] === "string" ? (respostas[i] as string).replace(/\s+/g, " ").trim().slice(0, TAMANHO_DA_RESPOSTA) : ""));

/** Guarda a folha de alguém (enquanto escreve, ou nos segundos de entrega depois do STOP). */
export function entregar(estado: Estado, por: string, respostas: unknown, agora = Date.now()): Estado {
  const r = estado.rodada;
  if (!r || (estado.fase !== "escrevendo" && estado.fase !== "entregando")) throw new ErroDoJogo("A rodada já fechou.");
  if (estado.fase === "entregando" && agora > r.prazo + 1500) throw new ErroDoJogo("A rodada já fechou.");
  const e = clonar(estado);
  e.rodada!.respostas[por] = limparFolha(r, respostas);
  return e;
}

/** STOP: quem preencheu tudo encerra a rodada para todos. */
export function parar(estado: Estado, por: string, respostas: unknown, agora = Date.now()): Estado {
  if (estado.fase !== "escrevendo" || !estado.rodada) throw new ErroDoJogo("A rodada já fechou.");
  const folha = limparFolha(estado.rodada, respostas);
  if (folha.some((f) => !f)) throw new ErroDoJogo("Preencha todos os temas para pedir STOP.");
  const e = entregar(estado, por, folha, agora);
  e.rodada!.quemParou = por;
  e.rodada!.prazo = agora + SEGUNDOS_PARA_ENTREGAR * 1000;
  e.fase = "entregando";
  return e;
}

/** Leva a partida adiante quando o tempo acaba (qualquer tela chama; o servidor confere o relógio). */
export function avancar(estado: Estado, agora = Date.now()): Estado {
  const r = estado.rodada;
  if (!r || agora < r.prazo) return estado;
  const e = clonar(estado);
  const rr = e.rodada!;
  if (e.fase === "escrevendo") {
    rr.prazo = agora + SEGUNDOS_PARA_ENTREGAR * 1000;
    e.fase = "entregando";
  } else if (e.fase === "entregando") {
    e.fase = "votacao";
    abrirTema(e, 0, agora);
  } else if (e.fase === "votacao") abrirTema(e, rr.temaAtual + 1, agora);
  return e;
}

/** A conferência anda tema por tema; depois do último, fecha a rodada. */
function abrirTema(e: Estado, tema: number, agora: number) {
  const r = e.rodada!;
  if (tema >= r.temas.length) return fecharVotacao(e);
  r.temaAtual = tema;
  r.prazo = agora + e.config.segundosDeVotacao * 1000;
  r.prontos = ativos(e).filter((j) => ehBot(j.id)).map((j) => j.id);
  conferirProntos(e, agora);
}

/** Anula (ou devolve) a resposta de outra pessoa num tema. */
export function anular(estado: Estado, por: string, tema: number, autor: string): Estado {
  const r = estado.rodada;
  if (estado.fase !== "votacao" || !r) throw new ErroDoJogo("Não é hora de votar.");
  if (autor === por) throw new ErroDoJogo("Você não vota nas suas próprias respostas.");
  if (tema !== r.temaAtual) throw new ErroDoJogo("Esse tema já foi conferido.");
  if (!r.respostas[autor]?.[tema]) throw new ErroDoJogo("Resposta não encontrada.");
  const e = clonar(estado);
  const chave = `${tema}:${autor}`;
  const lista = e.rodada!.anuladas[chave] ?? [];
  e.rodada!.anuladas[chave] = lista.includes(por) ? lista.filter((x) => x !== por) : [...lista, por];
  return e;
}

/** Terminei de conferir o tema da vez (`tema` evita contar um clique atrasado no tema seguinte). */
export function pronto(estado: Estado, por: string, tema: number, agora = Date.now()): Estado {
  if (estado.fase !== "votacao" || !estado.rodada || estado.rodada.temaAtual !== tema) return estado;
  const e = clonar(estado);
  if (!e.rodada!.prontos.includes(por)) e.rodada!.prontos.push(por);
  conferirProntos(e, agora);
  return e;
}

function conferirProntos(e: Estado, agora: number) {
  const r = e.rodada;
  if (e.fase !== "votacao" || !r) return;
  if (ativos(e).every((j) => r.prontos.includes(j.id))) abrirTema(e, r.temaAtual + 1, agora);
}

/** Uma resposta vale se começa com a letra e se metade ou mais dos outros não a anulou. */
export function respostaValida(e: { jogadores: { id: string; ativo: boolean }[] }, r: Rodada, tema: number, autor: string) {
  const texto = r.respostas[autor]?.[tema] ?? "";
  if (!texto || !comecaCom(texto, r.letra)) return false;
  const votantes = e.jogadores.filter((j) => j.ativo && j.id !== autor).length;
  const contra = (r.anuladas[`${tema}:${autor}`] ?? []).filter((id) => e.jogadores.some((j) => j.id === id && j.ativo)).length;
  return !(votantes > 0 && contra * 2 >= votantes && contra > 0);
}

function fecharVotacao(e: Estado) {
  const r = e.rodada!;
  const pontos: Record<string, number[]> = {};
  const autores = Object.keys(r.respostas);
  for (const a of autores) pontos[a] = r.temas.map(() => 0);
  r.temas.forEach((_, t) => {
    const validas = autores.filter((a) => respostaValida(e, r, t, a));
    const contagem = new Map<string, number>();
    for (const a of validas) contagem.set(normalizar(r.respostas[a][t]), (contagem.get(normalizar(r.respostas[a][t])) ?? 0) + 1);
    for (const a of validas) pontos[a][t] = contagem.get(normalizar(r.respostas[a][t]))! > 1 ? 5 : 10;
  });
  r.pontos = pontos;
  for (const j of e.jogadores) j.pontos += (pontos[j.id] ?? []).reduce((s, p) => s + p, 0);
  if (r.numero >= e.config.rodadas) {
    e.fase = "fim";
    const vivos = ativos(e).sort((a, b) => b.pontos - a.pontos);
    e.campeao = vivos[0] && vivos[0].pontos > (vivos[1]?.pontos ?? -1) ? vivos[0].id : null;
  } else e.fase = "resultado";
}

export function proximaRodada(estado: Estado, rng: Rng = Math.random, agora = Date.now()): Estado {
  if (estado.fase !== "resultado") return estado;
  const e = clonar(estado);
  novaRodada(e, rng, agora);
  return e;
}

// ---------- Visão ----------

export type Visao = {
  jogo: "stop";
  config: Config;
  anfitriao: string;
  fase: Fase;
  jogadores: (Jogador & { bot: boolean; entregou: boolean; pronto: boolean })[];
  rodada: {
    numero: number;
    letra: string;
    temas: string[];
    prazo: number;
    quemParou: string | null;
    temaAtual: number;
    /** Minha folha, como o servidor guardou. */
    minhaFolha: string[] | null;
    /** As folhas de todos (só na votação e depois). */
    folhas: Record<string, string[]> | null;
    /** Quem anulou o quê (só na votação e depois). */
    anuladas: Record<string, string[]>;
    pontos: Record<string, number[]> | null;
  } | null;
  partida: number;
  campeao: string | null;
};

export function visaoDe(e: Estado, eu: string): Visao {
  const r = e.rodada;
  const aberta = e.fase === "votacao" || e.fase === "resultado" || e.fase === "fim";
  return {
    jogo: "stop",
    config: e.config,
    anfitriao: e.anfitriao,
    fase: e.fase,
    jogadores: e.jogadores.map((j) => ({ ...j, bot: ehBot(j.id), entregou: !!r && j.id in r.respostas, pronto: !!r && r.prontos.includes(j.id) })),
    rodada: r
      ? {
          numero: r.numero,
          letra: r.letra,
          temas: r.temas,
          prazo: r.prazo,
          quemParou: r.quemParou,
          temaAtual: r.temaAtual,
          minhaFolha: r.respostas[eu] ?? null,
          folhas: aberta ? r.respostas : null,
          anuladas: aberta ? r.anuladas : {},
          pontos: r.pontos,
        }
      : null,
    partida: e.partida,
    campeao: e.campeao,
  };
}

// ---------- Bots ----------

const PREFIXO_BOT = "bot-";
const NOMES_DE_BOT = ["Bot Carcará", "Bot Capivara", "Bot Tucano", "Bot Jabuti", "Bot Quero-quero", "Bot Tatu", "Bot Sabiá", "Bot Mico", "Bot Lobo-guará"];

export function adicionarBot(estado: Estado, por: string, rng: Rng = Math.random): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode chamar bots.");
  const n = NOMES_DE_BOT.findIndex((_, i) => !estado.jogadores.some((j) => j.id === `${PREFIXO_BOT}${i + 1}` && j.ativo));
  if (n < 0) throw new ErroDoJogo("Não há mais bots disponíveis.");
  return entrar(estado, { id: `${PREFIXO_BOT}${n + 1}`, nome: NOMES_DE_BOT[n] }, rng);
}

export function removerBot(estado: Estado, por: string, botId: string, agora = Date.now()): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode tirar bots.");
  if (!ehBot(botId)) throw new ErroDoJogo("Esse jogador não é um bot.");
  return sair(estado, botId, agora);
}

/** Palavras que os bots conhecem, por tema. Tema que não está aqui o bot deixa em branco. */
const BANCO: Record<string, string> = {
  nome: "Ana Bruno Carla Diego Elisa Fabio Gabriela Heitor Isabela Joao Karina Lucas Mariana Nicolas Olivia Pedro Quiteria Rafael Sofia Tiago Ursula Vitor Wesley Xuxa Yasmin Zeca",
  animal: "Arara Boi Capivara Dromedario Elefante Foca Gato Hipopotamo Iguana Jabuti Koala Leao Macaco Naja Onca Pato Quati Rato Sapo Tatu Urso Vaca Wombat Xareu Yak Zebra",
  cor: "Amarelo Branco Cinza Dourado Esmeralda Fucsia Grena Indigo Jade Laranja Marrom Nude Ocre Preto Roxo Salmao Turquesa Uva Verde Vinho",
  fruta: "Abacaxi Banana Caju Damasco Embauba Figo Goiaba Ingá Jabuticaba Kiwi Laranja Manga Nectarina Oiti Pera Quiabo Romã Siriguela Tangerina Uva Umbu Valencia Xixá",
  "cidade estado ou pais": "Aracaju Belem Curitiba Dinamarca Equador Fortaleza Goiania Holanda Itália Japao Kenya Lisboa Manaus Natal Olinda Paraná Quixada Recife Salvador Teresina Uruguai Vitoria Washington Xangai York Zambia",
  objeto: "Agulha Bola Cadeira Dado Escova Faca Garfo Hidrante Isqueiro Jarra Kit Lapis Mesa Navalha Oculos Panela Quadro Regua Sofa Tesoura Urna Vassoura Xicara Ziper",
  profissao: "Advogado Bombeiro Cozinheiro Dentista Engenheiro Farmaceutico Garcom Historiador Influenciador Jornalista Laboratorista Medico Nutricionista Odontologo Professor Quimico Radialista Sapateiro Taxista Urologista Vendedor Zelador",
  comida: "Arroz Bolo Coxinha Dobradinha Empada Feijoada Galinhada Hamburguer Iogurte Jiló Kibe Lasanha Moqueca Nhoque Omelete Pastel Queijo Risoto Sushi Tapioca Uva Vatapa Xerem Zarzuela",
  marca: "Adidas Brahma Coca Dove Elma Fiat Garoto Havaianas Ipiranga Jeep Kibon Lacta Melitta Nestle Omo Pepsi Quaker Renault Sadia Tang Unilever Volkswagen Yakult Zara",
  esporte: "Atletismo Basquete Canoagem Dardo Esgrima Futebol Golfe Handebol Iatismo Judo Karate Luta Maratona Natacao Oriente Polo Remo Surfe Tenis Vôlei Xadrez",
  bebida: "Agua Batida Cafe Drink Espumante Guarana Hidromel Iced Jurubeba Kombucha Limonada Mate Nescau Ovomaltine Pinga Quentao Refrigerante Suco Tereré Vinho Whisky",
  "parte do corpo": "Antebraco Barriga Cabeca Dedo Estomago Figado Garganta Halux Intestino Joelho Lingua Mao Nariz Ombro Pescoco Queixo Rim Sobrancelha Tornozelo Unha Virilha",
};

function folhaDoBot(r: Rodada, rng: Rng): string[] {
  const l = r.letra.toLowerCase();
  return r.temas.map((tema) => {
    const palavras = (BANCO[normalizar(tema)] ?? "").split(" ").filter((p) => p && normalizar(p).startsWith(l));
    if (!palavras.length || rng() < 0.15) return "";
    return palavras[Math.floor(rng() * palavras.length)];
  });
}
