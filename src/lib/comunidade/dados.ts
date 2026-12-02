import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { hojeSP } from "@/lib/datas";
import type { FaixaDoNivel, Placar, Voto } from "./tipos";

// Leituras da comunidade direto no banco, pelo servidor. Cada função recebe a conta da SESSÃO
// (quem chama pega de getSessao): nunca de um parâmetro vindo do navegador.

const db = () => createAdminClient();
const SEM_COLUNA = "42703";

/** Id do Telegram ligado à conta, ou null. É com ele que o bot guarda votos, envios e pedidos. */
export const telegramDaConta = cache(async (contaId: string): Promise<number | null> => {
  const { data, error } = await db().from("identidades").select("externo_id").eq("conta_id", contaId).eq("provedor", "telegram").limit(1).maybeSingle();
  if (error) throw error;
  const n = Number(data?.externo_id);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
});

// ---------- XP de cada ação (tabela xp_regras) ----------

export type RegraDeXp = { xp: number; descricao: string | null };

export const regrasDeXp = cache(async (): Promise<Map<string, RegraDeXp>> => {
  const { data, error } = await db().from("xp_regras").select("acao, xp, descricao").eq("ativa", true);
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.acao as string, { xp: Number(r.xp) || 0, descricao: (r.descricao as string | null) ?? null }]));
});

// ---------- Radar ----------

export type ItemDoRadar = {
  id: number;
  titulo: string;
  resumo: string;
  fonte_url: string | null;
  imagem_url: string | null;
  origem: string | null;
  publicado_em: string | null;
  criado_em: string;
  nota_correcao: string | null;
  placar: Placar;
  meuVoto: Voto | null;
};

export type FiltroDoRadar = "para_votar" | "votadas" | "resultados";
export const ehFiltroDoRadar = (v: unknown): v is FiltroDoRadar => v === "para_votar" || v === "votadas" || v === "resultados";

/** Quantos conteúdos recentes entram na conta, e quantos cabem em cada lista. */
const JANELA_RADAR = 100;
const POR_LISTA = 30;

const CAMPOS_RADAR = "id, titulo, resumo, fonte_url, imagem_url, origem, criado_em, publicado_em, nota_correcao";

/**
 * O Radar da pessoa: os publicados mais recentes (os removidos não entram), com o placar e o voto
 * dela. `contagem.paraVotar` conta todos os que ela ainda não votou, para o selo da aba.
 */
export async function listarRadar(telegramId: number | null, filtro: FiltroDoRadar, limite = POR_LISTA) {
  const { data, error } = await db()
    .from("conteudos")
    .select(CAMPOS_RADAR)
    .eq("status", "publicado")
    .is("removido_em", null)
    .order("publicado_em", { ascending: false, nullsFirst: false })
    .order("criado_em", { ascending: false })
    .limit(JANELA_RADAR);
  if (error) throw error;
  const base = (data ?? []) as unknown as Omit<ItemDoRadar, "placar" | "meuVoto">[];
  const ids = base.map((c) => c.id);

  const [placares, votos] = await Promise.all([
    ids.length ? db().from("placar").select("conteudo_id, absurdo, excelente").in("conteudo_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length && telegramId !== null ? db().from("votos").select("conteudo_id, voto").eq("telegram_id", telegramId).in("conteudo_id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (placares.error) throw placares.error;
  if (votos.error) throw votos.error;
  const placarDe = new Map((placares.data ?? []).map((p) => [p.conteudo_id as number, { absurdo: Number(p.absurdo) || 0, excelente: Number(p.excelente) || 0 }]));
  const votoDe = new Map((votos.data ?? []).map((v) => [v.conteudo_id as number, v.voto as Voto]));

  const todos: ItemDoRadar[] = base.map((c) => ({ ...c, placar: placarDe.get(c.id) ?? { absurdo: 0, excelente: 0 }, meuVoto: votoDe.get(c.id) ?? null }));
  const paraVotar = todos.filter((c) => c.meuVoto === null);
  const lista =
    filtro === "para_votar" ? paraVotar : filtro === "votadas" ? todos.filter((c) => c.meuVoto !== null) : todos.filter((c) => c.placar.absurdo + c.placar.excelente > 0);
  return { itens: lista.slice(0, limite), contagem: { paraVotar: paraVotar.length } };
}

// ---------- Debates ----------

export type Debate = {
  id: number;
  titulo: string;
  descricao: string | null;
  imagem_url: string | null;
  data_hora: string;
  status: string;
  /** A pessoa confirmou presença. */
  vou: boolean;
  confirmados: number;
};

/** Debates publicados: os próximos (por data) e os anteriores (os mais recentes primeiro). */
export async function listarDebates(contaId: string): Promise<{ proximos: Debate[]; anteriores: Debate[] }> {
  const { data, error } = await db()
    .from("agenda_debates")
    .select("id, titulo, descricao, imagem_url, data_hora, status")
    .in("status", ["publicado", "realizado"])
    .order("data_hora", { ascending: false })
    .limit(80);
  if (error) throw error;
  const linhas = (data ?? []) as unknown as Omit<Debate, "vou" | "confirmados">[];
  const ids = linhas.map((d) => d.id);

  const [minhas, totais] = await Promise.all([
    ids.length ? db().from("debate_presencas").select("agenda_id").eq("conta_id", contaId).in("agenda_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? db().from("debate_presencas_total").select("agenda_id, total").in("agenda_id", ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (minhas.error) throw minhas.error;
  // A contagem é só um enfeite: se a visão não existir, a lista continua.
  const total = new Map((totais.error ? [] : (totais.data ?? [])).map((t) => [t.agenda_id as number, Number(t.total) || 0]));
  const vou = new Set((minhas.data ?? []).map((m) => m.agenda_id as number));

  const agora = new Date().getTime();
  const todos: Debate[] = linhas.map((d) => ({ ...d, vou: vou.has(d.id), confirmados: total.get(d.id) ?? 0 }));
  const futuros = (d: Debate) => d.status === "publicado" && Date.parse(d.data_hora) >= agora;
  return {
    proximos: todos.filter(futuros).sort((a, b) => a.data_hora.localeCompare(b.data_hora)),
    anteriores: todos.filter((d) => !futuros(d)).slice(0, 20),
  };
}

// ---------- Comitês ----------

export type MembroDoComite = { nome: string; papel: "coordenador" | "membro" };
export type ComiteDaComunidade = {
  slug: string;
  nome: string;
  descricao: string | null;
  membros: MembroDoComite[];
  total: number;
  souMembro: boolean;
  pedidoPendente: boolean;
  /** O comitê recebe pedidos novos (comites_org.ativo). */
  aceitaPedidos: boolean;
};

/** "Vitor Moraes" aparece como "Vitor M.": os nomes dos comitês não precisam sair inteiros. */
function nomeResumido(nome: string | null) {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "Membro";
  return partes.length === 1 ? partes[0] : `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

export async function listarComites(contaId: string, telegramId: number | null): Promise<ComiteDaComunidade[]> {
  const base = db();
  // Cada coluna opcional (descricao, ativo) pode ainda não existir: tenta com tudo e vai tirando.
  let comites: { data: unknown[] | null; error: { code?: string } | null } = { data: null, error: null };
  for (const colunas of ["slug, nome, descricao, ativo", "slug, nome, ativo", "slug, nome, descricao", "slug, nome"]) {
    comites = (await base.from("comites_org").select(colunas).order("ordem")) as typeof comites;
    if (comites.error?.code !== SEM_COLUNA) break;
  }
  if (comites.error) throw comites.error;

  const [vinculos, pedidos] = await Promise.all([
    base.from("comite_membros").select("comite_slug, conta_id, papel").limit(5000),
    telegramId !== null ? base.from("pedidos_comite").select("comite").eq("telegram_id", telegramId).eq("status", "pendente") : Promise.resolve({ data: [], error: null }),
  ]);
  if (vinculos.error) throw vinculos.error;
  // Sem a tabela do bot, só não se sabe dos pedidos pendentes.
  const pendentes = new Set((pedidos.error ? [] : (pedidos.data ?? [])).map((p) => p.comite as string));

  const idsDeContas = [...new Set((vinculos.data ?? []).map((v) => v.conta_id as string))];
  const contas = idsDeContas.length ? await base.from("contas").select("id, nome").in("id", idsDeContas) : { data: [], error: null };
  if (contas.error) throw contas.error;
  const nomes = new Map((contas.data ?? []).map((c) => [c.id as string, nomeResumido(c.nome as string | null)]));

  return ((comites.data ?? []) as unknown as { slug: string; nome: string; descricao?: string | null; ativo?: boolean | null }[]).map((c) => {
    const doComite = (vinculos.data ?? []).filter((v) => v.comite_slug === c.slug);
    const membros = doComite
      .map((v) => ({ nome: nomes.get(v.conta_id as string) ?? "Membro", papel: v.papel as MembroDoComite["papel"] }))
      .sort((a, b) => Number(b.papel === "coordenador") - Number(a.papel === "coordenador") || a.nome.localeCompare(b.nome, "pt-BR"));
    return {
      slug: c.slug,
      nome: c.nome,
      descricao: c.descricao ?? null,
      membros,
      total: membros.length,
      souMembro: doComite.some((v) => v.conta_id === contaId),
      pedidoPendente: pendentes.has(c.slug),
      aceitaPedidos: c.ativo !== false,
    };
  });
}

// ---------- Eventos ----------

export type EventoDaAgenda = { id: number; titulo: string; tipo: string; quando: string; inscrito: boolean };

/** A agenda do movimento (tabela agenda): tudo o que vem pela frente e não é debate. */
export async function listarEventos(contaId: string): Promise<EventoDaAgenda[]> {
  const base = db();
  const [agenda, inscricoes] = await Promise.all([
    base.from("agenda").select("id, titulo, tipo, quando").gte("quando", new Date().toISOString()).order("quando").limit(60),
    base.from("evento_inscricoes").select("agenda_id").eq("conta_id", contaId).limit(500),
  ]);
  if (agenda.error) throw agenda.error;
  // Sem a tabela de inscrições (migração do bot), os eventos aparecem sem a marca de "inscrito".
  const inscritos = new Set((inscricoes.error ? [] : (inscricoes.data ?? [])).map((i) => Number(i.agenda_id)));
  return (agenda.data ?? [])
    .filter((a) => a.tipo !== "debate")
    .map((a) => ({ id: Number(a.id), titulo: a.titulo as string, tipo: (a.tipo as string | null) ?? "evento", quando: a.quando as string, inscrito: inscritos.has(Number(a.id)) }));
}

// ---------- Perfil: níveis, conquistas e histórico ----------

export type NivelDaEscada = { nivel: number; nome: string; xpMin: number };
export type ConquistaDaComunidade = { slug: string; nome: string; descricao: string | null; acao: string | null; quantidade: number | null; ganhoEm: string | null };
export type EventoDeXp = { descricao: string | null; xp: number; criadoEm: string; origem: string | null };

export type PerfilDaComunidade = {
  nome: string | null;
  faixa: FaixaDoNivel;
  nivelNome: string | null;
  niveis: NivelDaEscada[];
  conquistas: ConquistaDaComunidade[];
  /** Eventos de XP do mês (o mais novo primeiro) e a soma deles. */
  historico: EventoDeXp[];
  xpDoMes: number;
  provedores: string[];
  /** Mês de entrada ("OUT 2026"), se a conta tiver data de criação. */
  desde: string | null;
  comites: { nome: string; coordenador: boolean }[];
};

/** Onde o nível atual começa e onde o próximo começa (a mesma conta do bot). */
function faixaDo(niveis: NivelDaEscada[], nivel: number, total: number): FaixaDoNivel {
  const ordem = [...niveis].sort((a, b) => a.nivel - b.nivel);
  const atual = ordem.find((n) => n.nivel === nivel);
  const proximo = ordem.find((n) => n.nivel > nivel);
  return { total, nivel, xpMin: atual?.xpMin ?? 0, proximoXp: proximo?.xpMin ?? null, proximoNome: proximo?.nome ?? null };
}

export async function perfilDaComunidade(contaId: string): Promise<PerfilDaComunidade> {
  const base = db();
  const inicioDoMes = `${hojeSP().slice(0, 7)}-01T00:00:00-03:00`;
  const eventos = async () => {
    const com = await base.from("xp_eventos").select("xp, criado_em, origem, xp_regras(descricao)").eq("conta_id", contaId).gte("criado_em", inicioDoMes).gt("xp", 0).order("criado_em", { ascending: false }).limit(300);
    if (com.error?.code !== SEM_COLUNA) return com;
    // Sem a coluna da origem, o histórico aparece sem ela.
    return (await base.from("xp_eventos").select("xp, criado_em, xp_regras(descricao)").eq("conta_id", contaId).gte("criado_em", inicioDoMes).gt("xp", 0).order("criado_em", { ascending: false }).limit(300)) as unknown as typeof com;
  };
  // Data de entrada e comitês são enfeites do cartão: se falharem, o perfil aparece sem eles.
  const extras = async () => {
    const [conta, vinculos, comites] = await Promise.all([
      base.from("contas").select("criado_em").eq("id", contaId).maybeSingle(),
      base.from("comite_membros").select("comite_slug, papel").eq("conta_id", contaId),
      base.from("comites_org").select("slug, nome").order("ordem"),
    ]);
    const nomes = new Map((comites.error ? [] : (comites.data ?? [])).map((c) => [c.slug as string, c.nome as string]));
    const mes = conta.error || !conta.data?.criado_em ? null : new Date(conta.data.criado_em as string).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "short", year: "numeric" }).replace(".", "").replace(" de ", " ").toUpperCase();
    return {
      desde: mes,
      comites: (vinculos.error ? [] : (vinculos.data ?? [])).flatMap((v) => (nomes.has(v.comite_slug as string) ? [{ nome: nomes.get(v.comite_slug as string)!, coordenador: v.papel === "coordenador" }] : [])),
    };
  };
  const [perfil, niveis, conquistas, ganhas, historico, identidades, extra] = await Promise.all([
    base.from("perfil_xp").select("nome, total, nivel, nivel_nome").eq("conta_id", contaId).maybeSingle(),
    base.from("niveis").select("nivel, nome, xp_min").order("nivel"),
    base.from("conquistas").select("slug, nome, descricao, acao, quantidade").eq("ativa", true).order("quantidade"),
    base.from("conquistas_membro").select("slug, ganho_em").eq("conta_id", contaId),
    eventos(),
    base.from("identidades").select("provedor").eq("conta_id", contaId),
    extras().catch(() => ({ desde: null, comites: [] as { nome: string; coordenador: boolean }[] })),
  ]);
  for (const r of [perfil, niveis, conquistas, ganhas, historico, identidades]) if (r.error) throw r.error;

  const escada: NivelDaEscada[] = (niveis.data ?? []).map((n) => ({ nivel: Number(n.nivel), nome: n.nome as string, xpMin: Number(n.xp_min) || 0 }));
  const total = Number(perfil.data?.total) || 0;
  const nivel = Number(perfil.data?.nivel) || 1;
  const ganhoEm = new Map((ganhas.data ?? []).map((g) => [g.slug as string, g.ganho_em as string]));
  const linhas = (historico.data ?? []) as unknown as { xp: number; criado_em: string; origem?: string | null; xp_regras: { descricao: string | null } | { descricao: string | null }[] | null }[];

  return {
    nome: (perfil.data?.nome as string | null | undefined) ?? null,
    faixa: faixaDo(escada, nivel, total),
    nivelNome: (perfil.data?.nivel_nome as string | null | undefined) ?? escada.find((n) => n.nivel === nivel)?.nome ?? null,
    niveis: escada,
    conquistas: (conquistas.data ?? []).map((c) => ({
      slug: c.slug as string,
      nome: c.nome as string,
      descricao: (c.descricao as string | null) ?? null,
      acao: (c.acao as string | null) ?? null,
      quantidade: c.quantidade === null || c.quantidade === undefined ? null : Number(c.quantidade),
      ganhoEm: ganhoEm.get(c.slug as string) ?? null,
    })),
    historico: linhas.map((e) => ({
      descricao: (Array.isArray(e.xp_regras) ? e.xp_regras[0]?.descricao : e.xp_regras?.descricao) ?? null,
      xp: Number(e.xp),
      criadoEm: e.criado_em,
      origem: e.origem ?? null,
    })),
    xpDoMes: linhas.reduce((s, e) => s + Number(e.xp), 0),
    provedores: [...new Set((identidades.data ?? []).map((i) => i.provedor as string))],
    desde: extra.desde,
    comites: extra.comites,
  };
}

/** Só o necessário para a barra de nível (sem histórico nem conquistas). */
export async function faixaDaConta(contaId: string): Promise<{ faixa: FaixaDoNivel; nivelNome: string | null }> {
  const base = db();
  const [perfil, niveis] = await Promise.all([
    base.from("perfil_xp").select("total, nivel, nivel_nome").eq("conta_id", contaId).maybeSingle(),
    base.from("niveis").select("nivel, nome, xp_min").order("nivel"),
  ]);
  if (perfil.error) throw perfil.error;
  if (niveis.error) throw niveis.error;
  const escada: NivelDaEscada[] = (niveis.data ?? []).map((n) => ({ nivel: Number(n.nivel), nome: n.nome as string, xpMin: Number(n.xp_min) || 0 }));
  const nivel = Number(perfil.data?.nivel) || 1;
  return {
    faixa: faixaDo(escada, nivel, Number(perfil.data?.total) || 0),
    nivelNome: (perfil.data?.nivel_nome as string | null | undefined) ?? escada.find((n) => n.nivel === nivel)?.nome ?? null,
  };
}

/** O comitê existe e recebe pedidos? (sem a coluna "ativo", todos recebem) */
export async function comiteAceitaPedidos(slug: string): Promise<boolean> {
  const r = await db().from("comites_org").select("ativo").eq("slug", slug).maybeSingle();
  if (r.error?.code === SEM_COLUNA) return (await db().from("comites_org").select("slug").eq("slug", slug).maybeSingle()).data !== null;
  if (r.error) throw r.error;
  return r.data !== null && r.data.ativo !== false;
}
