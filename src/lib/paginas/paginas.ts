import "server-only";
import { ocultosDaSessao } from "@/lib/projetos/acesso";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Quem } from "@/lib/auth/projetos";
import { mencoesNovas, renovarBids } from "@/lib/editor/bid";
import type { Documento, No } from "@/lib/editor/documento";
import { aoMencionar } from "@/lib/notificacoes/eventos";
import { citacoesValidas, rotulosDe, sincronizarReferencias } from "@/lib/vinculos/servidor";
import { PAGINA } from "@/lib/limites";
import { sincronizarArquivos, trazerAnexos, usoDoProjeto } from "./arquivos";
import type { Uso } from "./arquivos-tipos";
import type { Rotulo } from "@/lib/vinculos/referencias";
import { textoPagina, type AnexoCitado } from "./documento";
import { aplicarTrocas, type Troca } from "./trocas";

// Mesmo modelo de acesso do projeto: quem chama já conferiu o login e o papel.

export type TipoDeAba = "pagina" | "cronograma" | "tabela" | "calendario" | "visao_geral";
/** As abas que mostram as tarefas do projeto (não têm conteúdo próprio): uma de cada por projeto. */
export type TipoDeVisao = Exclude<TipoDeAba, "pagina">;
export const TITULO_DA_VISAO: Record<TipoDeVisao, string> = {
  visao_geral: "Visão geral",
  tabela: "Tabela",
  calendario: "Calendário",
  cronograma: "Cronograma",
};
export type Aba = { id: string; projeto_id: string; tipo: TipoDeAba; titulo: string; posicao: number };

const COLUNAS = "id, projeto_id, tipo, titulo, posicao";

export async function listarAbas(projetoId: string): Promise<Aba[]> {
  // Projeto restrito a outro comitê: sem abas, como se não existisse.
  if ((await ocultosDaSessao()).has(projetoId)) return [];
  const { data, error } = await createAdminClient()
    .from("projeto_abas")
    .select(COLUNAS)
    .eq("projeto_id", projetoId)
    .is("excluido_em", null)
    .order("posicao")
    .order("criado_em");
  if (error) {
    // Migração ainda não aplicada: o projeto abre só com o quadro, em vez de quebrar.
    if (error.code === "PGRST205" || error.code === "42P01") {
      console.error("As tabelas de abas não existem: rode a migração 20261203120000_projeto_abas_paginas.sql.");
      return [];
    }
    throw error;
  }
  return (data ?? []) as Aba[];
}

/** A aba, se existir e não tiver sido excluída. */
export async function abaPorId(id: string): Promise<Aba | null> {
  const { data, error } = await createAdminClient()
    .from("projeto_abas")
    .select(COLUNAS)
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (error) throw error;
  const aba = data as Aba | null;
  return aba && (await ocultosDaSessao()).has(aba.projeto_id) ? null : aba;
}

/** Grava a ordem das abas: a posição é o índice na lista. */
async function gravarOrdem(ids: string[]) {
  const db = createAdminClient();
  for (const [posicao, id] of ids.entries()) {
    const { error } = await db.from("projeto_abas").update({ posicao }).eq("id", id);
    if (error) throw error;
  }
}

async function inserirPagina(
  aba: { projeto_id: string; titulo: string; posicao: number; criado_por: string },
  conteudo?: { conteudo: Documento; conteudo_texto: string; arquivos: string[] },
): Promise<string> {
  const db = createAdminClient();
  const { data, error } = await db.from("projeto_abas").insert({ ...aba, tipo: "pagina" }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  const { error: erroPagina } = await db
    .from("projeto_paginas")
    .insert({ aba_id: id, atualizado_por: aba.criado_por, ...conteudo });
  if (erroPagina) {
    await db.from("projeto_abas").delete().eq("id", id);
    throw erroPagina;
  }
  return id;
}

export async function criarPagina(projetoId: string, autorId: string): Promise<string | null> {
  if ((await ocultosDaSessao()).has(projetoId)) return null;
  const { data, error } = await createAdminClient().from("projetos").select("id").eq("id", projetoId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const abas = await listarAbas(projetoId);
  const posicao = abas.reduce((m, a) => Math.max(m, a.posicao + 1), 0);
  return inserirPagina({ projeto_id: projetoId, titulo: "Nova página", posicao, criado_por: autorId });
}

/**
 * Uma aba de visão do projeto (Visão geral, Tabela, Calendário ou Cronograma): só uma de cada
 * por projeto, então devolve a que já existe. Não tem conteúdo próprio; o que ela mostra são as
 * tarefas.
 */
export async function criarVisao(
  projetoId: string,
  autorId: string,
  tipo: TipoDeVisao,
): Promise<{ id: string } | "sem_projeto" | "sem_migracao"> {
  if ((await ocultosDaSessao()).has(projetoId)) return "sem_projeto";
  const db = createAdminClient();
  const { data, error } = await db.from("projetos").select("id").eq("id", projetoId).maybeSingle();
  if (error) throw error;
  if (!data) return "sem_projeto";
  const existente = async () => (await listarAbas(projetoId)).find((a) => a.tipo === tipo);
  const ja = await existente();
  if (ja) return { id: ja.id };
  const posicao = (await listarAbas(projetoId)).reduce((m, a) => Math.max(m, a.posicao + 1), 0);
  const nova = await db
    .from("projeto_abas")
    .insert({ projeto_id: projetoId, tipo, titulo: TITULO_DA_VISAO[tipo], posicao, criado_por: autorId })
    .select("id")
    .single();
  if (!nova.error) return { id: nova.data.id as string };
  // O banco ainda não aceita o tipo novo.
  if (nova.error.code === "23514") return "sem_migracao";
  // Outra pessoa criou ao mesmo tempo.
  if (nova.error.code === "23505") {
    const outra = await existente();
    if (outra) return { id: outra.id };
  }
  throw nova.error;
}

export async function renomearAba(id: string, titulo: string): Promise<boolean> {
  if (!(await abaPorId(id))) return false;
  const { data, error } = await createAdminClient()
    .from("projeto_abas")
    .update({ titulo })
    .eq("id", id)
    .is("excluido_em", null)
    .select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** Reordena. Abas que a lista não citar (criadas por outra pessoa agora há pouco) vão para o fim. */
export async function reordenarAbas(projetoId: string, ids: string[]): Promise<void> {
  if ((await ocultosDaSessao()).has(projetoId)) return;
  const atuais = (await listarAbas(projetoId)).map((a) => a.id);
  const pedidos = ids.filter((id) => atuais.includes(id));
  await gravarOrdem([...pedidos, ...atuais.filter((id) => !pedidos.includes(id))]);
}

/** Cópia da página, logo depois da original. */
export async function duplicarAba(id: string, quem: Quem): Promise<string | null> {
  const autorId = quem.contaId;
  const aba = await abaPorId(id);
  // As abas de visão são uma só por projeto: não há cópia.
  if (!aba || aba.tipo !== "pagina") return null;
  const { data, error } = await createAdminClient()
    .from("projeto_paginas")
    .select("conteudo, conteudo_texto, arquivos")
    .eq("aba_id", id)
    .maybeSingle();
  if (error) throw error;
  const titulo = `${aba.titulo.slice(0, PAGINA.tituloMaxCaracteres - 8)} (cópia)`;
  const nova = await inserirPagina(
    { projeto_id: aba.projeto_id, titulo, posicao: aba.posicao + 1, criado_por: autorId },
    // A cópia ganha bids novos: cada citação dela é outra.
    data
      ? { conteudo: renovarBids(data.conteudo as Documento), conteudo_texto: data.conteudo_texto as string, arquivos: data.arquivos as string[] }
      : undefined,
  );
  const ordem = (await listarAbas(aba.projeto_id)).map((a) => a.id).filter((i) => i !== nova);
  ordem.splice(ordem.indexOf(id) + 1, 0, nova);
  await gravarOrdem(ordem);
  if (data) {
    // Lê o que foi gravado na cópia (com os bids novos).
    const copia = await linhaDaPagina(nova);
    if (copia) await atualizarCitacoes(nova, copia.conteudo, quem);
  }
  return nova;
}

/** Os arquivos de uma página excluída deixam de contar na cota (voltam se ela for restaurada). */
async function sincronizarDaAba(projetoId: string, abaId: string) {
  try {
    const { data, error } = await createAdminClient().from("projeto_paginas").select("arquivos").eq("aba_id", abaId).maybeSingle();
    if (error) throw error;
    await sincronizarArquivos(projetoId, (data?.arquivos as string[] | undefined) ?? [], abaId);
  } catch (erro) {
    // O espaço usado se acerta no próximo salvamento; a exclusão já valeu.
    console.error("Falha ao atualizar os arquivos do projeto:", erro);
  }
}

export async function excluirAba(id: string): Promise<void> {
  if (!(await abaPorId(id))) return;
  const { data, error } = await createAdminClient()
    .from("projeto_abas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id)
    .is("excluido_em", null)
    .select("projeto_id");
  if (error) throw error;
  if (data?.length) await sincronizarDaAba(data[0].projeto_id as string, id);
}

const inicioDaLixeira = () => new Date(Date.now() - PAGINA.diasNaLixeira * 24 * 60 * 60 * 1000).toISOString();

/** Páginas excluídas nos últimos dias, a mais recente primeiro. As mais antigas continuam no banco. */
export async function listarLixeira(projetoId: string): Promise<{ id: string; titulo: string; excluidoEm: string }[]> {
  if ((await ocultosDaSessao()).has(projetoId)) return [];
  const { data, error } = await createAdminClient()
    .from("projeto_abas")
    .select("id, titulo, excluido_em")
    .eq("projeto_id", projetoId)
    .gte("excluido_em", inicioDaLixeira())
    .order("excluido_em", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((a) => ({ id: a.id as string, titulo: a.titulo as string, excluidoEm: a.excluido_em as string }));
}

/** Tira a aba da lixeira e a põe no fim. */
export async function restaurarAba(id: string, quem: Quem): Promise<boolean | "ja_tem_visao"> {
  const db = createAdminClient();
  const { data: aba, error } = await db
    .from("projeto_abas")
    .select("projeto_id, tipo")
    .eq("id", id)
    .gte("excluido_em", inicioDaLixeira())
    .maybeSingle();
  if (error) throw error;
  if (!aba || (await ocultosDaSessao()).has(aba.projeto_id as string)) return false;
  const abas = await listarAbas(aba.projeto_id as string);
  if (aba.tipo !== "pagina" && abas.some((a) => a.tipo === aba.tipo)) return "ja_tem_visao";
  const posicao = abas.reduce((m, a) => Math.max(m, a.posicao + 1), 0);
  const { error: erroUpd } = await db.from("projeto_abas").update({ excluido_em: null, posicao }).eq("id", id);
  if (erroUpd) throw erroUpd;
  await sincronizarDaAba(aba.projeto_id as string, id);
  const pagina = await linhaDaPagina(id);
  if (pagina) await atualizarCitacoes(id, pagina.conteudo, quem);
  return true;
}

export type PaginaCarregada = {
  titulo: string;
  conteudo: Documento;
  versao: number;
  atualizadoPor: string | null;
  atualizadoEm: string;
  /** Espaço usado pelos arquivos do projeto. */
  uso: Uso;
};

type LinhaPagina = {
  conteudo: Documento;
  versao: number;
  atualizado_em: string;
  autor: { nome: string | null } | null;
};

const nomeDe = (autor: { nome: string | null } | null) => autor?.nome?.trim() || "Membro";

async function linhaDaPagina(abaId: string): Promise<LinhaPagina | null> {
  const { data, error } = await createAdminClient()
    .from("projeto_paginas")
    .select("conteudo, versao, atualizado_em, autor:contas!atualizado_por(nome)")
    .eq("aba_id", abaId)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as LinhaPagina | null;
}

export async function carregarPagina(abaId: string): Promise<PaginaCarregada | null> {
  const [aba, linha] = await Promise.all([abaPorId(abaId), linhaDaPagina(abaId)]);
  if (!aba || !linha) return null;
  return {
    uso: await usoDoProjeto(aba.projeto_id),
    titulo: aba.titulo,
    conteudo: linha.conteudo,
    versao: linha.versao,
    atualizadoPor: linha.autor ? nomeDe(linha.autor) : null,
    atualizadoEm: linha.atualizado_em,
  };
}

/** A linha em que está a primeira menção nova, para o corpo do aviso. */
export function trechoDaMencao(novo: Documento, antigo: Documento | null, rotulo: Rotulo) {
  const bid = mencoesNovas(novo, antigo)[0]?.bid;
  const linha = (no: No): No | null => {
    if (no.content?.some((f) => f.type === "pessoaMencao" && f.attrs?.bid === bid)) return no;
    for (const f of no.content ?? []) {
      const achada = linha(f);
      if (achada) return achada;
    }
    return null;
  };
  const achada = bid ? linha(novo as unknown as No) : null;
  return achada ? textoPagina({ type: "doc", content: [achada] }, rotulo) : "";
}

/** O "Mencionada em" não pode derrubar o salvamento: se falhar, acerta no próximo. */
async function atualizarCitacoes(abaId: string, conteudo: Documento, quem: Quem, rotulo?: Rotulo) {
  try {
    await sincronizarReferencias(abaId, conteudo, rotulo ?? (await rotulosDe(conteudo, quem)));
  } catch (e) {
    console.error("Falha ao atualizar as citações da página:", e);
  }
}

export type ResultadoSalvar =
  | { tipo: "ok"; versao: number; atualizadoEm: string; uso: Uso; trocas: Troca[] }
  | { tipo: "conflito"; por: string }
  /** Citou uma tarefa ou grupo que não existe ou que a pessoa não vê. */
  | { tipo: "citacao_invalida" }
  | { tipo: "nao_achou" };

/** Só grava se a versão no banco ainda for a que a pessoa carregou (a conferência é no próprio update). */
export async function salvarPagina(
  abaId: string,
  versao: number,
  doc: Documento,
  anexos: AnexoCitado[],
  quem: Quem,
): Promise<ResultadoSalvar> {
  const aba = await abaPorId(abaId);
  if (!aba) return { tipo: "nao_achou" };
  const db = createAdminClient();
  const { data: antes, error: erroAntes } = await db
    .from("projeto_paginas")
    .select("versao, arquivos, conteudo")
    .eq("aba_id", abaId)
    .maybeSingle();
  if (erroAntes) throw erroAntes;
  const conflito = async (): Promise<ResultadoSalvar> => {
    const atual = await linhaDaPagina(abaId);
    return atual ? { tipo: "conflito", por: nomeDe(atual.autor) } : { tipo: "nao_achou" };
  };
  // Já desatualizada: nem começa a copiar arquivos.
  if (!antes || antes.versao !== versao) return conflito();

  if (!(await citacoesValidas(doc, antes.conteudo as Documento | null, quem))) return { tipo: "citacao_invalida" };

  // Anexos de outro projeto são copiados; o que não der vira um aviso no lugar do bloco.
  const trocas = await trazerAnexos({ projetoId: aba.projeto_id, abaId }, anexos, quem);
  const conteudo = trocas.length ? aplicarTrocas(doc, trocas) : doc;
  const destino = new Map(trocas.map((t) => [t.de, t.para]));
  const ids = [
    ...new Set(anexos.map((a) => (destino.has(a.id) ? destino.get(a.id) : a.id)).filter((i): i is string => !!i)),
  ];

  const rotulo = await rotulosDe(conteudo, quem);
  const agora = new Date().toISOString();
  const { data, error } = await db
    .from("projeto_paginas")
    .update({
      conteudo,
      conteudo_texto: textoPagina(conteudo, rotulo),
      arquivos: ids,
      versao: versao + 1,
      atualizado_por: quem.contaId,
      atualizado_em: agora,
    })
    .eq("aba_id", abaId)
    .eq("versao", versao)
    .select("versao");
  if (error) throw error;
  const gravou = !!data?.length;
  try {
    // Sem gravar (alguém salvou no meio), as cópias recém-feitas ficam marcadas como sem uso.
    const antigos = (antes.arquivos as string[] | undefined) ?? [];
    await sincronizarArquivos(aba.projeto_id, [...antigos, ...ids], gravou ? abaId : undefined);
  } catch (e) {
    console.error("Falha ao atualizar os arquivos do projeto:", e);
  }
  if (!gravou) return conflito();
  await atualizarCitacoes(abaId, conteudo, quem, rotulo);
  const onde = { tipo: "pagina" as const, abaId, projetoId: aba.projeto_id, titulo: aba.titulo };
  await aoMencionar(conteudo, antes.conteudo as Documento | null, onde, quem.contaId, trechoDaMencao(conteudo, antes.conteudo as Documento | null, rotulo));
  return { tipo: "ok", versao: versao + 1, atualizadoEm: agora, uso: await usoDoProjeto(aba.projeto_id), trocas };
}
