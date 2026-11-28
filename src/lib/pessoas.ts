import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PessoaDaOrg } from "./pessoas-tipos";

const APROVADOS = ["aprovado", "aceito"];

/** Comitês de cada conta, pelos dados do bot (pedidos aprovados e coordenação). Falha não derruba. */
async function comitesPorConta(contas: string[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>();
  try {
    const db = createAdminClient();
    const ident = await db.from("identidades").select("conta_id, externo_id").eq("provedor", "telegram").in("conta_id", contas);
    if (ident.error) throw ident.error;
    const contaDe = new Map((ident.data ?? []).map((i) => [String(i.externo_id), i.conta_id as string]));
    const telegram = [...contaDe.keys()].filter((i) => /^\d+$/.test(i));
    if (!telegram.length) return saida;
    const [comites, pedidos] = await Promise.all([
      db.from("comites").select("slug, nome, coordenador_id"),
      db.from("pedidos_comite").select("telegram_id, comite, status").in("telegram_id", telegram).in("status", APROVADOS),
    ]);
    if (comites.error) throw comites.error;
    if (pedidos.error) throw pedidos.error;
    const nomes = new Map((comites.data ?? []).map((c) => [c.slug as string, c.nome as string]));
    const juntar = (externo: string, nome: string) => {
      const conta = contaDe.get(externo);
      if (conta && !saida.get(conta)?.includes(nome)) saida.set(conta, [...(saida.get(conta) ?? []), nome]);
    };
    for (const p of pedidos.data ?? []) juntar(String(p.telegram_id), nomes.get(p.comite as string) ?? (p.comite as string));
    for (const c of comites.data ?? []) if (c.coordenador_id) juntar(String(c.coordenador_id), c.nome as string);
  } catch (erro) {
    console.error("Falha ao buscar os comitês das pessoas:", erro);
  }
  return saida;
}

/** Todas as pessoas da organização; com projeto, marca quem participa dele e as põe primeiro. */
export async function pessoasDaOrg(projetoId: string | null): Promise<PessoaDaOrg[]> {
  const db = createAdminClient();
  const contas = await db.from("contas").select("id, nome, papel").in("papel", ["organizacao", "admin"]).order("nome");
  if (contas.error) throw contas.error;
  const ids = (contas.data ?? []).map((c) => c.id as string);
  const [niveis, abertas, doProjeto, comites] = await Promise.all([
    db.from("perfil_xp").select("conta_id, nivel, nivel_nome").in("conta_id", ids),
    db.from("tarefas").select("responsavel_id, executores_extra").neq("status", "concluida").limit(5000),
    projetoId
      ? db.from("tarefas").select("id, solicitante_id, responsavel_id, executores_extra").eq("projeto_id", projetoId).limit(2000)
      : Promise.resolve({ data: [], error: null }),
    comitesPorConta(ids),
  ]);
  if (abertas.error) throw abertas.error;
  if (doProjeto.error) throw doProjeto.error;

  type Linha = { id?: string; solicitante_id?: string | null; responsavel_id: string | null; executores_extra: string[] | null };
  const participantes = new Set<string>();
  const contar = (t: Linha) => [t.solicitante_id, t.responsavel_id, ...(t.executores_extra ?? [])].forEach((i) => i && participantes.add(i));
  const principais = (doProjeto.data ?? []) as Linha[];
  principais.forEach(contar);
  if (principais.length) {
    // As subtarefas não têm projeto próprio: vêm pela tarefa original.
    const subs = await db
      .from("tarefas")
      .select("solicitante_id, responsavel_id, executores_extra")
      .in("pai_id", principais.slice(0, 200).map((t) => t.id!));
    if (subs.error) throw subs.error;
    ((subs.data ?? []) as Linha[]).forEach(contar);
  }

  const quantas = new Map<string, number>();
  for (const t of (abertas.data ?? []) as Linha[]) {
    for (const i of new Set([t.responsavel_id, ...(t.executores_extra ?? [])])) if (i) quantas.set(i, (quantas.get(i) ?? 0) + 1);
  }
  const nivelDe = new Map((niveis.data ?? []).map((n) => [n.conta_id as string, { numero: n.nivel as number, nome: n.nivel_nome as string | null }]));

  return (contas.data ?? [])
    .map((c) => ({
      id: c.id as string,
      nome: (c.nome as string | null)?.trim() || "Membro",
      papel: (c.papel === "admin" ? "Admin" : "Organização") as PessoaDaOrg["papel"],
      nivel: nivelDe.get(c.id as string) ?? null,
      comites: comites.get(c.id as string) ?? [],
      tarefasAbertas: quantas.get(c.id as string) ?? 0,
      participa: participantes.has(c.id as string),
    }))
    .sort((a, b) => Number(b.participa) - Number(a.participa) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Os ids são todos de pessoas com acesso à organização? */
export async function saoDaOrg(ids: string[]): Promise<boolean> {
  if (!ids.length) return true;
  const { data, error } = await createAdminClient().from("contas").select("id").in("id", ids).in("papel", ["organizacao", "admin"]);
  if (error) throw error;
  return (data?.length ?? 0) === new Set(ids).size;
}

/** Nome de cada conta, para o texto puro de comentários, descrições e páginas. */
export async function nomesDasContas(ids: string[]): Promise<(id: string) => string> {
  if (!ids.length) return () => "pessoa";
  const { data, error } = await createAdminClient().from("contas").select("id, nome").in("id", ids);
  if (error) throw error;
  const mapa = new Map((data ?? []).map((c) => [c.id as string, (c.nome as string | null)?.trim() || "Membro"]));
  return (id) => mapa.get(id) ?? "pessoa";
}
