"use server";

import { getSessao } from "@/lib/auth/sessao";
import { marcarBoasVindas } from "@/lib/boas-vindas";

/** Registra que a pessoa viu ou pulou as boas-vindas. Cada um marca só a própria conta. */
export async function concluirBoasVindasAction(): Promise<{ erro?: string }> {
  const sessao = await getSessao();
  if (!sessao?.podeOrg) return { erro: "Entre no portal de novo para continuar." };
  try {
    await marcarBoasVindas(sessao.conta.id);
    return {};
  } catch (erro) {
    console.error("Falha ao registrar as boas-vindas:", erro);
    return { erro: "Não deu para salvar. Tente de novo." };
  }
}
