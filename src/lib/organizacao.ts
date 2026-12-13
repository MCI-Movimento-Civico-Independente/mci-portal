import "server-only";
import { cache } from "react";
import { ocultosDaSessao } from "@/lib/projetos/acesso";
import { createAdminClient } from "@/lib/supabase/admin";
import { calcularProgresso, type Progresso } from "./progresso";
import { todasAsLinhas } from "@/lib/supabase/paginar";
import { tarefasParaProgresso, type TarefaContada } from "./progresso-servidor";

export type ComiteBasico = { slug: string; nome: string };
export type ProjetoBasico = { id: string; nome: string; comite_slug: string; status: "ativo" | "arquivado" };

export type ComiteResumo = ComiteBasico & { projetosAtivos: number; tarefasAbertas: number };

export type ProjetoResumo = ProjetoBasico & {
  descricao: string | null;
  criado_em: string;
  tarefasAbertas: number;
  tarefasTotal: number;
  progresso: Progresso;
};

type ProjetoSemContas = Omit<ProjetoResumo, "tarefasAbertas" | "tarefasTotal" | "progresso">;

// Mesmo modelo de acesso das tarefas: quem chama já conferiu o papel da sessão.

/** Memoizada por requisição (o layout e a página do projeto pedem a mesma lista). */
export const comitesBasicos = cache(async (): Promise<ComiteBasico[]> => {
  const { data, error } = await createAdminClient().from("comites_org").select("slug, nome").order("ordem");
  if (error) throw error;
  return (data ?? []) as ComiteBasico[];
});

/** Os projetos que a pessoa logada pode ver (os restritos a outros comitês ficam de fora). */
export const projetosBasicos = cache(async (): Promise<ProjetoBasico[]> => {
  const [{ data, error }, ocultos] = await Promise.all([
    createAdminClient().from("projetos").select("id, nome, comite_slug, status").order("nome"),
    ocultosDaSessao(),
  ]);
  if (error) throw error;
  return ((data ?? []) as ProjetoBasico[]).filter((p) => !ocultos.has(p.id));
});

const emAberto = (tarefas: TarefaContada[]) => tarefas.filter((t) => t.status !== "concluida").length;

function separar(tarefas: TarefaContada[], chave: "comite_slug" | "projeto_id") {
  const mapa = new Map<string, TarefaContada[]>();
  for (const t of tarefas) {
    const k = t[chave];
    if (k) mapa.set(k, [...(mapa.get(k) ?? []), t]);
  }
  return mapa;
}

/** O que o cartão e o cabeçalho de um projeto mostram sobre as tarefas dele. */
const resumo = (tarefas: TarefaContada[]) => ({
  tarefasAbertas: emAberto(tarefas),
  tarefasTotal: tarefas.length,
  progresso: calcularProgresso(tarefas),
});

/**
 * Os comitês com projetos ativos e tarefas em aberto (o Início). Lê só as tarefas de primeiro
 * nível que ainda estão abertas, e só duas colunas: não precisa das concluídas nem das subtarefas.
 */
export async function comitesComResumo(): Promise<ComiteResumo[]> {
  const [comites, projetos, abertas, ocultos] = await Promise.all([comitesBasicos(), projetosBasicos(), tarefasAbertasPorComite(), ocultosDaSessao()]);
  // As tarefas de projetos restritos não entram nas contas de quem não os vê.
  const contas = new Map<string, number>();
  for (const t of abertas) {
    if (!t.comite_slug || (t.projeto_id && ocultos.has(t.projeto_id))) continue;
    contas.set(t.comite_slug, (contas.get(t.comite_slug) ?? 0) + 1);
  }
  return comites.map((c) => ({
    ...c,
    projetosAtivos: projetos.filter((p) => p.comite_slug === c.slug && p.status === "ativo").length,
    tarefasAbertas: contas.get(c.slug) ?? 0,
  }));
}

async function tarefasAbertasPorComite() {
  const db = createAdminClient();
  return todasAsLinhas<{ comite_slug: string | null; projeto_id: string | null }>((de, ate) =>
    db.from("tarefas").select("comite_slug, projeto_id").is("pai_id", null).neq("status", "concluida").order("id").range(de, ate),
  );
}

export async function projetosComResumo(comiteSlug?: string): Promise<ProjetoResumo[]> {
  let consulta = createAdminClient()
    .from("projetos")
    .select("id, nome, comite_slug, status, descricao, criado_em")
    .order("status")
    .order("nome");
  if (comiteSlug) consulta = consulta.eq("comite_slug", comiteSlug);
  const [{ data, error }, tarefas, ocultos] = await Promise.all([consulta, tarefasParaProgresso(), ocultosDaSessao()]);
  if (error) throw error;
  const porProjeto = separar(tarefas, "projeto_id");
  return ((data ?? []) as ProjetoSemContas[]).filter((p) => !ocultos.has(p.id)).map((p) => ({ ...p, ...resumo(porProjeto.get(p.id) ?? []) }));
}

export async function criarProjeto(
  criadoPor: string,
  dados: { comite_slug: string; nome: string; descricao: string | null; restrito_ao_comite?: string | null },
) {
  // Sem restrição, o campo nem vai no pedido (o banco antigo continua funcionando).
  const { restrito_ao_comite: restrito, ...resto } = dados;
  const { error } = await createAdminClient()
    .from("projetos")
    .insert({ ...resto, ...(restrito ? { restrito_ao_comite: restrito } : {}), criado_por: criadoPor });
  if (error) throw error;
}

export async function atualizarProjeto(id: string, dados: { nome: string; descricao: string | null }): Promise<boolean> {
  const { data, error } = await createAdminClient().from("projetos").update(dados).eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

export async function mudarStatusProjeto(id: string, status: "ativo" | "arquivado"): Promise<boolean> {
  const { data, error } = await createAdminClient().from("projetos").update({ status }).eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/**
 * Um projeto sem a contagem de tarefas: o suficiente para o cabeçalho e para conferir que existe.
 * Memoizada por requisição, então o layout e a página do projeto fazem uma leitura só.
 */
export const projetoSimples = cache(async (id: string): Promise<(ProjetoBasico & { descricao: string | null; criado_em: string }) | null> => {
  const { data, error } = await createAdminClient().from("projetos").select("id, nome, comite_slug, status, descricao, criado_em").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || (await ocultosDaSessao()).has(id)) return null;
  return data as ProjetoBasico & { descricao: string | null; criado_em: string };
});

/** Um projeto com a contagem de tarefas de primeiro nível. */
export async function projetoPorId(id: string): Promise<ProjetoResumo | null> {
  const { data, error } = await createAdminClient()
    .from("projetos")
    .select("id, nome, comite_slug, status, descricao, criado_em")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data || (await ocultosDaSessao()).has(id)) return null;
  const tarefas = await tarefasParaProgresso({ coluna: "projeto_id", valores: [id] });
  return { ...(data as ProjetoSemContas), ...resumo(tarefas) };
}
