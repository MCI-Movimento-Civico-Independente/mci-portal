"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import type { Previa } from "@/lib/importacao/analise";
import { LIMITE_IMPORTACAO } from "@/lib/importacao/formato";
import { catalogos, conferir, importar, type Entrada } from "@/lib/importacao/servidor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHOU = "Algo deu errado e nada foi importado. Tente de novo em alguns minutos.";

/** Server Actions são endpoints públicos: confere de novo o login e o papel. */
async function exigirOrg() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/projetos/importar");
  if (!sessao.podeOrg) redirect("/comunidade");
  return sessao.conta.id;
}

/** O que vem do navegador não é confiável: só passa o que tem o formato esperado. */
function lerEntrada(bruto: unknown): Entrada | null {
  const e = bruto as Partial<Entrada> | null;
  if (!e || typeof e.texto !== "string" || e.texto.length > LIMITE_IMPORTACAO.texto * 2) return null;
  if (e.destino !== null && !(typeof e.destino === "string" && UUID.test(e.destino))) return null;
  const responsaveis = Object.entries(e.responsaveis ?? {}).slice(0, LIMITE_IMPORTACAO.tarefas);
  if (responsaveis.some(([, v]) => typeof v !== "string")) return null;
  return {
    texto: e.texto,
    destino: e.destino,
    comite: typeof e.comite === "string" ? e.comite : null,
    responsaveis: Object.fromEntries(responsaveis),
    semRepetir: e.semRepetir !== false,
  };
}

export async function conferirImportacaoAction(bruto: unknown): Promise<{ previa: Previa } | { erros: string[] }> {
  await exigirOrg();
  const entrada = lerEntrada(bruto);
  if (!entrada) return { erros: ["Não deu para entender o pedido. Atualize a página e tente de novo."] };
  try {
    const r = await conferir(entrada, await catalogos());
    return "erros" in r ? r : { previa: r.previa };
  } catch (erro) {
    console.error("Falha ao conferir a importação:", erro);
    return { erros: ["Algo deu errado. Tente de novo em alguns minutos."] };
  }
}

export async function importarAction(id: string, bruto: unknown, avisar: boolean): Promise<{ projetoId: string } | { erros: string[] }> {
  const contaId = await exigirOrg();
  const entrada = lerEntrada(bruto);
  if (!entrada || typeof id !== "string" || !UUID.test(id)) return { erros: ["Não deu para entender o pedido. Atualize a página e tente de novo."] };
  try {
    const r = await importar(contaId, id, entrada, avisar === true);
    if ("projetoId" in r) revalidatePath("/org", "layout");
    return r;
  } catch (erro) {
    console.error("Falha ao importar o projeto:", erro);
    return { erros: [FALHOU] };
  }
}
