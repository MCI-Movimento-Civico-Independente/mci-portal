// Motor do Emenda Jabuti: regras puras, sem banco e sem rede. O servidor guarda o Estado inteiro
// (com os papéis secretos) e cada pessoa recebe só a própria Visao (visaoDe).
//
// Resumo: cinco projetos de lei. A cada projeto, quem preside propõe uma comissão, todos votam
// em aberto. Aprovada, a comissão vota o projeto em segredo (Aprovar ou Jabuti). Um jabuti
// derruba o projeto (no 4º projeto, com 7 pessoas ou mais, precisa de dois). Três aprovados:
// Mandatos Limpos vencem. Três derrubados, ou cinco comissões rejeitadas seguidas: Bancada Oculta.

import { ErroDoJogo, ehBot } from "../plenario/motor";

export { ErroDoJogo, ehBot };

export const MIN_JOGADORES = 5;
export const MAX_JOGADORES = 10;
export const REJEICOES_PARA_TRAVAR = 5;

export type Lado = "limpo" | "oculto";
export type Fase = "saguao" | "comissao" | "votacao" | "projeto" | "resultado" | "fim";

export type Jogador = { id: string; nome: string; ativo: boolean };

export type Config = { maxJogadores: number };

export type Votacao = { presidente: string; comissao: string[]; votos: Record<string, boolean>; aprovada: boolean };

export type ResultadoDoProjeto = { numero: number; titulo: string; comissao: string[]; jabutis: number; precisava: number; caiu: boolean };

export type Estado = {
  jogo: "jabuti";
  config: Config;
  anfitriao: string;
  fase: Fase;
  jogadores: Jogador[];
  /** Quem está na partida, na ordem da mesa (quem entra no meio só assiste). */
  ordem: string[];
  papeis: Record<string, Lado>;
  /** Índice em `ordem` de quem preside agora. */
  presidente: number;
  /** Projeto em votação, de 0 a 4. */
  projeto: number;
  titulos: string[];
  placar: ("ok" | "caiu")[];
  rejeicoes: number;
  comissao: string[];
  /** Voto aberto da comissão (fica escondido até o último votar). */
  votos: Record<string, boolean>;
  /** Voto secreto do projeto: true = aprovar, false = jabuti. Nunca sai do servidor. */
  votosSecretos: Record<string, boolean>;
  ultimaVotacao: Votacao | null;
  resultados: ResultadoDoProjeto[];
  vencedor: Lado | null;
  motivo: string | null;
  partida: number;
};

export type Rng = () => number;

const clonar = (e: Estado): Estado => structuredClone(e);
const jogador = (e: Estado, id: string) => e.jogadores.find((j) => j.id === id);
const ativos = (e: Estado) => e.jogadores.filter((j) => j.ativo);
const ativo = (e: Estado, id: string) => !!jogador(e, id)?.ativo;
/** Quem joga esta partida e continua na sala. */
const naPartida = (e: Estado) => e.ordem.filter((id) => ativo(e, id));

function embaralhar<T>(lista: T[], rng: Rng): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}

/** Quantos da Bancada Oculta, pelo número de pessoas. */
export function ocultosPara(n: number) {
  if (n <= 6) return 2;
  if (n <= 9) return 3;
  return 4;
}

/** Tamanho da comissão de cada projeto, pelo número de pessoas. */
export function tamanhosDaComissao(n: number): number[] {
  if (n <= 5) return [2, 3, 2, 3, 3];
  if (n === 6) return [2, 3, 4, 3, 4];
  if (n === 7) return [2, 3, 3, 4, 4];
  return [3, 4, 4, 5, 5];
}

/** Jabutis que derrubam o projeto (o 4º, com 7 pessoas ou mais, precisa de dois). */
export const jabutisParaCair = (n: number, projeto: number) => (projeto === 3 && n >= 7 ? 2 : 1);

/** Projetos de lei satíricos e genéricos (sem pessoas nem partidos reais). */
export const PROJETOS = [
  "PL da Pochete Oficial",
  "PL do Feriado da Segunda-Feira",
  "PL do Cafezinho Gratuito no Plenário",
  "PL da Fila Única do Pão de Queijo",
  "PL do Hino em Ritmo de Pagode",
  "PL da Soneca Pós-Almoço",
  "PL do Wi-Fi na Praça",
  "PL do Guarda-Chuva Comunitário",
  "PL do Dia Nacional do Pastel",
  "PL da Calçada sem Buraco",
  "PL do Banco de Praça com Encosto",
  "PL do Ônibus Pontual",
  "PL da Reunião que Podia Ser E-mail",
  "PL do Cachorro-Quente Patrimônio Cultural",
  "PL da Placa Legível",
  "PL do Formulário de Uma Página",
];

export function criarEstado(config: Config, anfitriao: { id: string; nome: string }): Estado {
  return {
    jogo: "jabuti",
    config,
    anfitriao: anfitriao.id,
    fase: "saguao",
    jogadores: [{ id: anfitriao.id, nome: anfitriao.nome, ativo: true }],
    ordem: [],
    papeis: {},
    presidente: 0,
    projeto: 0,
    titulos: [],
    placar: [],
    rejeicoes: 0,
    comissao: [],
    votos: {},
    votosSecretos: {},
    ultimaVotacao: null,
    resultados: [],
    vencedor: null,
    motivo: null,
    partida: 0,
  };
}

export function entrar(estado: Estado, pessoa: { id: string; nome: string }): Estado {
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
  } else e.jogadores.push({ id: pessoa.id, nome: pessoa.nome, ativo: true });
  // Quem entra no meio da partida assiste; quem já jogava e voltou retoma o mesmo papel.
  return e;
}

function encerrar(e: Estado, vencedor: Lado | null, motivo: string) {
  e.fase = "fim";
  e.vencedor = vencedor;
  e.motivo = motivo;
}

export function sair(estado: Estado, id: string): Estado {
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
  if (e.fase === "saguao" || e.fase === "fim" || !e.ordem.includes(id)) return e;

  // Sem gente suficiente, ou sem ninguém de um dos lados, a partida não se sustenta.
  const restantes = naPartida(e);
  const ocultos = restantes.filter((p) => e.papeis[p] === "oculto").length;
  if (restantes.length < 3 || ocultos === 0 || ocultos === restantes.length) {
    encerrar(e, null, "Gente demais saiu da sala e a sessão foi suspensa.");
    return e;
  }
  if (e.fase === "comissao" && e.ordem[e.presidente] === id) passarPresidencia(e);
  else if (e.fase === "votacao") conferirVotacao(e);
  else if (e.fase === "projeto") {
    if (e.comissao.includes(id) && !(id in e.votosSecretos)) e.votosSecretos[id] = true; // quem saiu não enfia jabuti
    conferirProjeto(e);
  }
  return e;
}

export function iniciar(estado: Estado, por: string, rng: Rng = Math.random): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala começa a partida.");
  if (estado.fase !== "saguao" && estado.fase !== "fim") throw new ErroDoJogo("A partida já começou.");
  const e = clonar(estado);
  const gente = ativos(e).map((j) => j.id);
  if (gente.length < MIN_JOGADORES) throw new ErroDoJogo(`Precisa de pelo menos ${MIN_JOGADORES} pessoas.`);
  e.ordem = gente;
  const ocultos = new Set(embaralhar(gente, rng).slice(0, ocultosPara(gente.length)));
  e.papeis = Object.fromEntries(gente.map((id) => [id, ocultos.has(id) ? "oculto" : "limpo"]));
  e.presidente = Math.floor(rng() * gente.length);
  e.projeto = 0;
  e.titulos = embaralhar(PROJETOS, rng).slice(0, 5);
  e.placar = [];
  e.rejeicoes = 0;
  e.comissao = [];
  e.votos = {};
  e.votosSecretos = {};
  e.ultimaVotacao = null;
  e.resultados = [];
  e.vencedor = null;
  e.motivo = null;
  e.partida += 1;
  e.fase = "comissao";
  return e;
}

/** Próximo na ordem da mesa que ainda está na sala. */
function passarPresidencia(e: Estado) {
  for (let i = 1; i <= e.ordem.length; i++) {
    const k = (e.presidente + i) % e.ordem.length;
    if (ativo(e, e.ordem[k])) {
      e.presidente = k;
      break;
    }
  }
  e.comissao = [];
  e.votos = {};
  e.fase = "comissao";
}

export const tamanhoDaComissao = (e: Estado) => tamanhosDaComissao(e.ordem.length)[e.projeto] ?? 3;

export function propor(estado: Estado, por: string, membros: string[]): Estado {
  if (estado.fase !== "comissao") throw new ErroDoJogo("Não é hora de montar comissão.");
  if (estado.ordem[estado.presidente] !== por) throw new ErroDoJogo("Só quem preside monta a comissão.");
  const e = clonar(estado);
  const unicos = [...new Set(membros)];
  if (unicos.length !== tamanhoDaComissao(e)) throw new ErroDoJogo(`A comissão precisa de ${tamanhoDaComissao(e)} pessoas.`);
  if (unicos.some((id) => !naPartida(e).includes(id))) throw new ErroDoJogo("Escolha só quem está jogando.");
  e.comissao = unicos;
  e.votos = {};
  e.fase = "votacao";
  return e;
}

export function votar(estado: Estado, por: string, aprovar: boolean): Estado {
  if (estado.fase !== "votacao") throw new ErroDoJogo("Não há votação aberta.");
  if (!estado.ordem.includes(por)) throw new ErroDoJogo("Você está só assistindo esta partida.");
  const e = clonar(estado);
  e.votos[por] = !!aprovar;
  conferirVotacao(e);
  return e;
}

function conferirVotacao(e: Estado) {
  const eleitores = naPartida(e);
  if (!eleitores.every((id) => id in e.votos)) return;
  const sim = eleitores.filter((id) => e.votos[id]).length;
  const aprovada = sim * 2 > eleitores.length;
  e.ultimaVotacao = {
    presidente: e.ordem[e.presidente],
    comissao: e.comissao,
    votos: Object.fromEntries(eleitores.map((id) => [id, e.votos[id]])),
    aprovada,
  };
  if (aprovada) {
    e.rejeicoes = 0;
    e.votosSecretos = {};
    e.fase = "projeto";
    return;
  }
  e.rejeicoes += 1;
  if (e.rejeicoes >= REJEICOES_PARA_TRAVAR) {
    encerrar(e, "oculto", "Cinco comissões rejeitadas seguidas: a pauta travou e a Bancada Oculta venceu.");
    return;
  }
  passarPresidencia(e);
}

export function votarProjeto(estado: Estado, por: string, aprovar: boolean): Estado {
  if (estado.fase !== "projeto") throw new ErroDoJogo("O projeto não está em votação.");
  if (!estado.comissao.includes(por)) throw new ErroDoJogo("Só a comissão vota o projeto.");
  if (!aprovar && estado.papeis[por] !== "oculto") throw new ErroDoJogo("Mandato Limpo só pode aprovar.");
  if (por in estado.votosSecretos) throw new ErroDoJogo("Você já votou.");
  const e = clonar(estado);
  e.votosSecretos[por] = !!aprovar;
  conferirProjeto(e);
  return e;
}

function conferirProjeto(e: Estado) {
  const membros = e.comissao.filter((id) => ativo(e, id) || id in e.votosSecretos);
  if (!membros.every((id) => id in e.votosSecretos)) return;
  const jabutis = membros.filter((id) => e.votosSecretos[id] === false).length;
  const precisava = jabutisParaCair(e.ordem.length, e.projeto);
  const caiu = jabutis >= precisava;
  e.placar.push(caiu ? "caiu" : "ok");
  e.resultados.push({ numero: e.projeto + 1, titulo: e.titulos[e.projeto] ?? `Projeto ${e.projeto + 1}`, comissao: e.comissao, jabutis, precisava, caiu });
  e.votosSecretos = {};
  const ok = e.placar.filter((p) => p === "ok").length;
  const caidos = e.placar.length - ok;
  if (ok >= 3) return encerrar(e, "limpo", "Três projetos aprovados: os Mandatos Limpos venceram.");
  if (caidos >= 3) return encerrar(e, "oculto", "Três projetos derrubados por jabutis: a Bancada Oculta venceu.");
  e.fase = "resultado";
}

/** Depois do resultado, o próximo projeto (puxado sozinho pela tela de quem criou a sala). */
export function proximoProjeto(estado: Estado, por: string): Estado {
  if (estado.fase !== "resultado") return estado;
  if (!ativo(estado, por)) throw new ErroDoJogo("Você não está nesta sala.");
  const e = clonar(estado);
  e.projeto += 1;
  e.ultimaVotacao = null;
  passarPresidencia(e);
  return e;
}

/** Quem criou a sala tira a vez de um presidente que sumiu (não conta como rejeição). */
export function pularPresidencia(estado: Estado, por: string): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode pular a vez.");
  if (estado.fase !== "comissao") return estado;
  const e = clonar(estado);
  passarPresidencia(e);
  return e;
}

// ---------- Visão de cada pessoa ----------

export type JogadorVisivel = Jogador & {
  bot: boolean;
  naPartida: boolean;
  presidente: boolean;
  naComissao: boolean;
  /** Já votou (na votação aberta ou no projeto, conforme a fase). */
  votou: boolean;
  /** Só no fim, ou para os colegas de bancada. */
  lado: Lado | null;
};

export type Visao = {
  jogo: "jabuti";
  config: Config;
  anfitriao: string;
  fase: Fase;
  jogadores: JogadorVisivel[];
  meuLado: Lado | null;
  projeto: number;
  titulo: string | null;
  tamanhoDaComissao: number;
  jabutisParaCair: number;
  placar: ("ok" | "caiu")[];
  rejeicoes: number;
  comissao: string[];
  meuVoto: boolean | null;
  meuVotoNoProjeto: boolean | null;
  ultimaVotacao: Votacao | null;
  resultados: ResultadoDoProjeto[];
  vencedor: Lado | null;
  motivo: string | null;
  partida: number;
  /** Algum bot tem algo a fazer (a tela de quem criou a sala move os bots). */
  vezDosBots: boolean;
};

export function visaoDe(e: Estado, eu: string): Visao {
  const meuLado = e.papeis[eu] ?? null;
  const fim = e.fase === "fim";
  const presidente = e.ordem[e.presidente];
  const emJogo = e.fase !== "saguao" && e.fase !== "fim";
  return {
    jogo: "jabuti",
    config: e.config,
    anfitriao: e.anfitriao,
    fase: e.fase,
    jogadores: e.jogadores.map((j) => ({
      ...j,
      bot: ehBot(j.id),
      naPartida: e.ordem.includes(j.id) && e.partida > 0,
      presidente: emJogo && j.id === presidente,
      naComissao: (e.fase === "votacao" || e.fase === "projeto") && e.comissao.includes(j.id),
      votou: e.fase === "votacao" ? j.id in e.votos : e.fase === "projeto" ? j.id in e.votosSecretos : false,
      lado: fim || j.id === eu || (meuLado === "oculto" && e.papeis[j.id] === "oculto") ? (e.papeis[j.id] ?? null) : null,
    })),
    meuLado,
    projeto: e.projeto,
    titulo: emJogo ? (e.titulos[e.projeto] ?? null) : null,
    tamanhoDaComissao: e.ordem.length ? tamanhoDaComissao(e) : 0,
    jabutisParaCair: jabutisParaCair(e.ordem.length, e.projeto),
    placar: e.placar,
    rejeicoes: e.rejeicoes,
    comissao: e.fase === "votacao" || e.fase === "projeto" ? e.comissao : [],
    meuVoto: e.fase === "votacao" && eu in e.votos ? e.votos[eu] : null,
    meuVotoNoProjeto: e.fase === "projeto" && eu in e.votosSecretos ? e.votosSecretos[eu] : null,
    ultimaVotacao: e.ultimaVotacao,
    resultados: e.resultados,
    vencedor: e.vencedor,
    motivo: e.motivo,
    partida: e.partida,
    vezDosBots: botDaVez(e) !== null,
  };
}

// ---------- Bots ----------

const PREFIXO_BOT = "bot-";
const NOMES_DE_BOT = ["Bot Carcará", "Bot Capivara", "Bot Tucano", "Bot Jabuti", "Bot Quero-quero", "Bot Tatu", "Bot Sabiá", "Bot Mico", "Bot Lobo-guará"];

export function adicionarBot(estado: Estado, por: string): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode chamar bots.");
  const n = NOMES_DE_BOT.findIndex((_, i) => !estado.jogadores.some((j) => j.id === `${PREFIXO_BOT}${i + 1}` && j.ativo));
  if (n < 0) throw new ErroDoJogo("Não há mais bots disponíveis.");
  return entrar(estado, { id: `${PREFIXO_BOT}${n + 1}`, nome: NOMES_DE_BOT[n] });
}

export function removerBot(estado: Estado, por: string, botId: string): Estado {
  if (estado.anfitriao !== por) throw new ErroDoJogo("Só quem criou a sala pode tirar bots.");
  if (!ehBot(botId)) throw new ErroDoJogo("Esse jogador não é um bot.");
  return sair(estado, botId);
}

/** O bot que tem algo a fazer agora (ou null). */
export function botDaVez(e: Estado): string | null {
  if (e.fase === "comissao") {
    const p = e.ordem[e.presidente];
    return p && ehBot(p) ? p : null;
  }
  if (e.fase === "votacao") return naPartida(e).find((id) => ehBot(id) && !(id in e.votos)) ?? null;
  if (e.fase === "projeto") return e.comissao.find((id) => ehBot(id) && ativo(e, id) && !(id in e.votosSecretos)) ?? null;
  return null;
}

/** Um passo de um bot. Simples de propósito: dá para testar a mesa sozinho. */
export function passoDosBots(estado: Estado, rng: Rng = Math.random): Estado {
  const bot = botDaVez(estado);
  if (!bot) return estado;
  const oculto = estado.papeis[bot] === "oculto";
  if (estado.fase === "comissao") {
    const outros = embaralhar(naPartida(estado).filter((id) => id !== bot), rng);
    // Oculto põe um colega de bancada; limpo evita (não sabe quem é, então sorteia).
    const colega = oculto ? outros.find((id) => estado.papeis[id] === "oculto") : undefined;
    const membros = [bot, ...(colega ? [colega] : []), ...outros.filter((id) => id !== colega)].slice(0, tamanhoDaComissao(estado));
    return propor(estado, bot, membros);
  }
  if (estado.fase === "votacao") {
    const temColega = estado.comissao.some((id) => estado.papeis[id] === "oculto");
    const ultima = estado.rejeicoes >= REJEICOES_PARA_TRAVAR - 1;
    const aprovar = oculto ? temColega || rng() < 0.3 : ultima || estado.comissao.includes(bot) || rng() < 0.6;
    return votar(estado, bot, aprovar);
  }
  return votarProjeto(estado, bot, oculto ? rng() < 0.3 : true);
}
