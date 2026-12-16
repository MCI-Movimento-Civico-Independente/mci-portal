"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auditar } from "@/lib/admin";
import { getSessao } from "@/lib/auth/sessao";
import {
  cartaPorId,
  contarLacunas,
  criarCarta,
  criarPacote,
  definirCartaAtiva,
  definirPacoteAtivo,
  editarCarta,
  excluirCarta,
  editarPacote,
  MAX_LACUNAS,
  MAX_TEXTO_CARTA,
  normalizarTexto,
  pacoteAdmin,
  type Repetida,
} from "@/lib/jogos/cartas-admin";

// Pacotes e cartas dos jogos. Server Actions são endpoints públicos: cada uma confere que a sessão é de um admin.

export type EstadoCartas = { erro?: string; ok?: boolean; n?: number };

const SLUG = /^[a-z0-9-]{1,40}$/;
const ERRO = { erro: "Algo deu errado. Tente de novo em alguns minutos." };

async function exigirAdmin() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/admin/cartas");
  if (!sessao.souAdmin) redirect("/org");
  return sessao;
}

const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

function revalidar(slug?: string) {
  revalidatePath("/org/admin/cartas");
  if (slug) revalidatePath(`/org/admin/cartas/${slug}`);
  revalidatePath("/comunidade/jogos", "layout");
}

function avisoDeRepetida(r: Repetida) {
  return `Essa carta já existe no pacote "${r.nomeDoPacote.replace(/\s*\(\+18\)\s*/, "")}"${r.ativa ? "" : " (desativada)"}: "${r.texto}"`;
}

/** Confere o texto de uma carta e devolve o texto limpo ou o erro. */
function validarCarta(tipo: string, bruto: string): { texto: string; tipo: "pauta" | "resposta" } | { erro: string } {
  if (tipo !== "pauta" && tipo !== "resposta") return { erro: "Escolha se é pauta ou resposta." };
  const t = normalizarTexto(bruto);
  if (!t) return { erro: "Escreva o texto da carta." };
  if (t.length > MAX_TEXTO_CARTA) return { erro: `A carta pode ter no máximo ${MAX_TEXTO_CARTA} caracteres.` };
  const lacunas = contarLacunas(t);
  if (tipo === "pauta" && lacunas === 0) return { erro: "A pauta precisa de pelo menos uma lacuna: escreva ____ (quatro sublinhados) onde entra a resposta." };
  if (tipo === "pauta" && lacunas > MAX_LACUNAS) return { erro: `A pauta pode ter no máximo ${MAX_LACUNAS} lacunas.` };
  if (tipo === "resposta" && lacunas > 0) return { erro: "Resposta não tem lacuna. Tire os ____ do texto." };
  return { texto: t, tipo };
}

export async function criarPacoteAction(anterior: EstadoCartas, form: FormData): Promise<EstadoCartas> {
  const sessao = await exigirAdmin();
  const nome = texto(form.get("nome")).replace(/\s+/g, " ");
  const descricao = texto(form.get("descricao")).slice(0, 300) || null;
  const maisDe18 = form.get("maisDe18") === "on";
  if (!nome) return { erro: "Dê um nome ao pacote." };
  if (nome.length > 60) return { erro: "O nome pode ter no máximo 60 caracteres." };
  let slug: string;
  try {
    slug = await criarPacote({ nome, descricao, maisDe18 });
    await auditar(sessao.conta.id, "pacote_de_cartas_criado", slug, { nome, maisDe18 });
  } catch (erro) {
    console.error("Falha ao criar pacote de cartas:", erro);
    return ERRO;
  }
  revalidar();
  redirect(`/org/admin/cartas/${slug}`);
}

export async function editarPacoteAction(slug: string, _anterior: EstadoCartas, form: FormData): Promise<EstadoCartas> {
  await exigirAdmin();
  if (!SLUG.test(slug)) return { erro: "Pacote inválido." };
  let nome = texto(form.get("nome")).replace(/\s+/g, " ");
  const descricao = texto(form.get("descricao")).slice(0, 300) || null;
  const maisDe18 = form.get("maisDe18") === "on";
  nome = nome.replace(/\s*\(\+18\)\s*/g, " ").trim();
  if (!nome) return { erro: "Dê um nome ao pacote." };
  if (nome.length > 60) return { erro: "O nome pode ter no máximo 60 caracteres." };
  try {
    await editarPacote(slug, { nome: maisDe18 ? `${nome} (+18)` : nome, descricao });
  } catch (erro) {
    console.error("Falha ao editar pacote de cartas:", erro);
    return ERRO;
  }
  revalidar(slug);
  return { ok: true };
}

export async function alternarPacoteAction(slug: string, ativo: boolean): Promise<void> {
  const sessao = await exigirAdmin();
  if (!SLUG.test(slug)) return;
  try {
    await definirPacoteAtivo(slug, ativo);
    await auditar(sessao.conta.id, ativo ? "pacote_de_cartas_ativado" : "pacote_de_cartas_desativado", slug);
  } catch (erro) {
    console.error("Falha ao mudar pacote de cartas:", erro);
    return;
  }
  revalidar(slug);
}

export async function criarCartaAction(pacote: string, anterior: EstadoCartas, form: FormData): Promise<EstadoCartas> {
  await exigirAdmin();
  if (!SLUG.test(pacote)) return { erro: "Pacote inválido." };
  const v = validarCarta(texto(form.get("tipo")), texto(form.get("texto")));
  if ("erro" in v) return v;
  try {
    if (!(await pacoteAdmin(pacote))) return { erro: "Esse pacote não existe mais." };
    const r = await criarCarta(pacote, v.tipo, v.texto);
    if (r !== "ok") return { erro: avisoDeRepetida(r) };
  } catch (erro) {
    console.error("Falha ao criar carta:", erro);
    return ERRO;
  }
  revalidar(pacote);
  return { ok: true, n: (anterior.n ?? 0) + 1 };
}

export async function editarCartaAction(id: number, _anterior: EstadoCartas, form: FormData): Promise<EstadoCartas> {
  await exigirAdmin();
  if (!Number.isInteger(id) || id <= 0) return { erro: "Carta inválida." };
  try {
    const carta = await cartaPorId(id);
    if (!carta) return { erro: "Essa carta não existe mais." };
    const v = validarCarta(carta.tipo, texto(form.get("texto")));
    if ("erro" in v) return v;
    const r = await editarCarta(id, v.texto, carta.tipo);
    if (r !== "ok") return { erro: avisoDeRepetida(r) };
    revalidar(carta.pacote);
  } catch (erro) {
    console.error("Falha ao editar carta:", erro);
    return ERRO;
  }
  return { ok: true };
}

export async function alternarCartaAction(id: number, ativa: boolean): Promise<void> {
  await exigirAdmin();
  if (!Number.isInteger(id) || id <= 0) return;
  try {
    const carta = await cartaPorId(id);
    if (!carta) return;
    await definirCartaAtiva(id, ativa);
    revalidar(carta.pacote);
  } catch (erro) {
    console.error("Falha ao mudar carta:", erro);
  }
}

export async function excluirCartaAction(id: number): Promise<void> {
  const sessao = await exigirAdmin();
  if (!Number.isInteger(id) || id <= 0) return;
  try {
    const carta = await cartaPorId(id);
    if (!carta) return;
    await excluirCarta(id);
    await auditar(sessao.conta.id, "carta_excluida", String(id), { pacote: carta.pacote, tipo: carta.tipo });
    revalidar(carta.pacote);
  } catch (erro) {
    console.error("Falha ao excluir carta:", erro);
  }
}
