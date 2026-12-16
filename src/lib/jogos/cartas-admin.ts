import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Administração dos pacotes e cartas dos jogos (só admins chegam aqui; quem chama confere).
// Nada é apagado: carta ou pacote "desativado" some do jogo e pode voltar.

const db = () => createAdminClient();

export type PacoteAdmin = { slug: string; nome: string; descricao: string | null; ativo: boolean; ordem: number; pautas: number; respostas: number; desativadas: number };
export type CartaAdmin = { id: number; tipo: "pauta" | "resposta"; texto: string; lacunas: number; ativa: boolean };

export const MAX_TEXTO_CARTA = 200;
export const MAX_LACUNAS = 3;

/** "___" ou mais sublinhados viram a lacuna padrão "____"; espaços sobrando saem. */
export function normalizarTexto(texto: string) {
  return texto.replace(/_{3,}/g, "____").replace(/\s+/g, " ").trim();
}
export const contarLacunas = (texto: string) => (texto.match(/____/g) ?? []).length;

function slugDe(nome: string) {
  return (
    nome
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\+18/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "pacote"
  );
}

export async function listarPacotesAdmin(jogo = "plenario"): Promise<PacoteAdmin[]> {
  const [pacotes, cartas] = await Promise.all([
    db().from("cartas_pacotes").select("slug, nome, descricao, ativo, ordem").eq("jogo", jogo).order("ordem").order("nome"),
    db().from("cartas").select("pacote, tipo, ativa").limit(20000),
  ]);
  if (pacotes.error) throw pacotes.error;
  if (cartas.error) throw cartas.error;
  const contagem = new Map<string, { pautas: number; respostas: number; desativadas: number }>();
  for (const c of cartas.data ?? []) {
    const n = contagem.get(c.pacote) ?? { pautas: 0, respostas: 0, desativadas: 0 };
    if (!c.ativa) n.desativadas++;
    else if (c.tipo === "pauta") n.pautas++;
    else n.respostas++;
    contagem.set(c.pacote, n);
  }
  return (pacotes.data ?? []).map((p) => ({ ...p, ...(contagem.get(p.slug) ?? { pautas: 0, respostas: 0, desativadas: 0 }) }));
}

export async function pacoteAdmin(slug: string) {
  const { data, error } = await db().from("cartas_pacotes").select("slug, nome, descricao, ativo, ordem").eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data as Omit<PacoteAdmin, "pautas" | "respostas" | "desativadas"> | null;
}

export async function cartasDoPacoteAdmin(slug: string): Promise<CartaAdmin[]> {
  const { data, error } = await db().from("cartas").select("id, tipo, texto, lacunas, ativa").eq("pacote", slug).order("tipo").order("id", { ascending: false }).limit(5000);
  if (error) throw error;
  return (data ?? []) as CartaAdmin[];
}

export async function criarPacote(dados: { nome: string; descricao: string | null; maisDe18: boolean }, jogo = "plenario") {
  const nome = dados.maisDe18 && !dados.nome.includes("+18") ? `${dados.nome} (+18)` : dados.nome;
  const base = slugDe(dados.nome);
  const { data: maior } = await db().from("cartas_pacotes").select("ordem").order("ordem", { ascending: false }).limit(1).maybeSingle();
  const ordem = ((maior?.ordem as number | undefined) ?? 0) + 1;
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const { error } = await db().from("cartas_pacotes").insert({ slug, jogo, nome, descricao: dados.descricao, ordem });
    if (!error) return slug;
    if (error.code !== "23505") throw error;
  }
  throw new Error("Não achei um identificador livre para o pacote.");
}

export async function editarPacote(slug: string, dados: { nome: string; descricao: string | null }) {
  const { error } = await db().from("cartas_pacotes").update(dados).eq("slug", slug);
  if (error) throw error;
}

export async function definirPacoteAtivo(slug: string, ativo: boolean) {
  const { error } = await db().from("cartas_pacotes").update({ ativo }).eq("slug", slug);
  if (error) throw error;
}

/** Cria uma carta. Devolve "repetida" se o pacote já tem uma igual. */
export async function criarCarta(pacote: string, tipo: "pauta" | "resposta", texto: string): Promise<"ok" | "repetida"> {
  const { error } = await db().from("cartas").insert({ pacote, tipo, texto, lacunas: tipo === "pauta" ? contarLacunas(texto) : 0 });
  if (error?.code === "23505") return "repetida";
  if (error) throw error;
  return "ok";
}

export async function editarCarta(id: number, texto: string, tipo: "pauta" | "resposta"): Promise<"ok" | "repetida"> {
  const { error } = await db().from("cartas").update({ texto, lacunas: tipo === "pauta" ? contarLacunas(texto) : 0 }).eq("id", id);
  if (error?.code === "23505") return "repetida";
  if (error) throw error;
  return "ok";
}

export async function cartaPorId(id: number) {
  const { data, error } = await db().from("cartas").select("id, pacote, tipo, ativa").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as { id: number; pacote: string; tipo: "pauta" | "resposta"; ativa: boolean } | null;
}

export async function definirCartaAtiva(id: number, ativa: boolean) {
  const { error } = await db().from("cartas").update({ ativa }).eq("id", id);
  if (error) throw error;
}

/** Apaga a carta de vez. Salas em andamento não quebram: o estado da sala guarda o texto das cartas. */
export async function excluirCarta(id: number) {
  const { error } = await db().from("cartas").delete().eq("id", id);
  if (error) throw error;
}
