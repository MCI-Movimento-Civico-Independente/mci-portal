// Tipos e regras da área da comunidade que valem no servidor e no navegador. Sem "server-only".

export type Voto = "absurdo" | "excelente";
export type Placar = { absurdo: number; excelente: number };

/** Percentuais inteiros que sempre somam 100 (ou 0 a 0, sem votos). */
export function percentuais(p: Placar) {
  const total = p.absurdo + p.excelente;
  if (!total) return { absurdo: 0, excelente: 0, total };
  const excelente = Math.round((p.excelente / total) * 100);
  return { absurdo: 100 - excelente, excelente, total };
}

export const totalDeVotos = (n: number) => (n === 1 ? "1 voto" : `${n} votos`);

/** O que o bot conta do XP de uma ação (campo "xp" das respostas dele). */
export type AvisoDoXp = {
  ganho: number;
  nivel: number;
  subiuDeNivel: boolean;
  conquistas: string[];
  limite: boolean;
};

export type MotivoDeFalha = "sem_telegram" | "fora_do_grupo" | "indisponivel" | "login";

/** Resposta padrão das ações: o que deu certo, ou a mensagem para a pessoa e o motivo, se houver. */
export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; erro: string; motivo?: MotivoDeFalha; grupoUrl?: string | null };

// ---------- Nível ----------

export type FaixaDoNivel = { total: number; nivel: number; xpMin: number; proximoXp: number | null; proximoNome: string | null };

/**
 * Barra do nível: o progresso DENTRO do nível atual, (total - xp_min) / (proximo_xp - xp_min). Só o
 * nível máximo tem a barra cheia (a mesma conta do Mini App).
 */
export function progressoDoNivel(f: FaixaDoNivel) {
  if (f.proximoXp === null) return { pct: 100, faltam: 0, maximo: true };
  const trecho = f.proximoXp - f.xpMin;
  const faltam = Math.max(0, f.proximoXp - f.total);
  const pct = trecho > 0 ? Math.round(((f.total - f.xpMin) / trecho) * 100) : 0;
  return { pct: Math.min(faltam > 0 ? 99 : 100, Math.max(0, pct)), faltam, maximo: false };
}

export const formatarXp = (n: number) => `${n.toLocaleString("pt-BR")} XP`;

// ---------- Frase do dia ----------

const FRASES = [
  "Afirmou? Mostre a fonte.",
  "Pensar antes de compartilhar também é agir.",
  "Dado público bem lido vale mais que opinião alta.",
  "Fiscalizar é cuidar do que é de todo mundo.",
  "Uma pergunta boa muda o debate.",
  "Quem confere a fonte protege a comunidade.",
  "Cidadania se pratica em pequenas ações, todo dia.",
  "Transparência não se pede uma vez: se acompanha.",
  "Discordar com respeito é como a gente aprende.",
  "O que é público tem que ser visível.",
  "Informação checada é o melhor presente para o vizinho.",
  "Participar é o primeiro passo para mudar.",
  "Um achado com fonte oficial pode virar uma pauta inteira.",
  "A gente cobra juntos e comemora juntos.",
];

/** Uma frase por dia, a mesma para todo mundo. `dia` é AAAA-MM-DD. */
export function fraseDoDia(dia: string): string {
  const n = Math.floor(Date.parse(`${dia}T12:00:00Z`) / 86_400_000);
  return FRASES[((n % FRASES.length) + FRASES.length) % FRASES.length];
}

/** O que o /api/inicio do bot conta da pessoa hoje (só o que a frase usa). */
export type ResumoDoInicio = {
  pendencias: { titulo: string; xp: number; feito: boolean }[];
  falta: number | null;
  proximoNome: string | null;
};

/**
 * Frase do início montada com os dados do dia: a primeira missão que falta, ou quanto falta para o
 * próximo nível. Sem nada para dizer, cai na frase fixa do dia.
 */
export function fraseDoInicio(dia: string, r: ResumoDoInicio | null): string {
  if (r) {
    const falta = r.pendencias.find((p) => !p.feito);
    if (falta) return `Falta uma missão hoje: ${falta.titulo.charAt(0).toLowerCase()}${falta.titulo.slice(1)}${falta.xp > 0 ? ` (+${falta.xp} XP)` : ""}.`;
    if (r.pendencias.length && r.falta !== null && r.falta > 0) return `Missões de hoje cumpridas. Faltam ${r.falta.toLocaleString("pt-BR")} XP para ${r.proximoNome ?? "o próximo nível"}.`;
    if (r.pendencias.length) return "Missões de hoje cumpridas. Volte amanhã para mais.";
  }
  return fraseDoDia(dia);
}

// ---------- Origem do XP ----------

const ORIGENS: Record<string, string> = { portal: "Portal", telegram: "Telegram", app: "App", miniapp: "App", "mini-app": "App" };
export const rotuloDaOrigem = (origem: string | null | undefined) => (origem ? (ORIGENS[origem.toLowerCase()] ?? origem) : "Telegram");

// ---------- Formulários ----------

export type CampoDoFormulario = {
  nome: string;
  rotulo: string;
  tipo?: "texto" | "textarea" | "data" | "select" | "link" | "links";
  obrigatorio?: boolean;
  max?: number;
  placeholder?: string;
  dica?: string;
  opcoes?: { valor: string; rotulo: string }[];
};

export type ChaveDoFormulario = "noticia" | "propor" | "pauta" | "fiscalizar" | "eventos" | "comite";

export type DefinicaoDoFormulario = {
  chave: ChaveDoFormulario;
  titulo: string;
  descricao: string;
  /** O que acontece depois do envio. */
  depois: string;
  botao: string;
  sucesso: string;
  /** Ação de xp_regras que dá o XP deste envio. */
  acaoDeXp: string;
  /** Quando o XP chega: no envio ou só depois da decisão da coordenação. */
  xpQuando: string;
  campos: CampoDoFormulario[];
};

// Os nomes dos campos precisam bater com a validação do bot (mci-bot/src/formularios.ts e radar.ts).
export const FORMULARIOS: Record<ChaveDoFormulario, DefinicaoDoFormulario> = {
  noticia: {
    chave: "noticia",
    titulo: "Sugerir notícia",
    descricao: "Indique uma notícia para o Radar, para a comunidade votar.",
    depois: "A coordenação revisa. Se for aprovada, vai para o Radar e você ganha XP.",
    botao: "Enviar para o Radar",
    sucesso: "Notícia enviada! A coordenação vai revisar.",
    acaoDeXp: "sugestao_publicada",
    xpQuando: "quando for publicada",
    campos: [
      { nome: "titulo", rotulo: "Título", obrigatorio: true, max: 120 },
      { nome: "resumo", rotulo: "Resumo", tipo: "textarea", obrigatorio: true, max: 600, dica: "Em poucas linhas: o que aconteceu e por que importa." },
      { nome: "fonte_url", rotulo: "Link da fonte", tipo: "link", obrigatorio: true, max: 500, placeholder: "https://" },
      { nome: "corpo", rotulo: "Texto completo (opcional)", tipo: "textarea", max: 6000 },
      { nome: "imagem_url", rotulo: "Link de uma imagem (opcional)", tipo: "link", max: 500, placeholder: "https://" },
    ],
  },
  propor: {
    chave: "propor",
    titulo: "Propor debate",
    descricao: "Sugira um assunto para a comunidade discutir.",
    depois: "A curadoria analisa. Se for aprovado, vira enquete e os mais votados entram na agenda.",
    botao: "Enviar proposta",
    sucesso: "Proposta enviada! A curadoria vai analisar.",
    acaoDeXp: "envio",
    xpQuando: "ao enviar",
    campos: [
      { nome: "tema", rotulo: "Tema", obrigatorio: true, max: 200, placeholder: "Ex.: Saneamento: de quem é a conta?" },
      { nome: "porque", rotulo: "Por que importa?", tipo: "textarea", obrigatorio: true, max: 2000 },
      { nome: "fontes", rotulo: "Fontes", tipo: "links", max: 2000, dica: "Afirmou? Mostre a fonte. Um link por linha." },
      {
        nome: "formato",
        rotulo: "Formato",
        tipo: "select",
        opcoes: [
          { valor: "texto", rotulo: "Texto: debate no tópico" },
          { valor: "live", rotulo: "Live: conversa ao vivo" },
          { valor: "enquete", rotulo: "Enquete: votação rápida" },
        ],
      },
    ],
  },
  pauta: {
    chave: "pauta",
    titulo: "Sugerir pauta",
    descricao: "Ajude Conteúdo e Design a transformar uma ideia em peça.",
    depois: "A equipe recebe a sugestão. Uma peça pronta vai para o tópico e para o canal.",
    botao: "Enviar pauta",
    sucesso: "Pauta enviada! Conteúdo e Design vão avaliar.",
    acaoDeXp: "envio",
    xpQuando: "ao enviar",
    campos: [
      { nome: "ideia", rotulo: "Ideia", tipo: "textarea", obrigatorio: true, max: 2000, placeholder: "O que você quer ver publicado?" },
      { nome: "publico_alvo", rotulo: "Público-alvo", obrigatorio: true, max: 200, placeholder: "Para quem é essa peça?" },
      { nome: "referencias", rotulo: "Referências", tipo: "textarea", max: 2000, placeholder: "Links, exemplos, inspirações" },
      { nome: "prazo", rotulo: "Prazo desejado", tipo: "data" },
    ],
  },
  fiscalizar: {
    chave: "fiscalizar",
    titulo: "Fiscalizar",
    descricao: "Encaminhe um achado em dado público para checagem.",
    depois: "A equipe confere a fonte. Um caso checado vira post no tópico de fiscalização.",
    botao: "Enviar para checagem",
    sucesso: "Achado enviado! A equipe vai checar.",
    acaoDeXp: "envio",
    xpQuando: "ao enviar (e mais, se o achado for checado)",
    campos: [
      { nome: "orgao_cidade", rotulo: "Órgão ou cidade", obrigatorio: true, max: 200, placeholder: "Ex.: Prefeitura de Recife" },
      { nome: "achado", rotulo: "O que você encontrou?", tipo: "textarea", obrigatorio: true, max: 2000 },
      {
        nome: "link_fonte_oficial",
        rotulo: "Link da fonte oficial",
        tipo: "link",
        obrigatorio: true,
        max: 500,
        placeholder: "https://",
        dica: "Sem link oficial não dá para checar: portal da transparência, diário oficial etc.",
      },
      { nome: "prints", rotulo: "Prints ou documentos", tipo: "links", max: 2000, dica: "Links para os arquivos, um por linha." },
    ],
  },
  eventos: {
    chave: "eventos",
    titulo: "Inscrição em evento",
    descricao: "Conte de qual evento quer participar e como pode ajudar.",
    depois: "Sua inscrição é confirmada no Telegram e a coordenação recebe a lista de presença.",
    botao: "Confirmar inscrição",
    sucesso: "Inscrição confirmada! Você vai receber os detalhes no Telegram.",
    acaoDeXp: "evento_inscricao",
    xpQuando: "ao se inscrever",
    campos: [
      { nome: "evento", rotulo: "Evento", obrigatorio: true, max: 200, placeholder: "Nome do evento" },
      { nome: "como_ajudar", rotulo: "Como quer ajudar?", tipo: "textarea", obrigatorio: true, max: 1000, placeholder: "Ex.: divulgar, filmar, receber pessoas" },
      { nome: "contato", rotulo: "Contato", obrigatorio: true, max: 200, placeholder: "@usuario, e-mail ou telefone" },
    ],
  },
  comite: {
    chave: "comite",
    titulo: "Pedir para entrar num comitê",
    descricao: "Conte o que você sabe fazer e quanto tempo tem.",
    depois: "A coordenação do comitê decide. Se for aprovado, você entra no comitê e ganha XP.",
    botao: "Enviar pedido",
    sucesso: "Pedido enviado! A coordenação do comitê vai responder.",
    acaoDeXp: "comite_entrada",
    xpQuando: "quando for aprovado",
    campos: [
      { nome: "habilidades", rotulo: "Habilidades", tipo: "textarea", obrigatorio: true, max: 1000, placeholder: "Design, redação, programação, pesquisa…" },
      { nome: "disponibilidade", rotulo: "Disponibilidade", obrigatorio: true, max: 200, placeholder: "Ex.: 3h por semana, à noite" },
      { nome: "portfolio", rotulo: "Portfólio (opcional)", tipo: "links", max: 500, dica: "Links com https://, um por linha." },
    ],
  },
};

// ---------- Datas curtas (horário de Brasília), em caixa alta como nos rótulos ----------

const FUSO = "America/Sao_Paulo";
const diaSP = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: FUSO });
const diasEntre = (aMs: number, bMs: number) => Math.round((Date.parse(`${diaSP(aMs)}T00:00:00Z`) - Date.parse(`${diaSP(bMs)}T00:00:00Z`)) / 86_400_000);
const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** "26 NOV" */
export function diaEMes(iso: string): string {
  const [, m, d] = diaSP(Date.parse(iso)).split("-");
  return `${Number(d)} ${MESES[Number(m) - 1]}`;
}

/** "HÁ 5 MIN", "HÁ 2H", "ONTEM", "HÁ 3 DIAS" ou a data. `agora` em milissegundos. */
export function quandoRelativo(iso: string, agora: number): string {
  const t = Date.parse(iso);
  const dif = Math.max(0, agora - t);
  if (dif < 3_600_000) return `HÁ ${Math.max(1, Math.floor(dif / 60_000))} MIN`;
  const dias = diasEntre(agora, t);
  if (dias <= 0) return `HÁ ${Math.floor(dif / 3_600_000)}H`;
  if (dias === 1) return "ONTEM";
  return dias < 7 ? `HÁ ${dias} DIAS` : diaEMes(iso);
}

/** "HOJE", "ONTEM", o dia da semana (TER), "SEMANA PASSADA" ou a data. */
export function quandoCurto(iso: string, agora: number, comSemana = true): string {
  const dias = diasEntre(agora, Date.parse(iso));
  if (dias <= 0) return "HOJE";
  if (dias === 1) return "ONTEM";
  if (!comSemana) return diaEMes(iso);
  if (dias < 7) return new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "short" }).replace(".", "").toUpperCase();
  return dias < 14 ? "SEMANA PASSADA" : diaEMes(iso);
}

/** "QUARTA-FEIRA · 2 DE DEZEMBRO" */
export function diaPorExtenso(agora: number): string {
  const d = new Date(agora);
  const semana = d.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long" });
  const resto = d.toLocaleDateString("pt-BR", { timeZone: FUSO, day: "numeric", month: "long" }).replace(" de ", " DE ");
  return `${semana} · ${resto}`.toUpperCase();
}

// ---------- Cartão do Radar ----------

export type ItemParaCartao = {
  id: number;
  titulo: string;
  resumo: string;
  fonte_url: string | null;
  imagem_url: string | null;
  placar: Placar;
  meuVoto: Voto | null;
  etiqueta: "NOVA" | "CORRIGIDA" | "RESULTADO" | null;
  meta: string;
};

type BaseDoRadar = Omit<ItemParaCartao, "etiqueta" | "meta"> & { origem: string | null; criado_em: string; publicado_em: string | null; nota_correcao: string | null };

/** Etiqueta e linha de origem do cartão (calculadas no servidor, para não divergir no navegador). */
export function paraCartao(i: BaseDoRadar, agora: number, resultado = false): ItemParaCartao {
  const desde = i.publicado_em ?? i.criado_em;
  const quando = quandoRelativo(desde, agora);
  const nova = agora - Date.parse(desde) < 48 * 3_600_000;
  const etiqueta = i.nota_correcao ? "CORRIGIDA" : resultado ? "RESULTADO" : nova && i.meuVoto === null ? "NOVA" : null;
  const meta = i.nota_correcao ? `CHECADA PELA EQUIPE · ${quando}` : i.origem === "telegram" ? `ENVIADA POR MEMBRO · ${quando}` : `NO RADAR · ${quando}`;
  return { id: i.id, titulo: i.titulo, resumo: i.resumo, fonte_url: i.fonte_url, imagem_url: i.imagem_url, placar: i.placar, meuVoto: i.meuVoto, etiqueta, meta };
}
