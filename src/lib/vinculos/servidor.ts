import "server-only";
import { podeVerProjeto, type Quem } from "@/lib/auth/projetos";
import type { Documento } from "@/lib/editor/documento";
import { mencoesDePessoas } from "@/lib/editor/bid";
import { nomesDasContas, saoDaOrg } from "@/lib/pessoas";
import { calcularProgresso } from "@/lib/progresso";
import { tarefasParaProgresso } from "@/lib/progresso-servidor";
import { acessoDe, todasAsPastas } from "@/lib/documentos/acesso";
import { podeVerPasta } from "@/lib/documentos/tipos";
import { createAdminClient } from "@/lib/supabase/admin";
import { extrairReferencias, idsCitados, type Referencia, type Rotulo } from "./referencias";
import { codigo, temAcesso, type GrupoVinculo, type TarefaVinculo, type TipoRef, type Vinculos } from "./tipos";

/**
 * Todas as tarefas e grupos pedidos numa consulta só (função portal_vinculos no banco); com
 * grupos, o progresso deles é calculado à parte, pela mesma função do resto do portal.
 */
export async function buscarVinculos(tarefas: string[], grupos: string[], quem: Quem): Promise<Vinculos> {
  const saida: Vinculos = { tarefas: {}, grupos: {} };
  if (!tarefas.length && !grupos.length) return saida;
  const { data, error } = await createAdminClient().rpc("portal_vinculos", { p_tarefas: tarefas, p_grupos: grupos });
  if (error) throw error;
  const r = data as { tarefas: TarefaVinculo[]; grupos: Omit<GrupoVinculo, "progresso">[] };
  for (const t of r.tarefas) {
    saida.tarefas[t.id] = podeVerProjeto(quem, t.projeto_id) ? { ...t, numero: Number(t.numero) } : { semAcesso: true };
  }
  const visiveis = r.grupos.filter((g) => podeVerProjeto(quem, g.projeto_id));
  const dosGrupos = visiveis.length ? await tarefasParaProgresso({ coluna: "grupo_id", valores: visiveis.map((g) => g.id) }) : [];
  for (const g of r.grupos) {
    saida.grupos[g.id] = visiveis.includes(g)
      ? { ...g, progresso: calcularProgresso(dosGrupos.filter((t) => t.grupo_id === g.id)) }
      : { semAcesso: true };
  }
  return saida;
}

/**
 * Citações NOVAS da página (as que não estavam na versão gravada) precisam existir e ser de
 * projetos que a pessoa vê. As antigas passam: uma tarefa excluída não trava o salvamento.
 */
export async function citacoesValidas(novo: Documento, antigo: Documento | null, quem: Quem): Promise<boolean> {
  const agora = idsCitados(novo);
  const antes = idsCitados(antigo);
  const tarefas = [...agora.tarefa].filter((id) => !antes.tarefa.has(id));
  const grupos = [...agora.grupo].filter((id) => !antes.grupo.has(id));
  const antigas = new Set(mencoesDePessoas(antigo).map((m) => m.contaId));
  const pessoas = [...new Set(mencoesDePessoas(novo).map((m) => m.contaId))].filter((id) => !antigas.has(id));
  const [v, daOrg] = await Promise.all([buscarVinculos(tarefas, grupos, quem), saoDaOrg(pessoas)]);
  return daOrg && tarefas.every((id) => temAcesso(v.tarefas[id])) && grupos.every((id) => temAcesso(v.grupos[id]));
}

/** Nomes para o texto de busca e para os trechos do "Mencionada em". */
export async function rotulosDe(doc: Documento, quem: Quem) {
  const ids = idsCitados(doc);
  const [v, nome] = await Promise.all([
    buscarVinculos([...ids.tarefa], [...ids.grupo], quem),
    nomesDasContas([...new Set(mencoesDePessoas(doc).map((m) => m.contaId))]),
  ]);
  return (tipo: TipoRef | "pessoa", id: string) => {
    if (tipo === "pessoa") return nome(id);
    if (tipo === "grupo") {
      const g = v.grupos[id];
      return temAcesso(g) ? g.nome : "grupo removido";
    }
    const t = v.tarefas[id];
    return temAcesso(t) ? `${codigo(t.numero)} ${t.titulo}` : "tarefa removida";
  };
}

const chave = (r: Pick<Referencia, "tipo" | "refId" | "blocoId">) => `${r.tipo}:${r.refId}:${r.blocoId}`;

type Alvo = { tabela: "paginas_referencias" | "documentos_referencias"; coluna: "aba_id" | "documento_id" };
const DA_PAGINA: Alvo = { tabela: "paginas_referencias", coluna: "aba_id" };
export const DO_DOCUMENTO: Alvo = { tabela: "documentos_referencias", coluna: "documento_id" };

/** Grava só o que mudou nas citações de uma página (ou de um documento). */
export async function sincronizarReferencias(donoId: string, doc: Documento, rotulo: Rotulo, alvo: Alvo = DA_PAGINA) {
  const db = createAdminClient();
  const novas = extrairReferencias(doc, rotulo);
  const { data, error } = await db.from(alvo.tabela).select("tipo, ref_id, bloco_id, trecho").eq(alvo.coluna, donoId);
  if (error) throw error;
  const gravadas = new Map(
    (data ?? []).map((l) => [chave({ tipo: l.tipo as TipoRef, refId: l.ref_id as string, blocoId: l.bloco_id as string }), l.trecho as string]),
  );

  const querida = new Set(novas.map(chave));
  for (const velha of [...gravadas.keys()].filter((k) => !querida.has(k))) {
    const [tipo, refId, blocoId] = velha.split(":");
    const r = await db.from(alvo.tabela).delete().eq(alvo.coluna, donoId).eq("tipo", tipo).eq("ref_id", refId).eq("bloco_id", blocoId);
    if (r.error) throw r.error;
  }
  const mudadas = novas.filter((n) => gravadas.get(chave(n)) !== n.trecho);
  if (mudadas.length) {
    const r = await db
      .from(alvo.tabela)
      .upsert(mudadas.map((n) => ({ [alvo.coluna]: donoId, tipo: n.tipo, ref_id: n.refId, bloco_id: n.blocoId, trecho: n.trecho })));
    if (r.error) throw r.error;
  }
}

/** Onde a citação está: uma página de projeto ou um documento (projetoId e abaId nulos). */
export type Mencao = {
  projetoId: string | null;
  abaId: string | null;
  documentoId: string | null;
  pagina: string;
  blocoId: string;
  trecho: string;
};

/** Páginas e documentos (não excluídos) que citam a tarefa ou o grupo. */
export async function mencoesDe(tipo: TipoRef, refId: string, quem: Quem & { souAdmin?: boolean }): Promise<Mencao[]> {
  const db = createAdminClient();
  const [paginas, documentos] = await Promise.all([
    db
      .from("paginas_referencias")
      .select("bloco_id, trecho, aba:projeto_abas!aba_id(id, titulo, projeto_id, posicao, excluido_em)")
      .eq("tipo", tipo)
      .eq("ref_id", refId)
      .limit(100),
    db
      .from("documentos_referencias")
      .select("bloco_id, trecho, doc:documentos!documento_id(id, titulo, pasta_id, excluido_em)")
      .eq("tipo", tipo)
      .eq("ref_id", refId)
      .limit(100),
  ]);
  if (paginas.error) throw paginas.error;
  // Sem a migração de Documentos, só as páginas aparecem.
  const semDocumentos = documentos.error && ["PGRST205", "42P01", "PGRST200"].includes(documentos.error.code ?? "");
  if (documentos.error && !semDocumentos) throw documentos.error;

  type LinhaP = { bloco_id: string; trecho: string; aba: { id: string; titulo: string; projeto_id: string; excluido_em: string | null } };
  const dePaginas = (paginas.data as unknown as LinhaP[])
    .filter((l) => !l.aba.excluido_em && podeVerProjeto(quem, l.aba.projeto_id))
    .map((l): Mencao => ({ projetoId: l.aba.projeto_id, abaId: l.aba.id, documentoId: null, pagina: l.aba.titulo, blocoId: l.bloco_id, trecho: l.trecho }));

  type LinhaD = { bloco_id: string; trecho: string; doc: { id: string; titulo: string; pasta_id: string | null; excluido_em: string | null } };
  const linhasD = ((documentos.data ?? []) as unknown as LinhaD[]).filter((l) => !l.doc.excluido_em);
  let deDocumentos: Mencao[] = [];
  if (linhasD.length && quem.podeOrg) {
    const [acesso, pastas] = await Promise.all([acessoDe({ contaId: quem.contaId, souAdmin: quem.souAdmin ?? false }), todasAsPastas()]);
    deDocumentos = linhasD
      .filter((l) => podeVerPasta(pastas, l.doc.pasta_id, acesso))
      .map((l): Mencao => ({ projetoId: null, abaId: null, documentoId: l.doc.id, pagina: l.doc.titulo, blocoId: l.bloco_id, trecho: l.trecho }));
  }
  return [...dePaginas, ...deDocumentos].sort((a, b) => a.pagina.localeCompare(b.pagina, "pt-BR"));
}
