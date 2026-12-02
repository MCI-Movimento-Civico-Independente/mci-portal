import "server-only";
import { hojeSP } from "@/lib/datas";
import { mencoesNovas } from "@/lib/editor/bid";
import type { Documento } from "@/lib/editor/documento";
import { createAdminClient } from "@/lib/supabase/admin";
import { codigo, linkDaTarefa } from "@/lib/vinculos/tipos";
import { notificar, type NovaNotificacao } from "./servidor";

// Quem avisar em cada acontecimento. As funções daqui são chamadas por quem faz a ação e nunca
// lançam erro.

type Tarefa = {
  id: string;
  numero: number;
  titulo: string;
  status: string;
  prazo: string | null;
  projeto_id: string | null;
  pai_id: string | null;
  solicitante_id: string | null;
  responsavel_id: string | null;
  executores_extra: string[] | null;
};

const COLUNAS = "id, numero, titulo, status, prazo, projeto_id, pai_id, solicitante_id, responsavel_id, executores_extra";
const executores = (t: Pick<Tarefa, "responsavel_id" | "executores_extra">) =>
  [...new Set([t.responsavel_id, ...(t.executores_extra ?? [])].filter((i): i is string => !!i))];

/** Tarefas com o projeto resolvido (a subtarefa fica no projeto da tarefa original). */
async function tarefas(ids: string[]): Promise<Tarefa[]> {
  if (!ids.length) return [];
  const db = createAdminClient();
  const { data, error } = await db.from("tarefas").select(COLUNAS).in("id", ids);
  if (error) throw error;
  const lista = (data ?? []) as Tarefa[];
  const pais = [...new Set(lista.map((t) => (t.projeto_id ? null : t.pai_id)).filter((i): i is string => !!i))];
  if (!pais.length) return lista;
  const r = await db.from("tarefas").select("id, projeto_id").in("id", pais);
  if (r.error) throw r.error;
  const projeto = new Map((r.data ?? []).map((p) => [p.id as string, p.projeto_id as string | null]));
  return lista.map((t) => ({ ...t, projeto_id: t.projeto_id ?? (t.pai_id ? (projeto.get(t.pai_id) ?? null) : null) }));
}

export async function nomeDaConta(id: string): Promise<string> {
  const { data } = await createAdminClient().from("contas").select("nome").eq("id", id).maybeSingle();
  return ((data?.nome as string | null | undefined) ?? "").trim().split(/\s+/)[0] || "Alguém";
}

async function seguro(rotulo: string, fazer: () => Promise<void>) {
  try {
    await fazer();
  } catch (erro) {
    console.error(`Falha ao avisar sobre ${rotulo}:`, erro);
  }
}

const daTarefa = (t: Tarefa) => ({ link: linkDaTarefa(t), origemTipo: "tarefa" as const, origemId: t.id, projetoId: t.projeto_id });

/** Pessoas que passaram a ser executoras. */
export const aoAtribuir = (tarefaId: string, novos: string[], atorId: string) =>
  seguro("uma atribuição", async () => {
    if (!novos.some((n) => n !== atorId)) return;
    const [[t], ator] = await Promise.all([tarefas([tarefaId]), nomeDaConta(atorId)]);
    if (!t) return;
    await notificar(
      novos.map((contaId) => ({
        ...daTarefa(t),
        contaId,
        tipo: "atribuicao",
        titulo: `${ator} atribuiu ${codigo(t.numero)} a você`,
        corpo: t.titulo,
        atorId,
        // No máximo um aviso por dia se a pessoa for tirada e posta de novo.
        referencia: `tarefa:${t.id}:${hojeSP()}`,
      })),
    );
  });

export type Atribuicao = { id: string; numero: number; titulo: string; responsavel_id: string };

/** Importação de projeto: um aviso só para cada pessoa, com tudo o que ficou com ela. */
export const aoImportar = (dados: { importacaoId: string; projetoId: string; projetoNome: string; atorId: string; atribuicoes: Atribuicao[] }) =>
  seguro("uma importação", async () => {
    const porPessoa = new Map<string, Atribuicao[]>();
    for (const a of dados.atribuicoes) {
      if (a.responsavel_id !== dados.atorId) porPessoa.set(a.responsavel_id, [...(porPessoa.get(a.responsavel_id) ?? []), a]);
    }
    if (!porPessoa.size) return;
    const ator = await nomeDaConta(dados.atorId);
    await notificar(
      [...porPessoa].map(([contaId, lista]) => {
        const [primeira] = lista;
        const uma = lista.length === 1;
        const mais = lista.length > 4 ? ` e mais ${lista.length - 4}` : "";
        return {
          contaId,
          tipo: "atribuicao",
          titulo: uma ? `${ator} atribuiu ${codigo(primeira.numero)} a você` : `${ator} atribuiu ${lista.length} tarefas a você`,
          corpo: uma
            ? primeira.titulo
            : `Em ${dados.projetoNome}: ${lista.slice(0, 4).map((a) => `${codigo(a.numero)} ${a.titulo}`).join("; ")}${mais}.`,
          link: uma ? linkDaTarefa({ id: primeira.id, projeto_id: dados.projetoId }) : `/org/projetos/${dados.projetoId}`,
          atorId: dados.atorId,
          origemTipo: "tarefa",
          origemId: primeira.id,
          projetoId: dados.projetoId,
          referencia: `importacao:${dados.importacaoId}`,
        };
      }),
    );
  });

/** A tarefa passou para "concluída": avisa quem pediu e quem ficou livre para começar. */
export const aoConcluir = (tarefaId: string, atorId: string) =>
  seguro("uma conclusão", async () => {
    const db = createAdminClient();
    const [[t], ator] = await Promise.all([tarefas([tarefaId]), nomeDaConta(atorId)]);
    if (!t) return;
    const avisos: NovaNotificacao[] = [];
    if (t.solicitante_id) {
      avisos.push({
        ...daTarefa(t),
        contaId: t.solicitante_id,
        tipo: "concluida",
        titulo: `${ator} concluiu ${codigo(t.numero)}, que você pediu`,
        corpo: t.titulo,
        atorId,
        referencia: `tarefa:${t.id}:${hojeSP()}`,
      });
    }

    const { data: quemDepende, error } = await db.from("tarefa_dependencias").select("tarefa_id").eq("depende_de_id", tarefaId);
    if (error) throw error;
    const ids = (quemDepende ?? []).map((d) => d.tarefa_id as string);
    if (ids.length) {
      const { data: todas, error: erroDeps } = await db.from("tarefa_dependencias").select("tarefa_id, depende_de_id").in("tarefa_id", ids);
      if (erroDeps) throw erroDeps;
      const outras = [...new Set((todas ?? []).map((d) => d.depende_de_id as string))];
      const abertas = new Set((await tarefas(outras)).filter((x) => x.status !== "concluida").map((x) => x.id));
      for (const livre of await tarefas(ids)) {
        const aindaPresa = (todas ?? []).some((d) => d.tarefa_id === livre.id && abertas.has(d.depende_de_id as string));
        if (aindaPresa || livre.status === "concluida") continue;
        for (const contaId of executores(livre)) {
          avisos.push({
            ...daTarefa(livre),
            contaId,
            tipo: "liberada",
            titulo: `${codigo(livre.numero)} está liberada para começar`,
            corpo: `${livre.titulo} — ${codigo(t.numero)} foi concluída.`,
            atorId,
            referencia: `tarefa:${livre.id}:${hojeSP()}`,
          });
        }
      }
    }
    await notificar(avisos);
  });

type Onde =
  | { tipo: "pagina"; abaId: string; projetoId: string; titulo: string }
  /** `permitidos`: quem consegue abrir a pasta (nulo: toda a organização). */
  | { tipo: "documento"; documentoId: string; titulo: string; permitidos: Set<string> | null }
  | { tipo: "descricao"; tarefaId: string }
  | { tipo: "comentario"; tarefaId: string; comentarioId: string };

/** Menções "@" que apareceram neste salvamento. Devolve quem foi avisado. */
export async function aoMencionar(novo: Documento, antigo: Documento | null, onde: Onde, atorId: string, trecho: string): Promise<string[]> {
  const mencoes = mencoesNovas(novo, antigo);
  if (!mencoes.length) return [];
  await seguro("uma menção", async () => {
    const ator = await nomeDaConta(atorId);
    let lugar: { nome: string; link: (bid: string) => string; origemTipo: NovaNotificacao["origemTipo"]; origemId: string; projetoId?: string | null };
    if (onde.tipo === "pagina") {
      lugar = { nome: onde.titulo, link: (bid) => `/org/projetos/${onde.projetoId}/${onde.abaId}?bid=${bid}`, origemTipo: "pagina", origemId: onde.abaId, projetoId: onde.projetoId };
    } else if (onde.tipo === "documento") {
      lugar = { nome: onde.titulo, link: (bid) => `/org/documentos/${onde.documentoId}?bid=${bid}`, origemTipo: "documento", origemId: onde.documentoId };
    } else {
      const [t] = await tarefas([onde.tarefaId]);
      if (!t) return;
      lugar = {
        nome: `${onde.tipo === "comentario" ? "um comentário" : "a descrição"} de ${codigo(t.numero)}`,
        link: () => linkDaTarefa(t),
        origemTipo: onde.tipo === "comentario" ? "comentario" : "tarefa",
        origemId: onde.tipo === "comentario" ? onde.comentarioId : t.id,
        projetoId: t.projeto_id,
      };
    }
    // Documento em pasta restrita: não avisa quem não conseguiria abri-lo.
    const avisados = onde.tipo === "documento" && onde.permitidos ? mencoes.filter((m) => onde.permitidos!.has(m.contaId)) : mencoes;
    await notificar(
      avisados.map((m) => ({
        contaId: m.contaId,
        tipo: "mencao",
        titulo: `${ator} mencionou você em ${lugar.nome}`,
        corpo: trecho,
        link: lugar.link(m.bid),
        atorId,
        origemTipo: lugar.origemTipo,
        projetoId: lugar.projetoId,
        origemId: lugar.origemId,
        referencia: `${lugar.origemTipo}:${lugar.origemId}:${m.bid}`,
      })),
    );
  });
  return (onde.tipo === "documento" && onde.permitidos ? mencoes.filter((m) => onde.permitidos!.has(m.contaId)) : mencoes).map((m) => m.contaId);
}

/** Comentário novo: avisa solicitante e executores (quem foi mencionado já recebe o aviso da menção). */
export const aoComentar = (tarefaId: string, comentarioId: string, atorId: string, texto: string, mencionados: string[]) =>
  seguro("um comentário", async () => {
    const [[t], ator] = await Promise.all([tarefas([tarefaId]), nomeDaConta(atorId)]);
    if (!t) return;
    const interessados = [...new Set([t.solicitante_id, ...executores(t)].filter((i): i is string => !!i))];
    await notificar(
      interessados
        .filter((c) => !mencionados.includes(c))
        .map((contaId) => ({
          contaId,
          tipo: "comentario",
          titulo: `${ator} comentou em ${codigo(t.numero)}`,
          corpo: texto,
          link: linkDaTarefa(t),
          atorId,
          origemTipo: "comentario",
          origemId: comentarioId,
          projetoId: t.projeto_id,
          referencia: `comentario:${comentarioId}`,
        })),
    );
  });

const somarDias = (data: string, dias: number) => new Date(Date.parse(`${data}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

/** Rotina diária: tarefas que vencem amanhã e as que atrasaram (uma vez por prazo). */
export async function avisarPrazos(hoje = hojeSP()): Promise<{ vencemAmanha: number; atrasadas: number; avisos: number }> {
  const amanha = somarDias(hoje, 1);
  const { data, error } = await createAdminClient()
    .from("tarefas")
    .select("id")
    .neq("status", "concluida")
    // Atrasos antigos (mais de 7 dias) ficam de fora, para a primeira execução não inundar ninguém.
    .gte("prazo", somarDias(hoje, -7))
    .lte("prazo", amanha)
    .neq("prazo", hoje)
    .limit(1000);
  if (error) throw error;
  const lista = await tarefas((data ?? []).map((t) => t.id as string));
  const avisos = lista.flatMap((t) => {
    const atrasada = t.prazo! < hoje;
    return executores(t).map(
      (contaId): NovaNotificacao => ({
        ...daTarefa(t),
        contaId,
        tipo: "prazo",
        titulo: atrasada ? `${codigo(t.numero)} está atrasada` : `${codigo(t.numero)} vence amanhã`,
        corpo: t.titulo,
        atorId: null,
        referencia: `tarefa:${t.id}:${atrasada ? "atrasada" : "amanha"}:${t.prazo}`,
      }),
    );
  });
  return {
    vencemAmanha: lista.filter((t) => t.prazo === amanha).length,
    atrasadas: lista.filter((t) => t.prazo! < hoje).length,
    avisos: await notificar(avisos),
  };
}
