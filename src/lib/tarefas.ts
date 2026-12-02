import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { ocultosDaSessao, soVisiveis } from "@/lib/projetos/acesso";
import type { Prioridade, StatusTarefa } from "./tarefas-campos";
import { aoAtribuir, aoConcluir } from "./notificacoes/eventos";
import { bloqueiosAbertos } from "./vinculos/dependencias";
import { premiarConclusao, type PremioXp, type TarefaConcluida } from "./xp";
import { emPartes, todasAsLinhas } from "./supabase/paginar";

export type Pessoa = { id: string; nome: string | null };

export type TarefaDb = {
  id: string;
  /** Código da tarefa (T-14). */
  numero: number;
  titulo: string;
  descricao: string | null;
  status: StatusTarefa;
  prioridade: Prioridade | null;
  data_inicio: string | null;
  prazo: string | null;
  pai_id: string | null;
  comite_slug: string | null;
  formulario_id: string | null;
  projeto_id: string | null;
  grupo_id: string | null;
  solicitante_id: string | null;
  responsavel_id: string | null;
  /** Demais executores (o primeiro é o responsavel_id). */
  executores_extra: string[];
  criado_em: string;
  /** Posição dentro do grupo (arrastar e soltar). */
  ordem: number;
  concluida_em: string | null;
  /** Valores dos campos personalizados: {"<id do campo>": valor}. */
  campos: Record<string, string | number | boolean>;
  projeto: { id: string; nome: string } | null;
  solicitante: Pessoa | null;
  /** O "Executor" na tela. */
  responsavel: Pessoa | null;
  /** Subtarefas (só em tarefas de primeiro nível). */
  subtarefas: TarefaDb[];
  /** Título da tarefa-pai, quando esta é uma subtarefa. */
  paiTitulo: string | null;
  /** Números das tarefas de que esta depende e que ainda não foram concluídas. */
  bloqueios: number[];
};

// Modelo de acesso: quem é da organização (papel organizacao/admin) vê e edita
// TODAS as tarefas, como num quadro compartilhado. Quem chama já conferiu o papel
// da sessão (layout de /org e Server Actions). A service role ignora o RLS, então
// essa conferência na borda é o que protege estes dados.

const COLUNAS =
  "id, numero, titulo, descricao, status, prioridade, data_inicio, prazo, pai_id, comite_slug, formulario_id, projeto_id, grupo_id, solicitante_id, responsavel_id, executores_extra, criado_em, ordem, concluida_em, campos, " +
  "projeto:projetos!projeto_id(id, nome), solicitante:contas!solicitante_id(id, nome), responsavel:contas!responsavel_id(id, nome)";

type Linha = Omit<TarefaDb, "subtarefas" | "paiTitulo" | "bloqueios">;
const comoLinhas = (dados: unknown) => (dados ?? []) as Linha[];

/** Prazo mais próximo primeiro, sem prazo por último; empate: a mais nova primeiro. */
function ordenar(a: Linha, b: Linha) {
  if (a.prazo !== b.prazo) {
    if (!a.prazo) return 1;
    if (!b.prazo) return -1;
    return a.prazo < b.prazo ? -1 : 1;
  }
  return a.criado_em < b.criado_em ? 1 : -1;
}

function montar(topo: Linha[], subs: Linha[]): TarefaDb[] {
  const porPai = new Map<string, Linha[]>();
  for (const s of subs) {
    if (!s.pai_id) continue;
    porPai.set(s.pai_id, [...(porPai.get(s.pai_id) ?? []), s]);
  }
  return [...topo].sort(ordenar).map((t) => ({
    ...t,
    paiTitulo: null,
    bloqueios: [],
    // Subtarefas na ordem manual (arrastar e soltar); empate: pela criação.
    subtarefas: (porPai.get(t.id) ?? [])
      .sort((a, b) => a.ordem - b.ordem || (a.criado_em < b.criado_em ? -1 : 1))
      .map((s) => ({ ...s, subtarefas: [], paiTitulo: t.titulo, bloqueios: [] })),
  }));
}

/** Marca o cadeado: preenche `bloqueios` nas tarefas e subtarefas. */
async function comBloqueios(tarefas: TarefaDb[]): Promise<TarefaDb[]> {
  const todas = tarefas.flatMap((t) => [t, ...t.subtarefas]);
  if (!todas.length) return tarefas;
  // Para listas pequenas, consulta só elas; para o quadro inteiro, todas as dependências de uma vez.
  const abertos = await bloqueiosAbertos(todas.length <= 150 ? todas.map((t) => t.id) : undefined);
  for (const t of todas) t.bloqueios = abertos.get(t.id) ?? [];
  return tarefas;
}

/** Todas as subtarefas das tarefas dadas, buscando os grupos de ids ao mesmo tempo. */
async function subtarefasDe(paiIds: string[]): Promise<Linha[]> {
  const admin = createAdminClient();
  const partes = await Promise.all(
    emPartes(paiIds).map((pais) => todasAsLinhas<Linha>((de, ate) => admin.from("tarefas").select(COLUNAS).in("pai_id", pais).order("id").range(de, ate))),
  );
  return partes.flat();
}

/**
 * Tarefas de primeiro nível, cada uma com as subtarefas aninhadas.
 * Com `executorId`: as tarefas desse executor e também as tarefas-pai de
 * subtarefas dele (para a subtarefa aparecer no contexto da tarefa original).
 */
export type FiltroTarefas = {
  executorId?: string;
  comite?: string;
  projetoId?: string;
  /** Projetos a esconder; sem isto, os da pessoa logada. */
  ocultos?: ReadonlySet<string>;
  /**
   * Só as tarefas com alguma data dentro do período (calendário). Cada uma vem com todas as
   * subtarefas da tarefa original. Vale para a lista geral, sem executor nem projeto.
   */
  janela?: { de: string; ate: string };
};

export async function listarTarefas(filtro: FiltroTarefas = {}): Promise<TarefaDb[]> {
  const admin = createAdminClient();
  // Projetos restritos a comitês de que a pessoa não faz parte ficam de fora (as subtarefas
  // vêm penduradas na tarefa original, então saem junto).
  const ocultos = filtro.ocultos ?? (await ocultosDaSessao());
  if (filtro.projetoId && ocultos.has(filtro.projetoId)) return [];
  // Subtarefas herdam o comitê e o projeto da tarefa original, então o filtro vale para ela.
  const passa = (t: Linha) =>
    (!filtro.comite || t.comite_slug === filtro.comite) &&
    (!filtro.projetoId || t.projeto_id === filtro.projetoId) &&
    !(t.projeto_id && ocultos.has(t.projeto_id));

  // Com projeto, a busca é só nele e traz tudo, sem o limite da lista geral.
  if (!filtro.executorId && filtro.projetoId) {
    const topo = await todasAsLinhas<Linha>((de, ate) =>
      admin.from("tarefas").select(COLUNAS).eq("projeto_id", filtro.projetoId!).is("pai_id", null).order("id").range(de, ate),
    );
    const visiveis = topo.filter(passa);
    return comBloqueios(montar(visiveis, await subtarefasDe(visiveis.map((t) => t.id))));
  }

  if (!filtro.executorId && filtro.janela) {
    const { de, ate } = filtro.janela;
    // Uma tarefa entra se alguma das datas cai no período ou se o período está dentro dela.
    const naJanela = [
      `and(prazo.gte.${de},prazo.lte.${ate})`,
      `and(data_inicio.gte.${de},data_inicio.lte.${ate})`,
      `and(data_inicio.lte.${de},prazo.gte.${ate})`,
      `and(prazo.lte.${de},data_inicio.gte.${ate})`,
    ].join(",");
    const achadas = await todasAsLinhas<Linha>((a, b) => admin.from("tarefas").select(COLUNAS).or(naJanela).order("id").range(a, b));
    const topo = achadas.filter((t) => !t.pai_id);
    const jaTem = new Set(topo.map((t) => t.id));
    // As subtarefas achadas trazem a tarefa original, que pode não ter data nenhuma.
    const faltam = [...new Set(achadas.map((t) => t.pai_id).filter((i): i is string => !!i))].filter((i) => !jaTem.has(i));
    const pais = (
      await Promise.all(
        emPartes(faltam).map(async (ids) => {
          const { data, error } = await admin.from("tarefas").select(COLUNAS).in("id", ids);
          if (error) throw error;
          return comoLinhas(data);
        }),
      )
    ).flat();
    const visiveis = [...topo, ...pais].filter(passa);
    return comBloqueios(montar(visiveis, await subtarefasDe(visiveis.map((t) => t.id))));
  }

  if (!filtro.executorId) {
    const [topo, subs] = await Promise.all([
      admin.from("tarefas").select(COLUNAS).is("pai_id", null).limit(500),
      admin.from("tarefas").select(COLUNAS).not("pai_id", "is", null).order("criado_em").limit(2000),
    ]);
    if (topo.error) throw topo.error;
    if (subs.error) throw subs.error;
    return comBloqueios(montar(comoLinhas(topo.data).filter(passa), comoLinhas(subs.data)));
  }

  const { data, error } = await admin
    .from("tarefas")
    .select(COLUNAS)
    .or(`responsavel_id.eq.${filtro.executorId},executores_extra.cs.{${filtro.executorId}}`)
    .limit(500);
  if (error) throw error;
  const minhas = comoLinhas(data);

  const topo = minhas.filter((t) => !t.pai_id);
  const jaTem = new Set(topo.map((t) => t.id));
  const paisFaltando = [...new Set(minhas.map((t) => t.pai_id).filter((id): id is string => !!id))].filter(
    (id) => !jaTem.has(id),
  );
  if (paisFaltando.length) {
    const { data: pais, error: erroPais } = await admin.from("tarefas").select(COLUNAS).in("id", paisFaltando);
    if (erroPais) throw erroPais;
    topo.push(...comoLinhas(pais));
  }
  const visiveis = topo.filter(passa);
  if (visiveis.length === 0) return [];

  const { data: subs, error: erroSubs } = await admin
    .from("tarefas")
    .select(COLUNAS)
    .in("pai_id", visiveis.map((t) => t.id))
    .order("criado_em");
  if (erroSubs) throw erroSubs;
  return comBloqueios(montar(visiveis, comoLinhas(subs)));
}

/**
 * Quantas tarefas e subtarefas em aberto não têm data nenhuma (o aviso do calendário). Lê só as
 * poucas colunas necessárias, e só das tarefas sem data. As subtarefas valem pela tarefa original.
 */
export async function contarSemData(filtro: { comite?: string; projetoId?: string; executorId?: string } = {}): Promise<number> {
  const admin = createAdminClient();
  const ocultos = await ocultosDaSessao();
  if (filtro.projetoId && ocultos.has(filtro.projetoId)) return 0;
  type Leve = { id: string; pai_id: string | null; comite_slug: string | null; projeto_id: string | null; responsavel_id: string | null; executores_extra: string[] | null };
  const COLS = "id, pai_id, comite_slug, projeto_id, responsavel_id, executores_extra";
  const sem = await todasAsLinhas<Leve>((de, ate) =>
    admin.from("tarefas").select(COLS).is("prazo", null).is("data_inicio", null).neq("status", "concluida").order("id").range(de, ate),
  );
  const meus = filtro.executorId ? sem.filter((t) => [t.responsavel_id, ...(t.executores_extra ?? [])].includes(filtro.executorId!)) : sem;
  const faltam = [...new Set(meus.map((t) => t.pai_id).filter((i): i is string => !!i))];
  const donos = new Map<string, Leve>();
  const lotes = await Promise.all(
    emPartes(faltam).map(async (ids) => {
      const { data, error } = await admin.from("tarefas").select(COLS).in("id", ids);
      if (error) throw error;
      return (data ?? []) as Leve[];
    }),
  );
  for (const p of lotes.flat()) donos.set(p.id, p);
  return meus.filter((t) => {
    const dono = t.pai_id ? donos.get(t.pai_id) : t;
    if (!dono) return false;
    return (!filtro.comite || dono.comite_slug === filtro.comite) && (!filtro.projetoId || dono.projeto_id === filtro.projetoId) && !(dono.projeto_id && ocultos.has(dono.projeto_id));
  }).length;
}

/** Tarefas (de qualquer nível) em aberto atribuídas à conta, para o Início. */
export async function tarefasAbertasDe(contaId: string, limite = 50): Promise<TarefaDb[]> {
  const { data, error } = await createAdminClient()
    .from("tarefas")
    .select(COLUNAS)
    .or(`responsavel_id.eq.${contaId},executores_extra.cs.{${contaId}}`)
    .neq("status", "concluida")
    .order("prazo", { ascending: true, nullsFirst: false })
    .order("criado_em", { ascending: false })
    .limit(limite);
  if (error) throw error;
  const minhas = await soVisiveis(comoLinhas(data), await ocultosDaSessao());
  return comBloqueios(minhas.map((t) => ({ ...t, subtarefas: [], paiTitulo: null, bloqueios: [] })));
}

/** Uma tarefa com as subtarefas (se for de primeiro nível) ou o título da pai (se for subtarefa). */
export async function tarefaPorId(id: string): Promise<TarefaDb | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("tarefas").select(COLUNAS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const tarefa = data as unknown as Linha;
  const ocultos = await ocultosDaSessao();

  if (tarefa.pai_id) {
    const { data: pai, error: erroPai } = await admin
      .from("tarefas")
      .select("titulo, projeto_id")
      .eq("id", tarefa.pai_id)
      .maybeSingle();
    if (erroPai) throw erroPai;
    // Projeto restrito (o da própria subtarefa ou o da tarefa original): como se não existisse.
    const projeto = tarefa.projeto_id ?? (pai?.projeto_id as string | null | undefined) ?? null;
    if (projeto && ocultos.has(projeto)) return null;
    const sub: TarefaDb = { ...tarefa, subtarefas: [], paiTitulo: (pai?.titulo as string | undefined) ?? null, bloqueios: [] };
    return (await comBloqueios([sub]))[0];
  }

  if (tarefa.projeto_id && ocultos.has(tarefa.projeto_id)) return null;
  const { data: filhas, error: erroFilhas } = await admin
    .from("tarefas")
    .select(COLUNAS)
    .eq("pai_id", id)
    .order("criado_em");
  if (erroFilhas) throw erroFilhas;
  return (await comBloqueios(montar([tarefa], comoLinhas(filhas))))[0];
}

/** Pessoas que podem ser solicitante ou executor: quem tem acesso à organização. */
/** Quem é da organização. Memoizada por requisição: layout, página e janelas pedem a mesma lista. */
export const membrosOrg = cache(async (): Promise<Pessoa[]> => {
  const { data, error } = await createAdminClient()
    .from("contas")
    .select("id, nome")
    .in("papel", ["organizacao", "admin"])
    .order("nome");
  if (error) throw error;
  return (data ?? []) as Pessoa[];
});

export type NovaTarefa = {
  /** Quando o id nasce no navegador (as imagens da descrição já subiram para a pasta dele). */
  id?: string;
  /** Documento rico da descrição (o texto puro vai em `descricao`). */
  descricao_doc?: unknown;
  titulo: string;
  descricao: string | null;
  comite_slug?: string | null;
  formulario_id?: string | null;
  projeto_id?: string | null;
  grupo_id?: string | null;
  campos?: Record<string, string | number | boolean>;
  prioridade: Prioridade | null;
  solicitante_id: string | null;
  responsavel_id: string | null;
  data_inicio: string | null;
  prazo: string | null;
  pai_id?: string | null;
};

export async function criarTarefa(criadoPor: string, dados: NovaTarefa): Promise<string> {
  const { data, error } = await createAdminClient()
    .from("tarefas")
    .insert({ ...dados, criado_por: criadoPor })
    .select("id")
    .single();
  if (error) throw error;
  const id = data.id as string;
  if (dados.responsavel_id) await aoAtribuir(id, [dados.responsavel_id], criadoPor);
  return id;
}

export type Alteracao = Partial<
  Pick<
    Linha,
    | "titulo"
    | "descricao"
    | "status"
    | "prioridade"
    | "data_inicio"
    | "prazo"
    | "solicitante_id"
    | "responsavel_id"
    | "executores_extra"
    | "comite_slug"
    | "formulario_id"
    | "projeto_id"
    | "grupo_id"
  >
>;

/**
 * Aplica a alteração. Mudar o status também ajusta concluida_em; passar para "concluída" registra
 * o XP e avisa quem pediu e quem ficou liberado; executor novo é avisado. `autorId` é quem fez a
 * mudança. Devolve null se a tarefa não existe.
 */
export async function atualizarTarefa(id: string, alteracao: Alteracao, autorId: string): Promise<{ premios: PremioXp[] } | null> {
  const db = createAdminClient();
  const agora = new Date().toISOString();
  if (alteracao.status === "concluida") {
    // O filtro de status faz só a passagem para "concluída" contar, mesmo com dois cliques juntos.
    const { data, error } = await db
      .from("tarefas")
      .update({ ...alteracao, atualizado_em: agora, concluida_em: agora })
      .eq("id", id)
      .neq("status", "concluida")
      .select("id, pai_id, projeto_id, prazo, criado_por, responsavel_id, executores_extra");
    if (error) throw error;
    if (data?.length) {
      const premios = await premiarConclusao(data[0] as TarefaConcluida, autorId);
      await aoConcluir(id, autorId);
      return { premios };
    }
    // Já estava concluída (ou não existe): aplica abaixo sem mexer em concluida_em.
  }
  // Quem já era executor antes, para avisar só quem entrou.
  let antes: string[] | null = null;
  if ("responsavel_id" in alteracao || "executores_extra" in alteracao) {
    const r = await db.from("tarefas").select("responsavel_id, executores_extra").eq("id", id).maybeSingle();
    if (r.error) throw r.error;
    antes = r.data ? executoresDe(r.data as Executores) : null;
  }
  const { data, error } = await db
    .from("tarefas")
    .update({
      ...alteracao,
      atualizado_em: agora,
      ...(alteracao.status && alteracao.status !== "concluida" ? { concluida_em: null } : {}),
    })
    .eq("id", id)
    .select("id, responsavel_id, executores_extra");
  if (error) throw error;
  if (!data?.length) return null;
  if (antes) {
    const novos = executoresDe(data[0] as Executores).filter((i) => !antes.includes(i));
    if (novos.length) await aoAtribuir(id, novos, autorId);
  }
  return { premios: [] };
}

type Executores = { responsavel_id: string | null; executores_extra: string[] | null };
const executoresDe = (t: Executores) => [t.responsavel_id, ...(t.executores_extra ?? [])].filter((i): i is string => !!i);

/** Apaga a tarefa e, por cascata no banco, as subtarefas dela. */
export async function excluirTarefa(id: string): Promise<void> {
  const { error } = await createAdminClient().from("tarefas").delete().eq("id", id);
  if (error) throw error;
}

/**
 * Põe a tarefa (de primeiro nível) em um grupo, antes de `antesDeId` (ou no fim, se for null).
 * Usa a média entre as vizinhas; se o espaço acabar, renumera o grupo.
 */
export async function moverTarefa(
  id: string,
  grupoId: string,
  antesDeId: string | null,
): Promise<"ok" | "nao_achou" | "grupo_invalido"> {
  const db = createAdminClient();
  const { data: tarefa, error } = await db.from("tarefas").select("id, projeto_id, pai_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!tarefa || tarefa.pai_id) return "nao_achou";
  const { data: grupo, error: erroGrupo } = await db
    .from("projeto_grupos")
    .select("id, projeto_id")
    .eq("id", grupoId)
    .maybeSingle();
  if (erroGrupo) throw erroGrupo;
  if (!grupo || grupo.projeto_id !== tarefa.projeto_id) return "grupo_invalido";

  const { data: lista, error: erroLista } = await db
    .from("tarefas")
    .select("id, ordem")
    .eq("grupo_id", grupoId)
    .is("pai_id", null)
    .neq("id", id)
    .order("ordem")
    .order("criado_em");
  if (erroLista) throw erroLista;
  const outras = (lista ?? []) as { id: string; ordem: number }[];

  const i = antesDeId ? outras.findIndex((t) => t.id === antesDeId) : -1;
  const pos = i < 0 ? outras.length : i;
  const antes = outras[pos - 1]?.ordem;
  const depois = outras[pos]?.ordem;
  let ordem: number;
  if (antes !== undefined && depois !== undefined) ordem = (antes + depois) / 2;
  else if (depois !== undefined) ordem = depois - 1000;
  else if (antes !== undefined) ordem = antes + 1000;
  else ordem = 1000;

  const apertado = antes !== undefined && depois !== undefined && depois - antes < 0.001;
  if (apertado) {
    // Sem espaço entre as vizinhas: renumera o grupo inteiro (1000, 2000, ...), com a tarefa no lugar.
    const ids = outras.map((t) => t.id);
    ids.splice(pos, 0, id);
    for (const [n, tid] of ids.entries()) {
      const patch = tid === id ? { ordem: (n + 1) * 1000, grupo_id: grupoId } : { ordem: (n + 1) * 1000 };
      const { error: erroUpd } = await db.from("tarefas").update(patch).eq("id", tid);
      if (erroUpd) throw erroUpd;
    }
    return "ok";
  }
  const { error: erroUpd } = await db.from("tarefas").update({ grupo_id: grupoId, ordem }).eq("id", id);
  if (erroUpd) throw erroUpd;
  return "ok";
}

/** Põe a subtarefa antes de `antesDeId` (ou no fim) entre as irmãs da mesma tarefa. */
export async function reordenarSubtarefa(id: string, antesDeId: string | null): Promise<"ok" | "nao_achou"> {
  const db = createAdminClient();
  const { data: alvo, error } = await db.from("tarefas").select("id, pai_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!alvo?.pai_id) return "nao_achou";

  const { data: lista, error: erroLista } = await db
    .from("tarefas")
    .select("id, ordem")
    .eq("pai_id", alvo.pai_id)
    .neq("id", id)
    .order("ordem")
    .order("criado_em");
  if (erroLista) throw erroLista;
  const outras = (lista ?? []) as { id: string; ordem: number }[];

  const i = antesDeId ? outras.findIndex((t) => t.id === antesDeId) : -1;
  const pos = i < 0 ? outras.length : i;
  const antes = outras[pos - 1]?.ordem;
  const depois = outras[pos]?.ordem;
  if (antes !== undefined && depois !== undefined && depois - antes < 0.001) {
    // Sem espaço entre as vizinhas: renumera as irmãs (1000, 2000, ...).
    const ids = outras.map((t) => t.id);
    ids.splice(pos, 0, id);
    for (const [n, tid] of ids.entries()) {
      const { error: erroUpd } = await db.from("tarefas").update({ ordem: (n + 1) * 1000 }).eq("id", tid);
      if (erroUpd) throw erroUpd;
    }
    return "ok";
  }
  const ordem =
    antes !== undefined && depois !== undefined ? (antes + depois) / 2 : depois !== undefined ? depois - 1000 : antes !== undefined ? antes + 1000 : 1000;
  const { error: erroUpd } = await db.from("tarefas").update({ ordem }).eq("id", id);
  if (erroUpd) throw erroUpd;
  return "ok";
}
