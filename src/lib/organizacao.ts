import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { calcularProgresso, type Progresso } from "./progresso";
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

export async function comitesBasicos(): Promise<ComiteBasico[]> {
  const { data, error } = await createAdminClient().from("comites_org").select("slug, nome").order("ordem");
  if (error) throw error;
  return (data ?? []) as ComiteBasico[];
}

export async function projetosBasicos(): Promise<ProjetoBasico[]> {
  const { data, error } = await createAdminClient()
    .from("projetos")
    .select("id, nome, comite_slug, status")
    .order("nome");
  if (error) throw error;
  return (data ?? []) as ProjetoBasico[];
}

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

export async function comitesComResumo(): Promise<ComiteResumo[]> {
  const [comites, projetos, tarefas] = await Promise.all([comitesBasicos(), projetosBasicos(), tarefasParaProgresso()]);
  const porComite = separar(tarefas, "comite_slug");
  return comites.map((c) => ({
    ...c,
    projetosAtivos: projetos.filter((p) => p.comite_slug === c.slug && p.status === "ativo").length,
    tarefasAbertas: emAberto(porComite.get(c.slug) ?? []),
  }));
}

export async function projetosComResumo(comiteSlug?: string): Promise<ProjetoResumo[]> {
  let consulta = createAdminClient()
    .from("projetos")
    .select("id, nome, comite_slug, status, descricao, criado_em")
    .order("status")
    .order("nome");
  if (comiteSlug) consulta = consulta.eq("comite_slug", comiteSlug);
  const [{ data, error }, tarefas] = await Promise.all([consulta, tarefasParaProgresso()]);
  if (error) throw error;
  const porProjeto = separar(tarefas, "projeto_id");
  return ((data ?? []) as ProjetoSemContas[]).map((p) => ({ ...p, ...resumo(porProjeto.get(p.id) ?? []) }));
}

export async function criarProjeto(
  criadoPor: string,
  dados: { comite_slug: string; nome: string; descricao: string | null },
) {
  const { error } = await createAdminClient().from("projetos").insert({ ...dados, criado_por: criadoPor });
  if (error) throw error;
}

export async function mudarStatusProjeto(id: string, status: "ativo" | "arquivado"): Promise<boolean> {
  const { data, error } = await createAdminClient().from("projetos").update({ status }).eq("id", id).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** Um projeto com a contagem de tarefas de primeiro nível. */
export async function projetoPorId(id: string): Promise<ProjetoResumo | null> {
  const { data, error } = await createAdminClient()
    .from("projetos")
    .select("id, nome, comite_slug, status, descricao, criado_em")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const tarefas = await tarefasParaProgresso({ coluna: "projeto_id", valores: [id] });
  return { ...(data as ProjetoSemContas), ...resumo(tarefas) };
}
