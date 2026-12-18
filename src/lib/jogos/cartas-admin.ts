import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Administração dos pacotes e cartas dos jogos (só admins chegam aqui; quem chama confere).
// Nada é apagado: carta ou pacote "desativado" some do jogo e pode voltar.

const db = () => createAdminClient();

export type PacoteAdmin = { slug: string; nome: string; descricao: string | null; ativo: boolean; ordem: number; pautas: number; respostas: number; desativadas: number };
export type CartaAdmin = { id: number; tipo: "pauta" | "resposta"; texto: string; lacunas: number; ativa: boolean };

export const MAX_TEXTO_CARTA = 200;
export const MAX_LACUNAS = 3;

/**
 * "___" ou mais sublinhados viram a lacuna padrão "____"; espaços sobrando saem.
 * Quebras de linha ficam (aparecem na carta), com no máximo uma linha em branco seguida.
 */
export function normalizarTexto(texto: string) {
  return texto
    .replace(/_{3,}/g, "____")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((linha) => linha.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

/**
 * Chave para comparar cartas: sem acento, sem pontuação, sem diferença de maiúscula e espaço.
 * "Uma ata de 47 páginas." e "uma ata de 47 paginas" viram a mesma chave.
 */
export function chaveDaCarta(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/_{3,}/g, " _ ")
    .replace(/[^a-z0-9_]+/g, " ")
    .trim();
}

export type Repetida = { repetida: true; pacote: string; nomeDoPacote: string; texto: string; ativa: boolean };

/** Procura uma carta igual (mesmo tipo, mesma chave) em qualquer pacote do jogo, ativa ou não. */
async function acharRepetida(tipo: "pauta" | "resposta", texto: string, ignorarId?: number): Promise<Repetida | null> {
  const chave = chaveDaCarta(texto);
  const [cartas, pacotes] = await Promise.all([
    db().from("cartas").select("id, pacote, texto, ativa").eq("tipo", tipo).limit(20000),
    db().from("cartas_pacotes").select("slug, nome"),
  ]);
  if (cartas.error) throw cartas.error;
  if (pacotes.error) throw pacotes.error;
  const igual = (cartas.data ?? []).find((c) => c.id !== ignorarId && chaveDaCarta(c.texto) === chave);
  if (!igual) return null;
  const nome = (pacotes.data ?? []).find((p) => p.slug === igual.pacote)?.nome ?? igual.pacote;
  return { repetida: true, pacote: igual.pacote, nomeDoPacote: nome, texto: igual.texto, ativa: igual.ativa };
}

/** Cria uma carta, se não houver outra igual em nenhum pacote. */
export async function criarCarta(pacote: string, tipo: "pauta" | "resposta", texto: string): Promise<"ok" | Repetida> {
  const repetida = await acharRepetida(tipo, texto);
  if (repetida) return repetida;
  const { error } = await db().from("cartas").insert({ pacote, tipo, texto, lacunas: tipo === "pauta" ? contarLacunas(texto) : 0 });
  if (error?.code === "23505") return { repetida: true, pacote, nomeDoPacote: pacote, texto, ativa: true };
  if (error) throw error;
  return "ok";
}

export async function editarCarta(id: number, texto: string, tipo: "pauta" | "resposta"): Promise<"ok" | Repetida> {
  const repetida = await acharRepetida(tipo, texto, id);
  if (repetida) return repetida;
  const { error } = await db().from("cartas").update({ texto, lacunas: tipo === "pauta" ? contarLacunas(texto) : 0 }).eq("id", id);
  if (error?.code === "23505") return { repetida: true, pacote: "", nomeDoPacote: "este pacote", texto, ativa: true };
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
