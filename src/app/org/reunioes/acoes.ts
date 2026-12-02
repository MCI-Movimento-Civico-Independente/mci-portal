"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import { cancelarReuniao, criarReuniao, editarReuniao, responderReuniao, type Resultado } from "@/lib/reunioes/servidor";
import { LIMITE_REUNIAO, validarReuniao } from "@/lib/reunioes/tipos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHOU = "Algo deu errado. Tente de novo em alguns minutos.";

/** Server Actions são endpoints públicos: confere de novo o login e o papel. */
async function exigirOrg() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/calendario");
  if (!sessao.podeOrg) redirect("/comunidade");
  return { contaId: sessao.conta.id, souAdmin: sessao.souAdmin };
}

async function executar(fazer: () => Promise<Resultado>): Promise<{ id?: string; erro?: string }> {
  try {
    const r = await fazer();
    if (!r.erro) revalidatePath("/org", "layout");
    return r;
  } catch (erro) {
    console.error("Falha na reunião:", erro);
    return { erro: FALHOU };
  }
}

/** Cria (sem `id`) ou altera uma reunião. */
export async function salvarReuniaoAction(id: string | null, bruto: unknown): Promise<{ id?: string; erro?: string }> {
  const quem = await exigirOrg();
  if (id !== null && !UUID.test(id)) return { erro: "Reunião não encontrada." };
  const v = validarReuniao(bruto);
  if ("erro" in v) return v;
  return executar(() => (id ? editarReuniao(quem, id, v.dados) : criarReuniao(quem, v.dados)));
}

export async function cancelarReuniaoAction(id: string, motivo: string): Promise<{ erro?: string }> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || typeof motivo !== "string") return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  if (motivo.trim().length > LIMITE_REUNIAO.motivo) return { erro: `O motivo pode ter no máximo ${LIMITE_REUNIAO.motivo} caracteres.` };
  return executar(() => cancelarReuniao(quem, id, motivo.trim()));
}

export async function responderReuniaoAction(id: string, resposta: string): Promise<{ erro?: string }> {
  const quem = await exigirOrg();
  if (!UUID.test(id) || (resposta !== "vou" && resposta !== "nao_vou")) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  return executar(() => responderReuniao(quem.contaId, id, resposta));
}
