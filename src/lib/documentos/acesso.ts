import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { comitesExigidos, podeVerPasta, type Pasta } from "./tipos";

// Pastas restritas a um comitê: só membros dele e admins veem. A restrição vale também para as
// pastas e os documentos de dentro. Quem chama já conferiu o login e o papel de organização.

export type Acesso = { contaId: string; souAdmin: boolean; comites: Set<string> };
export type QuemDoc = { contaId: string; souAdmin: boolean };

export async function acessoDe(quem: QuemDoc): Promise<Acesso> {
  const { data, error } = await createAdminClient().from("comite_membros").select("comite_slug").eq("conta_id", quem.contaId);
  if (error) throw error;
  return { contaId: quem.contaId, souAdmin: quem.souAdmin, comites: new Set((data ?? []).map((m) => m.comite_slug as string)) };
}

const COLUNAS = "id, nome, pai_id, posicao, comite_slug, edicao_admin";
type LinhaPasta = Pasta & { excluido_em?: string | null };

/** Todas as pastas (as excluídas só quando pedido: a Lixeira precisa do caminho de origem). */
export async function todasAsPastas(comExcluidas = false): Promise<(Pasta & { excluido_em: string | null })[]> {
  let consulta = createAdminClient().from("doc_pastas").select(`${COLUNAS}, excluido_em`).order("posicao").order("nome").limit(5000);
  if (!comExcluidas) consulta = consulta.is("excluido_em", null);
  const { data, error } = await consulta;
  if (error) throw error;
  return (data ?? []) as unknown as (LinhaPasta & { excluido_em: string | null })[];
}

/** Pastas que a pessoa vê (e o comitê exigido de cada uma já resolvido). */
export const pastasVisiveis = (pastas: Pasta[], acesso: Acesso) => pastas.filter((p) => podeVerPasta(pastas, p.id, acesso));

/**
 * Quem pode ver uma pasta: nulo se for livre (toda a organização); senão os ids de quem tem
 * acesso (admins mais os membros de todos os comitês exigidos). Usado para não avisar de menção
 * quem não conseguiria abrir o documento.
 */
export async function quemVe(pastas: Pasta[], pastaId: string | null): Promise<Set<string> | null> {
  const exigidos = comitesExigidos(pastas, pastaId);
  if (!exigidos.length) return null;
  const db = createAdminClient();
  const [admins, membros] = await Promise.all([
    db.from("contas").select("id").eq("papel", "admin"),
    db.from("comite_membros").select("comite_slug, conta_id").in("comite_slug", exigidos),
  ]);
  if (admins.error) throw admins.error;
  if (membros.error) throw membros.error;
  const porComite = exigidos.map((c) => new Set((membros.data ?? []).filter((m) => m.comite_slug === c).map((m) => m.conta_id as string)));
  const dentroDeTodos = [...porComite[0]].filter((id) => porComite.every((s) => s.has(id)));
  return new Set([...(admins.data ?? []).map((a) => a.id as string), ...dentroDeTodos]);
}
