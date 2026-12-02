"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { quemDaSessao } from "@/lib/projetos/acesso";
import { getSessao } from "@/lib/auth/sessao";
import { formatarDataHora } from "@/lib/datas";
import { PAGINA } from "@/lib/limites";
import { listarArquivosDoProjeto, usoDoProjeto } from "@/lib/paginas/arquivos";
import type { Uso } from "@/lib/paginas/arquivos-tipos";
import { gravarColunas } from "@/lib/preferencias";
import { colunasValidas } from "@/lib/tabela";
import { criarPagina, criarVisao, TITULO_DA_VISAO, type TipoDeVisao, duplicarAba, excluirAba, listarLixeira, renomearAba, reordenarAbas, restaurarAba } from "@/lib/paginas/paginas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHOU = "Algo deu errado. Tente de novo em alguns minutos.";

// Server Actions são endpoints públicos: cada uma confere sessão e papel de novo.
async function exigirOrg() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/projetos");
  if (!sessao.podeOrg) redirect("/comunidade");
  return sessao;
}

export type RetornoAba = { erro?: string; id?: string };

async function tentar(rotulo: string, fazer: () => Promise<RetornoAba>): Promise<RetornoAba> {
  try {
    const r = await fazer();
    if (!r.erro) revalidatePath("/org/projetos", "layout");
    return r;
  } catch (erro) {
    console.error(`Falha ao ${rotulo}:`, erro);
    return { erro: FALHOU };
  }
}

export async function criarPaginaAction(projetoId: string): Promise<RetornoAba> {
  const sessao = await exigirOrg();
  if (!UUID.test(projetoId)) return { erro: "Projeto inválido." };
  return tentar("criar a página", async () => {
    const id = await criarPagina(projetoId, sessao.conta.id);
    return id ? { id } : { erro: "Projeto não encontrado." };
  });
}

export async function criarVisaoAction(projetoId: string, tipo: TipoDeVisao): Promise<RetornoAba> {
  const sessao = await exigirOrg();
  if (!UUID.test(projetoId)) return { erro: "Projeto inválido." };
  if (typeof tipo !== "string" || !Object.hasOwn(TITULO_DA_VISAO, tipo)) return { erro: "Tipo de aba inválido." };
  return tentar("criar a aba", async () => {
    const r = await criarVisao(projetoId, sessao.conta.id, tipo);
    if (r === "sem_projeto") return { erro: "Projeto não encontrado." };
    if (r === "sem_migracao") return { erro: "Falta rodar no banco a migração das abas (20261214120000_abas_de_visao.sql)." };
    return { id: r.id };
  });
}

export async function renomearAbaAction(id: string, titulo: string): Promise<RetornoAba> {
  await exigirOrg();
  const nome = typeof titulo === "string" ? titulo.trim() : "";
  if (!UUID.test(id)) return { erro: "Aba inválida." };
  if (!nome) return { erro: "Dê um nome à página." };
  if (nome.length > PAGINA.tituloMaxCaracteres) return { erro: `O nome pode ter no máximo ${PAGINA.tituloMaxCaracteres} caracteres.` };
  return tentar("renomear a aba", async () => ((await renomearAba(id, nome)) ? {} : { erro: "Aba não encontrada." }));
}

export async function reordenarAbasAction(projetoId: string, ids: string[]): Promise<RetornoAba> {
  await exigirOrg();
  if (!UUID.test(projetoId) || !Array.isArray(ids) || ids.length > 100 || ids.some((i) => typeof i !== "string" || !UUID.test(i))) {
    return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  }
  return tentar("reordenar as abas", async () => {
    await reordenarAbas(projetoId, ids);
    return {};
  });
}

export async function duplicarAbaAction(id: string): Promise<RetornoAba> {
  const sessao = await exigirOrg();
  if (!UUID.test(id)) return { erro: "Aba inválida." };
  return tentar("duplicar a aba", async () => {
    const nova = await duplicarAba(id, await quemDaSessao(sessao));
    return nova ? { id: nova } : { erro: "Aba não encontrada." };
  });
}

export async function excluirAbaAction(id: string): Promise<RetornoAba> {
  await exigirOrg();
  if (!UUID.test(id)) return { erro: "Aba inválida." };
  return tentar("excluir a aba", async () => {
    await excluirAba(id);
    return {};
  });
}

export type ItemDaLixeira = { id: string; titulo: string; excluidaEm: string };

export async function listarLixeiraAction(projetoId: string): Promise<{ itens: ItemDaLixeira[] } | { erro: string }> {
  await exigirOrg();
  if (!UUID.test(projetoId)) return { erro: "Projeto inválido." };
  try {
    const itens = await listarLixeira(projetoId);
    // A data já sai formatada no horário de Brasília.
    return { itens: itens.map((i) => ({ id: i.id, titulo: i.titulo, excluidaEm: formatarDataHora(i.excluidoEm) })) };
  } catch (erro) {
    console.error("Falha ao listar a lixeira:", erro);
    return { erro: FALHOU };
  }
}

export async function restaurarAbaAction(id: string): Promise<RetornoAba> {
  const sessao = await exigirOrg();
  if (!UUID.test(id)) return { erro: "Aba inválida." };
  return tentar("restaurar a aba", async () => {
    const r = await restaurarAba(id, await quemDaSessao(sessao));
    if (r === "ja_tem_visao") return { erro: "O projeto já tem uma aba deste tipo. Exclua a atual antes de restaurar esta." };
    return r ? { id } : { erro: "Esta aba não está mais na lixeira." };
  });
}

export type ItemDeArquivo = { id: string; nome: string; tamanho: number; pagina: string | null; enviadoEm: string };

export async function listarArquivosAction(projetoId: string): Promise<{ uso: Uso; itens: ItemDeArquivo[] } | { erro: string }> {
  await exigirOrg();
  if (!UUID.test(projetoId)) return { erro: "Projeto inválido." };
  try {
    const [uso, arquivos] = await Promise.all([usoDoProjeto(projetoId), listarArquivosDoProjeto(projetoId)]);
    return {
      uso,
      itens: arquivos.map(({ criadoEm, ...a }) => ({ ...a, enviadoEm: formatarDataHora(criadoEm) })),
    };
  } catch (erro) {
    console.error("Falha ao listar os arquivos do projeto:", erro);
    return { erro: FALHOU };
  }
}

/** Guarda quais colunas da Tabela do projeto a pessoa quer ver. */
export async function salvarColunasAction(projetoId: string, colunas: string[]): Promise<{ erro?: string }> {
  const sessao = await exigirOrg();
  if (!UUID.test(projetoId) || !Array.isArray(colunas) || colunas.length > 20) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  try {
    const ok = await gravarColunas(sessao.conta.id, projetoId, colunasValidas(colunas));
    // Sem a tabela no banco, a escolha vale só nesta visita.
    return ok ? {} : { erro: "Falta rodar no banco a migração das abas (20261214120000_abas_de_visao.sql); a escolha vale só agora." };
  } catch (erro) {
    console.error("Falha ao guardar as colunas da tabela:", erro);
    return { erro: FALHOU };
  }
}
