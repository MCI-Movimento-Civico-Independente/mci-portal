import "server-only";
import { cache } from "react";
import type { Quem } from "@/lib/auth/projetos";
import { getSessao } from "@/lib/auth/sessao";
import { COORDENACAO_GERAL } from "@/lib/comites/regras";
import { createAdminClient } from "@/lib/supabase/admin";

// Projetos restritos: com `restrito_ao_comite` preenchido, só membros do comitê, admins e quem está
// no Comitê de Coordenação (que acompanha o trabalho de todos) veem o projeto e tudo dentro dele. Aqui mora a regra; o resto do código pergunta "quais projetos esta
// pessoa NÃO vê?" (a lista costuma ser vazia ou bem curta) e filtra por ela.

const SEM_COLUNA = "42703";

/** Ids dos projetos que a pessoa não pode ver. Admin e Comitê de Coordenação não têm nenhum. Sem a migração, ninguém tem. */
export const ocultosDe = cache(async (contaId: string, souAdmin: boolean): Promise<ReadonlySet<string>> => {
  if (souAdmin) return new Set();
  const db = createAdminClient();
  const [projetos, membros] = await Promise.all([
    db.from("projetos").select("id, restrito_ao_comite").not("restrito_ao_comite", "is", null).limit(5000),
    db.from("comite_membros").select("comite_slug").eq("conta_id", contaId),
  ]);
  if (projetos.error) {
    if (projetos.error.code === SEM_COLUNA) return new Set();
    throw projetos.error;
  }
  if (membros.error) throw membros.error;
  const meus = new Set((membros.data ?? []).map((m) => m.comite_slug as string));
  if (meus.has(COORDENACAO_GERAL)) return new Set();
  return new Set((projetos.data ?? []).filter((p) => !meus.has(p.restrito_ao_comite as string)).map((p) => p.id as string));
});

/** Os projetos ocultos da pessoa logada (vazio se não há sessão: contextos do sistema veem tudo). */
export async function ocultosDaSessao(): Promise<ReadonlySet<string>> {
  const sessao = await getSessao();
  return sessao ? ocultosDe(sessao.conta.id, sessao.souAdmin) : new Set();
}

/** O "quem" das regras de vínculo, já com os projetos que a pessoa não vê. */
export async function quemDaSessao(sessao: { conta: { id: string }; podeOrg: boolean; souAdmin: boolean }): Promise<Quem> {
  return { contaId: sessao.conta.id, podeOrg: sessao.podeOrg, ocultos: await ocultosDe(sessao.conta.id, sessao.souAdmin) };
}

type ComProjeto = { projeto_id: string | null; pai_id?: string | null };

/** Projeto efetivo: o da tarefa ou, nas subtarefas sem projeto próprio, o da tarefa original. */
export async function projetosEfetivos<T extends ComProjeto>(linhas: T[]): Promise<Map<T, string | null>> {
  const faltam = [...new Set(linhas.map((t) => (t.projeto_id ? null : (t.pai_id ?? null))).filter((i): i is string => !!i))];
  const dosPais = new Map<string, string | null>();
  if (faltam.length) {
    const { data, error } = await createAdminClient().from("tarefas").select("id, projeto_id").in("id", faltam);
    if (error) throw error;
    for (const p of data ?? []) dosPais.set(p.id as string, p.projeto_id as string | null);
  }
  return new Map(linhas.map((t) => [t, t.projeto_id ?? (t.pai_id ? (dosPais.get(t.pai_id) ?? null) : null)]));
}

/** Tira das linhas as tarefas de projetos que a pessoa não vê. */
export async function soVisiveis<T extends ComProjeto>(linhas: T[], ocultos: ReadonlySet<string>): Promise<T[]> {
  if (!ocultos.size || !linhas.length) return linhas;
  const efetivo = await projetosEfetivos(linhas);
  return linhas.filter((t) => {
    const p = efetivo.get(t);
    return !p || !ocultos.has(p);
  });
}

/** A tarefa existe e está num projeto que a pessoa não vê? */
export async function tarefaOculta(tarefaId: string, ocultos: ReadonlySet<string>): Promise<boolean> {
  if (!ocultos.size) return false;
  const { data, error } = await createAdminClient().from("tarefas").select("id, projeto_id, pai_id").eq("id", tarefaId).maybeSingle();
  if (error) throw error;
  if (!data) return false;
  return (await soVisiveis([data as { projeto_id: string | null; pai_id: string | null }], ocultos)).length === 0;
}

// ---------- configuração do projeto ----------

/** O comitê a que o projeto é restrito (nulo: toda a organização). Sem a migração, nulo. */
export async function restricaoDoProjeto(projetoId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().from("projetos").select("restrito_ao_comite").eq("id", projetoId).maybeSingle();
  if (error) {
    if (error.code === SEM_COLUNA) return null;
    throw error;
  }
  return (data?.restrito_ao_comite as string | null | undefined) ?? null;
}

/** Comitê de cada projeto restrito (só os restritos aparecem). Sem a migração, vazio. */
export async function restritosDe(): Promise<Map<string, string>> {
  const { data, error } = await createAdminClient().from("projetos").select("id, restrito_ao_comite").not("restrito_ao_comite", "is", null).limit(5000);
  if (error) {
    if (error.code === SEM_COLUNA) return new Map();
    throw error;
  }
  return new Map((data ?? []).map((p) => [p.id as string, p.restrito_ao_comite as string]));
}

/**
 * Texto do erro se a pessoa não puder restringir a este comitê (ele precisa existir, e não-admin
 * só restringe a um comitê de que faz parte: senão se trancaria para fora). Nulo se pode.
 */
export async function erroAoRestringir(comite: string, quem: { contaId: string; souAdmin: boolean }): Promise<string | null> {
  const db = createAdminClient();
  const { data, error } = await db.from("comites_org").select("slug").eq("slug", comite).maybeSingle();
  if (error) throw error;
  if (!data) return "Comitê não encontrado.";
  if (quem.souAdmin) return null;
  // Quem está na coordenação continua vendo tudo, então não tem como se trancar para fora.
  const m = await db.from("comite_membros").select("comite_slug").eq("conta_id", quem.contaId).in("comite_slug", [comite, COORDENACAO_GERAL]);
  if (m.error) throw m.error;
  return m.data?.length ? null : "Você só pode restringir a um comitê de que faz parte.";
}

/** Muda "quem pode ver". Quem vê o projeto pode mudar. */
export async function definirRestricao(
  projetoId: string,
  comite: string | null,
  quem: { contaId: string; souAdmin: boolean },
): Promise<{ erro?: string }> {
  const db = createAdminClient();
  if ((await ocultosDe(quem.contaId, quem.souAdmin)).has(projetoId)) return { erro: "Projeto não encontrado." };
  if (comite) {
    const erro = await erroAoRestringir(comite, quem);
    if (erro) return { erro };
  }
  const { data, error } = await db.from("projetos").update({ restrito_ao_comite: comite }).eq("id", projetoId).select("id");
  if (error) {
    if (error.code === SEM_COLUNA) return { erro: "Falta rodar no banco a migração dos projetos restritos (20261216120000_projetos_restritos.sql)." };
    throw error;
  }
  return data?.length ? {} : { erro: "Projeto não encontrado." };
}
