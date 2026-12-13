import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { podeGerirMembros, podeNomearCoordenacao, type PapeisNosComites } from "./regras";

// Membros dos comitês do portal (tabela comite_membros). Quem chama já conferiu a sessão e o
// papel na organização; quem pode MEXER numa lista é conferido por `podeGerir`.

export type PapelNoComite = "coordenador" | "membro";

export type Situacao = {
  id: string;
  nome: string;
  /** Entra no portal. */
  acesso: boolean;
  /** Tem Telegram ligado à conta. */
  telegram: boolean;
};

export type Membro = Situacao & { comite: string; papel: PapelNoComite };

/** Nome, acesso ao portal e Telegram de cada conta. */
export async function situacaoDasContas(ids: string[]): Promise<Map<string, Situacao>> {
  if (!ids.length) return new Map();
  const db = createAdminClient();
  const [contas, ident] = await Promise.all([
    db.from("contas").select("id, nome, papel").in("id", ids),
    db.from("identidades").select("conta_id").eq("provedor", "telegram").in("conta_id", ids),
  ]);
  if (contas.error) throw contas.error;
  if (ident.error) throw ident.error;
  const comTelegram = new Set((ident.data ?? []).map((i) => i.conta_id as string));
  return new Map(
    (contas.data ?? []).map((c) => [
      c.id as string,
      {
        id: c.id as string,
        nome: (c.nome as string | null)?.trim() || "Sem nome",
        acesso: c.papel === "organizacao" || c.papel === "admin",
        telegram: comTelegram.has(c.id as string),
      },
    ]),
  );
}

export async function vinculos(): Promise<{ comite: string; contaId: string; papel: PapelNoComite }[]> {
  const { data, error } = await createAdminClient().from("comite_membros").select("comite_slug, conta_id, papel").limit(5000);
  if (error) throw error;
  return (data ?? []).map((l) => ({ comite: l.comite_slug as string, contaId: l.conta_id as string, papel: l.papel as PapelNoComite }));
}

/** Todos os membros, coordenadores primeiro e depois por nome. */
export async function listarMembros(): Promise<Membro[]> {
  const lista = await vinculos();
  const pessoas = await situacaoDasContas([...new Set(lista.map((v) => v.contaId))]);
  return lista
    .flatMap((v) => {
      const p = pessoas.get(v.contaId);
      return p ? [{ ...p, comite: v.comite, papel: v.papel }] : [];
    })
    .sort((a, b) => Number(b.papel === "coordenador") - Number(a.papel === "coordenador") || a.nome.localeCompare(b.nome, "pt-BR"));
}

export type Quem = { contaId: string; souAdmin: boolean };

export async function papelNoComite(comite: string, contaId: string): Promise<PapelNoComite | null> {
  const { data, error } = await createAdminClient()
    .from("comite_membros")
    .select("papel")
    .eq("comite_slug", comite)
    .eq("conta_id", contaId)
    .maybeSingle();
  if (error) throw error;
  return (data?.papel as PapelNoComite | undefined) ?? null;
}

/** Os papéis de quem está agindo, lidos do banco (as regras estão em ./regras). */
export async function papeisDe(quem: Quem): Promise<PapeisNosComites> {
  const { data, error } = await createAdminClient().from("comite_membros").select("comite_slug").eq("conta_id", quem.contaId).eq("papel", "coordenador");
  if (error) throw error;
  return { souAdmin: quem.souAdmin, coordena: (data ?? []).map((l) => l.comite_slug as string) };
}

export const podeGerir = async (comite: string, quem: Quem) => podeGerirMembros(comite, await papeisDe(quem));

/** Contas pelo nome que ainda não estão no comitê. */
export async function buscarContas(comite: string, busca: string): Promise<Situacao[]> {
  // Só letras, números, espaço e . _ - entram no filtro.
  const termo = busca.replace(/[^\p{L}\p{N}\s._-]/gu, "").trim().slice(0, 60);
  if (termo.length < 2) return [];
  const db = createAdminClient();
  const [achadas, jaEstao] = await Promise.all([
    db.from("contas").select("id").ilike("nome", `%${termo}%`).order("nome").limit(60),
    db.from("comite_membros").select("conta_id").eq("comite_slug", comite),
  ]);
  if (achadas.error) throw achadas.error;
  if (jaEstao.error) throw jaEstao.error;
  const dentro = new Set((jaEstao.data ?? []).map((l) => l.conta_id as string));
  const ids = (achadas.data ?? []).map((c) => c.id as string).filter((id) => !dentro.has(id)).slice(0, 20);
  const pessoas = await situacaoDasContas(ids);
  return ids.flatMap((id) => pessoas.get(id) ?? []);
}

type Resultado = { erro?: string };
const SO_CARGO = "Só a coordenação geral ou um admin mexe em quem coordena o comitê.";
const SEM_PERMISSAO = "Só a coordenação do comitê ou a coordenação geral mexe nesta lista.";

export async function adicionarMembro(quem: Quem, comite: string, contaId: string, papel: PapelNoComite): Promise<Resultado> {
  const papeis = await papeisDe(quem);
  if (!podeGerirMembros(comite, papeis)) return { erro: SEM_PERMISSAO };
  if (papel === "coordenador" && !podeNomearCoordenacao(papeis)) return { erro: SO_CARGO };
  if (!(await situacaoDasContas([contaId])).has(contaId)) return { erro: "Conta não encontrada." };
  const { error } = await createAdminClient().from("comite_membros").insert({ comite_slug: comite, conta_id: contaId, papel });
  if (error?.code === "23505") return { erro: "Essa pessoa já está no comitê." };
  if (error?.code === "23503") return { erro: "Comitê não encontrado." };
  if (error) throw error;
  return {};
}

export async function removerMembro(quem: Quem, comite: string, contaId: string): Promise<Resultado> {
  const papeis = await papeisDe(quem);
  if (!podeGerirMembros(comite, papeis)) return { erro: SEM_PERMISSAO };
  if (!podeNomearCoordenacao(papeis) && (await papelNoComite(comite, contaId)) === "coordenador") return { erro: SO_CARGO };
  const { error } = await createAdminClient().from("comite_membros").delete().eq("comite_slug", comite).eq("conta_id", contaId);
  if (error) throw error;
  return {};
}

export async function mudarPapelNoComite(quem: Quem, comite: string, contaId: string, papel: PapelNoComite): Promise<Resultado> {
  if (!podeNomearCoordenacao(await papeisDe(quem))) return { erro: SO_CARGO };
  const { error } = await createAdminClient().from("comite_membros").update({ papel }).eq("comite_slug", comite).eq("conta_id", contaId);
  if (error) throw error;
  return {};
}


export type PessoaDaLista = { id: string; nome: string; acesso: boolean; telegram: boolean; desde: string | null };

/** Quem aparece na lateral: quem tem acesso à organização e quem já está em algum comitê. */
export async function pessoasDaLista(vinculosDosComites: { contaId: string }[]): Promise<PessoaDaLista[]> {
  const db = createAdminClient();
  const [org, ident] = await Promise.all([
    db.from("contas").select("id").in("papel", ["organizacao", "admin"]).limit(2000),
    db.from("identidades").select("conta_id").eq("provedor", "telegram").limit(5000),
  ]);
  if (org.error) throw org.error;
  const ids = [...new Set([...(org.data ?? []).map((c) => c.id as string), ...vinculosDosComites.map((v) => v.contaId)])];
  const situacoes = await situacaoDasContas(ids);
  const comTelegram = new Set((ident.error ? [] : (ident.data ?? [])).map((i) => i.conta_id as string));
  const entrada = await db.from("contas").select("id, criado_em").in("id", ids);
  const desde = new Map((entrada.error ? [] : (entrada.data ?? [])).map((c) => [c.id as string, (c.criado_em as string | null) ?? null]));
  return [...situacoes.values()]
    .map((s) => ({ id: s.id, nome: s.nome, acesso: s.acesso, telegram: s.telegram || comTelegram.has(s.id), desde: desde.get(s.id) ?? null }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Busca por nome em todas as contas (para quem ainda não está na lista da lateral). */
export async function buscarPessoas(busca: string): Promise<PessoaDaLista[]> {
  const termo = busca.replace(/[^\p{L}\p{N}\s._-]/gu, "").trim().slice(0, 60);
  if (termo.length < 2) return [];
  const { data, error } = await createAdminClient().from("contas").select("id").ilike("nome", `%${termo}%`).order("nome").limit(20);
  if (error) throw error;
  const situacoes = await situacaoDasContas((data ?? []).map((c) => c.id as string));
  return [...situacoes.values()].map((s) => ({ id: s.id, nome: s.nome, acesso: s.acesso, telegram: s.telegram, desde: null }));
}
