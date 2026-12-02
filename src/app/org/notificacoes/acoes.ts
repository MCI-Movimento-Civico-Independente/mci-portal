"use server";

import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import { salvarPreferencia } from "@/lib/notificacoes/servidor";
import { ehTipo } from "@/lib/notificacoes/tipos";

export async function salvarPreferenciaAction(tipo: string, portal: boolean, telegram: boolean): Promise<{ erro?: string }> {
  // Server Actions são endpoints públicos: confere de novo. Cada pessoa só muda as próprias.
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/notificacoes");
  if (!sessao.podeOrg) redirect("/comunidade");
  if (!ehTipo(tipo) || typeof portal !== "boolean" || typeof telegram !== "boolean") return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  try {
    await salvarPreferencia(sessao.conta.id, tipo, { portal, telegram });
    return {};
  } catch (erro) {
    console.error("Falha ao salvar a preferência:", erro);
    return { erro: "Não deu para salvar. Tente de novo." };
  }
}
