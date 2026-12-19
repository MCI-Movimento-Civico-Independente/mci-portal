// Plenário do Absurdo: regras do jogo, sem banco e sem React. Cada jogada recebe o estado e devolve o
// estado novo (ou lança ErroDoJogo). O servidor guarda o estado inteiro; cada pessoa só recebe a
// própria visão (visaoDe), sem as mãos dos outros e sem saber quem jogou o quê antes da hora.

export const CARTAS_NA_MAO = 10;
export const MIN_JOGADORES = 3;
export const MAX_JOGADORES = 10;

export class ErroDoJogo extends Error {}

export type CartaDoBanco = { id: number; tipo: "pauta" | "resposta"; texto: string; lacunas: number };

export type Config = {
  pacotes: string[];
  pontosParaVencer: number;
  /** Tempo para responder; null = sem limite. */
  segundosPorRodada: number | null;
  maxJogadores: number;
};

export type Jogador = { id: string; nome: string; pontos: number; ativo: boolean };

export type Rodada = {
  numero: number;
  relator: string;
  pauta: number;
  /** Quem jogou → cartas na ordem das lacunas. */
  jogadas: Record<string, number[]>;
  /** Ordem embaralhada das jogadas na hora de julgar (ids dos autores). */
  ordem: string[] | null;
  /** Posições (em `ordem`) que o relator já virou. */
  reveladas: number[];
  vencedor: string | null;
  /** Fim do tempo para responder, em ms desde 1970. */
  prazo: number | null;
  /** Nome que o relator pôs no lugar do "(insira o nome...)" da pauta. */
  nome?: string | null;
};

export type Fase = "saguao" | "nomeando" | "respondendo" | "julgando" | "resultado" | "fim";

/** O trecho da pauta que pede um nome, como "(insira o nome de algum jogador)". */
const PEDE_NOME = /\([^()]*\b(?:insira|nome)\b[^()]*\)/gi;
export const MAX_NOME = 40;

export const pautaPedeNome = (texto: string) => new RegExp(PEDE_NOME.source, "i").test(texto);

/** Troca o pedido de nome da pauta pelo nome escolhido. */
export const comNome = (texto: string, nome: string) => texto.replace(PEDE_NOME, nome);

export type Estado = {
  fase: Fase;
  config: Config;
  anfitriao: string;
  jogadores: Jogador[];
  textos: Record<string, string>;
  lacunas: Record<string, number>;
  pilhaPautas: number[];
  pilhaRespostas: number[];
  descartePautas: number[];
  descarteRespostas: number[];
  maos: Record<string, number[]>;
  rodada: Rodada | null;
  ultimaRodada: number;
  campeao: string | null;
};

export type Rng = () => number;

function embaralhar<T>(lista: T[], rng: Rng): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const clonar = (e: Estado): Estado => structuredClone(e);
const ativos = (e: Estado) => e.jogadores.filter((j) => j.ativo);
const jogador = (e: Estado, id: string) => e.jogadores.find((j) => j.id === id);

export function criarEstado(config: Config, anfitriao: { id: string; nome: string }, cartas: CartaDoBanco[], rng: Rng = Math.random): Estado {
  const textos: Record<string, string> = {};
  const lacunas: Record<string, number> = {};
  const pautas: number[] = [];
  const respostas: number[] = [];
  for (const c of cartas) {
    textos[c.id] = c.texto;
    if (c.tipo === "pauta") {
      lacunas[c.id] = Math.max(1, c.lacunas);
      pautas.push(c.id);
    } else respostas.push(c.id);
  }
  return {
    fase: "saguao",
    config,
    anfitriao: anfitriao.id,
    jogadores: [{ id: anfitriao.id, nome: anfitriao.nome, pontos: 0, ativo: true }],
    textos,
    lacunas,
    pilhaPautas: embaralhar(pautas, rng),
    pilhaRespostas: embaralhar(respostas, rng),
    descartePautas: [],
    descarteRespostas: [],
    maos: {},
    rodada: null,
    ultimaRodada: 0,
    campeao: null,
  };
}

function comprarResposta(e: Estado, rng: Rng): number | null {
  if (!e.pilhaRespostas.length) {
    e.pilhaRespostas = embaralhar(e.descarteRespostas, rng);
    e.descarteRespostas = [];
  }
  return e.pilhaRespostas.pop() ?? null;
}

function completarMaos(e: Estado, rng: Rng) {
  for (const j of ativos(e)) {
    const mao = (e.maos[j.id] ??= []);
    while (mao.length < CARTAS_NA_MAO) {
      const c = comprarResposta(e, rng);
      if (c == null) break;
      mao.push(c);
    }
  }
}

function proximoRelator(e: Estado, depoisDe: string | null): string {
  const lista = e.jogadores;
  const inicio = depoisDe ? lista.findIndex((j) => j.id === depoisDe) : -1;
  for (let passo = 1; passo <= lista.length; passo++) {
    const j = lista[(inicio + passo + lista.length) % lista.length];
    if (j.ativo) return j.id;
  }
  throw new ErroDoJogo("Não há jogadores na sala.");
}

/** Devolve as cartas jogadas na rodada às mãos de quem jogou (rodada cancelada). */
function devolverJogadas(e: Estado) {
  if (!e.rodada) return;
  for (const [id, cartas] of Object.entries(e.rodada.jogadas)) {
    if (jogador(e, id)?.ativo) (e.maos[id] ??= []).push(...cartas);
    else e.descarteRespostas.push(...cartas);
  }
  e.rodada.jogadas = {};
}

function novaRodada(e: Estado, rng: Rng, agora: number) {
  const anterior = e.rodada;
  if (anterior) {
    e.descartePautas.push(anterior.pauta);
    for (const cartas of Object.values(anterior.jogadas)) e.descarteRespostas.push(...cartas);
  }
  if (!e.pilhaPautas.length) {
    e.pilhaPautas = embaralhar(e.descartePautas, rng);
    e.descartePautas = [];
  }
  const pauta = e.pilhaPautas.pop();
  if (pauta == null) throw new ErroDoJogo("Acabaram as pautas.");
  completarMaos(e, rng);
  e.ultimaRodada += 1;
  e.rodada = {
    numero: e.ultimaRodada,
    relator: proximoRelator(e, anterior?.relator ?? null),
    pauta,
    jogadas: {},
    ordem: null,
    reveladas: [],
    vencedor: null,
    prazo: null,
    nome: null,
  };
  // Pauta que pede um nome: antes de ela aparecer, o relator escolhe (ou digita) o nome.
  if (pautaPedeNome(e.textos[pauta] ?? "")) {
    e.fase = "nomeando";
    return;
  }
  comecarRespostas(e, agora);
}

function comecarRespostas(e: Estado, agora: number) {
  e.rodada!.prazo = e.config.segundosPorRodada ? agora + e.config.segundosPorRodada * 1000 : null;
  e.fase = "respondendo";
}

/** O relator põe um nome (de alguém da mesa ou qualquer outro) no lugar do "(insira o nome...)". */
export function nomear(estado: Estado, por: string, nome: string, agora = Date.now()): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (e.fase !== "nomeando" || !r) throw new ErroDoJogo("Não é hora de escolher um nome.");
  if (r.relator !== por) throw new ErroDoJogo("Quem escolhe o nome é o relator da rodada.");
  const limpo = nome.replace(/[\s()]+/g, " ").trim().slice(0, MAX_NOME);
  if (!limpo) throw new ErroDoJogo("Escreva um nome.");
  r.nome = limpo;
  comecarRespostas(e, agora);
  return e;
}

function irParaJulgamento(e: Estado, rng: Rng, agora: number) {
  const r = e.rodada!;
  const autores = Object.keys(r.jogadas);
  if (!autores.length) {
    novaRodada(e, rng, agora);
    return;
  }
  r.ordem = embaralhar(autores, rng);
  r.reveladas = [];
  r.prazo = null;
  e.fase = "julgando";
}

/** Todos os ativos (menos o relator) já jogaram? Então vai para o julgamento. */
function conferirSeTodosJogaram(e: Estado, rng: Rng, agora: number) {
  const r = e.rodada;
  if (e.fase !== "respondendo" || !r) return;
  const faltam = ativos(e).filter((j) => j.id !== r.relator && !r.jogadas[j.id]);
  if (!faltam.length) irParaJulgamento(e, rng, agora);
}

// ---------- Jogadas ----------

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
  } else e.jogadores.push({ id: pessoa.id, nome: pessoa.nome, pontos: 0, ativo: true });
  // Quem entra no meio da partida recebe a mão e joga já a partir desta rodada.
  if (e.fase !== "saguao" && e.fase !== "fim") completarMaos(e, rng);
  return e;
}

export function sair(estado: Estado, id: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  const e = clonar(estado);
  const j = jogador(e, id);
  if (!j?.ativo) return e;
  j.ativo = false;
  e.descarteRespostas.push(...(e.maos[id] ?? []));
  e.maos[id] = [];

  // Sem gente de verdade, a sala acaba (bots não jogam sozinhos).
  const pessoas = ativos(e).filter((p) => !ehBot(p.id));
  if (!pessoas.length) {
    for (const b of e.jogadores) b.ativo = false;
    e.fase = "fim";
    return e;
  }
  const restantes = ativos(e);
  if (e.anfitriao === id) e.anfitriao = pessoas[0].id;

  const r = e.rodada;
  if (e.fase === "nomeando" || e.fase === "respondendo" || e.fase === "julgando") {
    if (restantes.length < MIN_JOGADORES) {
      // Pouca gente: volta ao saguão, com os pontos guardados, até entrar mais alguém.
      devolverJogadas(e);
      if (r) e.descartePautas.push(r.pauta);
      e.rodada = null;
      e.fase = "saguao";
      return e;
    }
    if (r && r.relator === id) {
      // Sem relator não dá para julgar: a rodada recomeça com o próximo.
      devolverJogadas(e);
      novaRodada(e, rng, agora);
      return e;
    }
    if (r && r.jogadas[id]) {
      e.descarteRespostas.push(...r.jogadas[id]);
      delete r.jogadas[id];
      if (r.ordem) {
        r.ordem = r.ordem.filter((a) => a !== id);
        r.reveladas = [];
        if (!r.ordem.length) novaRodada(e, rng, agora);
      }
    }
    conferirSeTodosJogaram(e, rng, agora);
  }
  return e;
}

export function iniciar(estado: Estado, por: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  const e = clonar(estado);
  if (e.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode começar.");
  if (e.fase !== "saguao" && e.fase !== "fim") throw new ErroDoJogo("A partida já começou.");
  const n = ativos(e).length;
  if (n < MIN_JOGADORES) throw new ErroDoJogo(`Precisa de pelo menos ${MIN_JOGADORES} pessoas para começar.`);
  const respostasNoJogo = e.pilhaRespostas.length + e.descarteRespostas.length + Object.values(e.maos).reduce((s, m) => s + m.length, 0);
  if (respostasNoJogo < n * (CARTAS_NA_MAO + 2)) throw new ErroDoJogo("Poucas cartas para tanta gente. Escolha mais pacotes.");
  if (e.fase === "fim") {
    for (const j of e.jogadores) j.pontos = 0;
    e.campeao = null;
    // Partida nova: todas as cartas voltam ao baralho, que é embaralhado de novo, e cada um recebe mão nova.
    const respostas = [...e.pilhaRespostas, ...e.descarteRespostas, ...Object.values(e.maos).flat(), ...Object.values(e.rodada?.jogadas ?? {}).flat()];
    const pautas = [...e.pilhaPautas, ...e.descartePautas, ...(e.rodada ? [e.rodada.pauta] : [])];
    e.pilhaRespostas = embaralhar([...new Set(respostas)], rng);
    e.pilhaPautas = embaralhar([...new Set(pautas)], rng);
    e.descarteRespostas = [];
    e.descartePautas = [];
    e.maos = {};
    e.rodada = null;
  }
  novaRodada(e, rng, agora);
  return e;
}

export function jogar(estado: Estado, por: string, cartas: number[], rng: Rng = Math.random, agora = Date.now()): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (e.fase !== "respondendo" || !r) throw new ErroDoJogo("Não é hora de responder.");
  if (!jogador(e, por)?.ativo) throw new ErroDoJogo("Você não está na sala.");
  if (r.relator === por) throw new ErroDoJogo("Nesta rodada você é o relator: espere as respostas.");
  if (r.jogadas[por]) throw new ErroDoJogo("Você já respondeu. Recolha a carta para trocar.");
  const precisa = e.lacunas[r.pauta] ?? 1;
  if (cartas.length !== precisa || new Set(cartas).size !== cartas.length) throw new ErroDoJogo(`Esta pauta pede ${precisa} carta${precisa > 1 ? "s" : ""}.`);
  const mao = e.maos[por] ?? [];
  if (!cartas.every((c) => mao.includes(c))) throw new ErroDoJogo("Essa carta não está na sua mão.");
  e.maos[por] = mao.filter((c) => !cartas.includes(c));
  r.jogadas[por] = cartas;
  conferirSeTodosJogaram(e, rng, agora);
  return e;
}

export function recolher(estado: Estado, por: string): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (e.fase !== "respondendo" || !r?.jogadas[por]) throw new ErroDoJogo("Não há carta sua para recolher.");
  (e.maos[por] ??= []).push(...r.jogadas[por]);
  delete r.jogadas[por];
  return e;
}

export function revelar(estado: Estado, por: string, indice: number): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (e.fase !== "julgando" || !r?.ordem) throw new ErroDoJogo("Não é hora de virar as cartas.");
  if (r.relator !== por) throw new ErroDoJogo("Só o relator vira as cartas.");
  if (!Number.isInteger(indice) || indice < 0 || indice >= r.ordem.length) throw new ErroDoJogo("Resposta inválida.");
  if (!r.reveladas.includes(indice)) r.reveladas.push(indice);
  return e;
}

export function escolher(estado: Estado, por: string, indice: number): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (e.fase !== "julgando" || !r?.ordem) throw new ErroDoJogo("Não é hora de escolher.");
  if (r.relator !== por) throw new ErroDoJogo("Só o relator escolhe a vencedora.");
  if (!Number.isInteger(indice) || indice < 0 || indice >= r.ordem.length) throw new ErroDoJogo("Resposta inválida.");
  if (r.reveladas.length < r.ordem.length) throw new ErroDoJogo("Vire todas as respostas antes de escolher.");
  const autor = r.ordem[indice];
  r.vencedor = autor;
  const vencedor = jogador(e, autor);
  if (vencedor) vencedor.pontos += 1;
  if (vencedor && vencedor.pontos >= e.config.pontosParaVencer) {
    e.campeao = autor;
    e.fase = "fim";
  } else e.fase = "resultado";
  return e;
}

export function proximaRodada(estado: Estado, por: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  const e = clonar(estado);
  if (e.fase !== "resultado") throw new ErroDoJogo("A rodada ainda não acabou.");
  if (!jogador(e, por)?.ativo) throw new ErroDoJogo("Você não está na sala.");
  novaRodada(e, rng, agora);
  return e;
}

/**
 * Destrava a mesa: quem criou a sala pode a qualquer hora; os outros, só depois do prazo.
 * Respondendo: vai ao julgamento com quem já jogou. Julgando (relator sumiu): rodada nova, sem ponto.
 */
export function avancar(estado: Estado, por: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  const e = clonar(estado);
  const r = e.rodada;
  if (!r || (e.fase !== "nomeando" && e.fase !== "respondendo" && e.fase !== "julgando")) throw new ErroDoJogo("Nada para avançar agora.");
  const venceuPrazo = r.prazo != null && agora >= r.prazo;
  if (e.anfitriao !== por && !venceuPrazo) throw new ErroDoJogo("Só quem criou a sala pode pular a espera.");
  if (e.fase === "nomeando") return nomear(e, r.relator, nomeAoAcaso(e, rng), agora);
  if (e.fase === "respondendo") irParaJulgamento(e, rng, agora);
  else novaRodada(e, rng, agora);
  return e;
}

/** Um nome da mesa, ao acaso (menos o do relator), para quando o relator não escolhe. */
function nomeAoAcaso(e: Estado, rng: Rng) {
  const r = e.rodada!;
  const opcoes = ativos(e).filter((j) => j.id !== r.relator);
  const lista = opcoes.length ? opcoes : ativos(e);
  return lista[Math.floor(rng() * lista.length)]?.nome ?? "Fulano";
}

// ---------- O que cada pessoa vê ----------

export type CartaVisivel = { id: number; texto: string };
export type RespostaNaMesa = { indice: number; textos: string[] | null; autor: string | null; vencedora: boolean };

export type Visao = {
  fase: Fase;
  eu: string;
  anfitriao: string;
  config: Config;
  jogadores: (Jogador & { jogou: boolean; relator: boolean; bot: boolean })[];
  /** Os bots têm algo a fazer agora (a tela de quem criou a sala os faz jogar). */
  vezDosBots: boolean;
  rodada: null | {
    numero: number;
    relator: string;
    /** Texto vazio enquanto o relator escolhe o nome (só ele vê a pauta antes). */
    pauta: { texto: string; lacunas: number };
    prazo: number | null;
    respostas: RespostaNaMesa[];
  };
  mao: CartaVisivel[];
  minhaJogada: CartaVisivel[] | null;
  campeao: string | null;
};

export function visaoDe(e: Estado, eu: string): Visao {
  const r = e.rodada;
  const carta = (id: number): CartaVisivel => ({ id, texto: e.textos[id] ?? "?" });
  let respostas: RespostaNaMesa[] = [];
  if (r && e.fase === "respondendo") {
    respostas = Object.keys(r.jogadas).map((_, indice) => ({ indice, textos: null, autor: null, vencedora: false }));
  } else if (r?.ordem) {
    const aberto = e.fase === "resultado" || e.fase === "fim";
    respostas = r.ordem.map((autor, indice) => ({
      indice,
      textos: aberto || r.reveladas.includes(indice) ? (r.jogadas[autor] ?? []).map((c) => e.textos[c] ?? "?") : null,
      autor: aberto ? autor : null,
      vencedora: aberto && r.vencedor === autor,
    }));
  }
  const mostraRodada = r && e.fase !== "saguao";
  const textoDaPauta = () => {
    if (!r) return "";
    const texto = e.textos[r.pauta] ?? "";
    if (e.fase === "nomeando") return r.relator === eu ? texto : "";
    return r.nome ? comNome(texto, r.nome) : texto;
  };
  return {
    fase: e.fase,
    eu,
    anfitriao: e.anfitriao,
    config: e.config,
    vezDosBots: botsTemVez(e),
    jogadores: e.jogadores.map((j) => ({ ...j, bot: ehBot(j.id), jogou: !!(r && e.fase === "respondendo" && r.jogadas[j.id]), relator: !!(mostraRodada && r.relator === j.id) })),
    rodada: mostraRodada
      ? { numero: r.numero, relator: r.relator, pauta: { texto: textoDaPauta(), lacunas: e.lacunas[r.pauta] ?? 1 }, prazo: r.prazo, respostas }
      : null,
    mao: (e.maos[eu] ?? []).map(carta),
    minhaJogada: r && e.fase === "respondendo" && r.jogadas[eu] ? r.jogadas[eu].map(carta) : null,
    campeao: e.campeao,
  };
}

// ---------- Bots (para testar e completar a mesa) ----------

const PREFIXO_BOT = "bot-";
const NOMES_DE_BOT = ["Bot Carcará", "Bot Capivara", "Bot Tucano", "Bot Jabuti", "Bot Quero-quero", "Bot Tatu", "Bot Sabiá", "Bot Mico", "Bot Lobo-guará"];

export const ehBot = (id: string) => id.startsWith(PREFIXO_BOT);

/** Quem criou a sala põe um bot na mesa. Ele entra como qualquer jogador (com mão, se a partida já começou). */
export function adicionarBot(estado: Estado, por: string, rng: Rng = Math.random): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode chamar bots.");
  const n = NOMES_DE_BOT.findIndex((_, i) => !estado.jogadores.some((j) => j.id === `${PREFIXO_BOT}${i + 1}` && j.ativo));
  if (n < 0) throw new ErroDoJogo("Não há mais bots disponíveis.");
  return entrar(estado, { id: `${PREFIXO_BOT}${n + 1}`, nome: NOMES_DE_BOT[n] }, rng);
}

export function removerBot(estado: Estado, por: string, botId: string, rng: Rng = Math.random, agora = Date.now()): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode tirar bots.");
  if (!ehBot(botId)) throw new ErroDoJogo("Esse jogador não é um bot.");
  return sair(estado, botId, rng, agora);
}

/** Há algo para os bots fazerem agora? */
export function botsTemVez(e: Estado): boolean {
  const r = e.rodada;
  if (!r) return false;
  if (e.fase === "respondendo") return e.jogadores.some((j) => j.ativo && ehBot(j.id) && j.id !== r.relator && !r.jogadas[j.id]);
  if (e.fase === "julgando" || e.fase === "nomeando") return ehBot(r.relator);
  return false;
}

/**
 * Um passo dos bots, chamado com intervalo pela tela de quem criou a sala (para dar tempo de ver):
 * um bot responde, ou o bot relator vira a próxima carta, ou escolhe a vencedora (ao acaso).
 */
export function passoDosBots(estado: Estado, rng: Rng = Math.random, agora = Date.now()): Estado {
  const r = estado.rodada;
  if (!r || !botsTemVez(estado)) return estado;
  if (estado.fase === "respondendo") {
    const bot = estado.jogadores.find((j) => j.ativo && ehBot(j.id) && j.id !== r.relator && !r.jogadas[j.id])!;
    const mao = embaralhar(estado.maos[bot.id] ?? [], rng);
    const precisa = estado.lacunas[r.pauta] ?? 1;
    if (mao.length < precisa) return estado;
    return jogar(estado, bot.id, mao.slice(0, precisa), rng, agora);
  }
  if (estado.fase === "nomeando") return nomear(estado, r.relator, nomeAoAcaso(estado, rng), agora);
  const ordem = r.ordem ?? [];
  const falta = ordem.findIndex((_, i) => !r.reveladas.includes(i));
  if (falta >= 0) return revelar(estado, r.relator, falta);
  return escolher(estado, r.relator, Math.floor(rng() * ordem.length));
}
