import "server-only";
import { cache } from "react";
import type { Documento } from "@/lib/editor/documento";
import { DOCUMENTOS, PAGINA } from "@/lib/limites";
import { aoMencionar } from "@/lib/notificacoes/eventos";
import { sincronizarArquivos, trazerAnexos, usoDeDocumentos } from "@/lib/paginas/arquivos";
import type { Uso } from "@/lib/paginas/arquivos-tipos";
import { textoPagina, type AnexoCitado } from "@/lib/paginas/documento";
import { trechoDaMencao, type ResultadoSalvar } from "@/lib/paginas/paginas";
import { aplicarTrocas } from "@/lib/paginas/trocas";
import { partesEmBrasilia } from "@/lib/reunioes/tipos";
import { reuniaoPorId } from "@/lib/reunioes/servidor";
import { createAdminClient } from "@/lib/supabase/admin";
import { ocultosDe } from "@/lib/projetos/acesso";
import { citacoesValidas, DO_DOCUMENTO, rotulosDe, sincronizarReferencias } from "@/lib/vinculos/servidor";
import { acessoDe, quemVe, todasAsPastas, type Acesso, type QuemDoc } from "./acesso";
import { renovarBids } from "@/lib/editor/bid";
import { garantirEstruturaInicial, pastaDaAta } from "./estrutura";
import { ataDeReuniao, modeloDe } from "./modelos";
import {
  caminhoDaPasta,
  consultaDeBusca,
  descendentesDe,
  podeEditarPasta,
  podeMoverPasta,
  podeVerPasta,
  type DocResumo,
  type ModeloDeDocumento,
  type Pasta,
} from "./tipos";

// Quem chama já conferiu a sessão e o papel de organização. Aqui a regra é a das pastas
// restritas a comitê: quem não vê a pasta também não vê o que há dentro.

/** O "quem" das citações de tarefas e grupos (que respeita os projetos restritos). */
const doQuem = async (q: QuemDoc) => ({ contaId: q.contaId, podeOrg: true, ocultos: await ocultosDe(q.contaId, q.souAdmin) });
const COLUNAS_DOC = "id, pasta_id, titulo, atualizado_em, modelo, reuniao_id";
const inicioDaLixeira = () => new Date(Date.now() - PAGINA.diasNaLixeira * 86_400_000).toISOString();
const nomeDe = (a: { nome: string | null } | null) => a?.nome?.trim() || "Membro";

type Contexto = { pastas: Awaited<ReturnType<typeof todasAsPastas>>; acesso: Acesso };
async function lerContexto(quem: QuemDoc): Promise<Contexto> {
  const [pastas, acesso] = await Promise.all([todasAsPastas(), acessoDe(quem)]);
  return { pastas, acesso };
}
// Ao desenhar a tela, o layout, a árvore e cada lista pedem o mesmo contexto: uma leitura por
// requisição. Fora do desenho (Server Actions e rotas) o cache do React não guarda nada.
const contextoMemo = cache((contaId: string, souAdmin: boolean) => lerContexto({ contaId, souAdmin }));
export const contextoDe = (quem: QuemDoc): Promise<Contexto> => contextoMemo(quem.contaId, quem.souAdmin);
/** Sem cache, para reler depois de mudar as pastas na mesma requisição. */
export const contextoAtual = lerContexto;
const ve = (c: Contexto, pastaId: string | null) => podeVerPasta(c.pastas, pastaId, c.acesso);
/** Pasta de modelos e afins: todos veem, só admins alteram. */
const edita = (c: Contexto, pastaId: string | null) => podeEditarPasta(c.pastas, pastaId, c.acesso);
const SO_ADMIN = "Só admins editam esta pasta.";

/** Primeira abertura de Documentos sem nenhuma pasta: cria a estrutura inicial (uma única vez). */
export async function garantirEstrutura(quem: QuemDoc): Promise<void> {
  try {
    await garantirEstruturaInicial(quem.contaId, async (titulo, doc, pastaId) => {
      const r = await inserirDocumento(titulo, doc, pastaId, "branco", quem);
      if (!("id" in r)) throw new Error(r.erro);
    });
  } catch (e) {
    // Documentos abre assim mesmo; a próxima abertura tenta de novo.
    console.error("Falha ao criar a estrutura inicial de Documentos:", e);
  }
}

// ---------- pastas ----------

export type ResultadoPasta = { id: string; erro?: undefined } | { erro: string };
const nomeValido = (nome: string) => {
  const n = nome.trim().replace(/\s+/g, " ");
  return n.length >= 1 && n.length <= DOCUMENTOS.nomeDaPastaMax ? n : null;
};
const ERRO_NOME = `O nome da pasta precisa ter de 1 a ${DOCUMENTOS.nomeDaPastaMax} caracteres.`;

export async function criarPasta(nome: string, paiId: string | null, quem: QuemDoc): Promise<ResultadoPasta> {
  const n = nomeValido(nome);
  if (!n) return { erro: ERRO_NOME };
  const c = await contextoDe(quem);
  if (paiId) {
    if (!c.pastas.some((p) => p.id === paiId) || !ve(c, paiId)) return { erro: "Pasta não encontrada." };
    if (!edita(c, paiId)) return { erro: SO_ADMIN };
    if (caminhoDaPasta(c.pastas, paiId).length >= DOCUMENTOS.profundidadeMax) {
      return { erro: `Pastas vão até ${DOCUMENTOS.profundidadeMax - 1} níveis abaixo da pasta de topo.` };
    }
  }
  const posicao = c.pastas.filter((p) => p.pai_id === paiId).reduce((m, p) => Math.max(m, p.posicao + 1), 0);
  const { data, error } = await createAdminClient()
    .from("doc_pastas")
    .insert({ nome: n, pai_id: paiId, posicao, criado_por: quem.contaId })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id as string };
}

export async function renomearPasta(id: string, nome: string, quem: QuemDoc): Promise<{ erro?: string }> {
  const n = nomeValido(nome);
  if (!n) return { erro: ERRO_NOME };
  const c = await contextoDe(quem);
  if (!c.pastas.some((p) => p.id === id) || !ve(c, id)) return { erro: "Pasta não encontrada." };
  if (!edita(c, id)) return { erro: SO_ADMIN };
  const { error } = await createAdminClient().from("doc_pastas").update({ nome: n }).eq("id", id).is("excluido_em", null);
  if (error) throw error;
  return {};
}

/** Move para dentro de `paiId` (nulo: raiz), antes da irmã `antesDeId` (nulo: no fim). Serve também para reordenar. */
export async function moverPasta(id: string, paiId: string | null, antesDeId: string | null, quem: QuemDoc): Promise<{ erro?: string }> {
  const c = await contextoDe(quem);
  if (!c.pastas.some((p) => p.id === id) || !ve(c, id)) return { erro: "Pasta não encontrada." };
  if (paiId && (!c.pastas.some((p) => p.id === paiId) || !ve(c, paiId))) return { erro: "Pasta de destino não encontrada." };
  if (!edita(c, id) || !edita(c, paiId)) return { erro: SO_ADMIN };
  if (!podeMoverPasta(c.pastas, id, paiId)) {
    return { erro: `Não dá para mover a pasta para dentro dela mesma nem passar de ${DOCUMENTOS.profundidadeMax - 1} níveis abaixo da pasta de topo.` };
  }
  const irmas = c.pastas
    .filter((p) => p.pai_id === paiId && p.id !== id)
    .sort((a, b) => a.posicao - b.posicao || a.nome.localeCompare(b.nome, "pt-BR"))
    .map((p) => p.id);
  const ponto = antesDeId ? irmas.indexOf(antesDeId) : -1;
  irmas.splice(ponto < 0 ? irmas.length : ponto, 0, id);
  const db = createAdminClient();
  const mover = await db.from("doc_pastas").update({ pai_id: paiId }).eq("id", id).is("excluido_em", null);
  if (mover.error) throw mover.error;
  for (const [posicao, i] of irmas.entries()) {
    const r = await db.from("doc_pastas").update({ posicao }).eq("id", i);
    if (r.error) throw r.error;
  }
  return {};
}

export async function definirComite(id: string, comite: string | null, quem: QuemDoc): Promise<{ erro?: string }> {
  const c = await contextoDe(quem);
  if (!c.pastas.some((p) => p.id === id) || !ve(c, id)) return { erro: "Pasta não encontrada." };
  if (!edita(c, id)) return { erro: SO_ADMIN };
  const db = createAdminClient();
  if (comite) {
    const { data, error } = await db.from("comites_org").select("slug").eq("slug", comite).maybeSingle();
    if (error) throw error;
    if (!data) return { erro: "Comitê não encontrado." };
    // Só restringe a um comitê de que a própria pessoa faz parte (admin pode qualquer um): evita se trancar para fora.
    if (!quem.souAdmin && !c.acesso.comites.has(comite)) return { erro: "Você só pode restringir a um comitê de que faz parte." };
  }
  const { error } = await db.from("doc_pastas").update({ comite_slug: comite }).eq("id", id).is("excluido_em", null);
  if (error) throw error;
  return {};
}

/** Só admins: marca ou libera a pasta (e o que há dentro) para edição só de admins. */
export async function definirEdicaoAdmin(id: string, ligado: boolean, quem: QuemDoc): Promise<{ erro?: string }> {
  if (!quem.souAdmin) return { erro: "Só admins podem mudar isso." };
  const c = await contextoDe(quem);
  if (!c.pastas.some((p) => p.id === id)) return { erro: "Pasta não encontrada." };
  const { error } = await createAdminClient().from("doc_pastas").update({ edicao_admin: ligado }).eq("id", id).is("excluido_em", null);
  if (error) throw error;
  return {};
}

async function arquivosDe(docIds: string[]): Promise<string[]> {
  if (!docIds.length) return [];
  const { data, error } = await createAdminClient().from("documentos").select("arquivos").in("id", docIds);
  if (error) throw error;
  return (data ?? []).flatMap((d) => (d.arquivos as string[]) ?? []);
}
async function acertarArquivos(candidatos: string[]) {
  try {
    await sincronizarArquivos(null, candidatos);
  } catch (e) {
    // O espaço usado se acerta no próximo salvamento; a exclusão já valeu.
    console.error("Falha ao atualizar os arquivos dos documentos:", e);
  }
}

/** Vai para a Lixeira com as pastas de dentro e os documentos, todos com o mesmo instante. */
export async function excluirPasta(id: string, quem: QuemDoc): Promise<{ erro?: string }> {
  const c = await contextoDe(quem);
  if (!c.pastas.some((p) => p.id === id) || !ve(c, id)) return { erro: "Pasta não encontrada." };
  if (!edita(c, id)) return { erro: SO_ADMIN };
  const ids = [id, ...descendentesDe(c.pastas, id)];
  const quando = new Date().toISOString();
  const db = createAdminClient();
  const docs = await db.from("documentos").update({ excluido_em: quando }).in("pasta_id", ids).is("excluido_em", null).select("id");
  if (docs.error) throw docs.error;
  const pastas = await db.from("doc_pastas").update({ excluido_em: quando }).in("id", ids).is("excluido_em", null);
  if (pastas.error) throw pastas.error;
  await acertarArquivos(await arquivosDe((docs.data ?? []).map((d) => d.id as string)));
  return {};
}

// ---------- lixeira ----------

export type ItemDaLixeira = { tipo: "pasta" | "documento"; id: string; nome: string; excluidoEm: string; origem: string };

/** O que foi excluído nos últimos dias (só o item de cima: o conteúdo volta junto). */
export async function listarLixeira(quem: QuemDoc): Promise<ItemDaLixeira[]> {
  const db = createAdminClient();
  const [pastas, acesso, docs] = await Promise.all([
    todasAsPastas(true),
    acessoDe(quem),
    db.from("documentos").select("id, titulo, pasta_id, excluido_em").gte("excluido_em", inicioDaLixeira()).order("excluido_em", { ascending: false }).limit(500),
  ]);
  if (docs.error) throw docs.error;
  const mapa = new Map(pastas.map((p) => [p.id, p]));
  const origem = (paiId: string | null) => ["Documentos", ...caminhoDaPasta(pastas, paiId).map((p) => p.nome)].join(" / ");
  const visivel = (paiId: string | null) => podeVerPasta(pastas, paiId, acesso);
  const itens: ItemDaLixeira[] = [];
  for (const p of pastas) {
    if (!p.excluido_em || p.excluido_em < inicioDaLixeira()) continue;
    const pai = p.pai_id ? mapa.get(p.pai_id) : null;
    if (pai?.excluido_em === p.excluido_em) continue;
    if (!visivel(p.pai_id)) continue;
    itens.push({ tipo: "pasta", id: p.id, nome: p.nome, excluidoEm: p.excluido_em, origem: origem(p.pai_id) });
  }
  for (const d of docs.data ?? []) {
    const pasta = d.pasta_id ? mapa.get(d.pasta_id as string) : null;
    if (pasta?.excluido_em === d.excluido_em) continue;
    if (!visivel((d.pasta_id as string | null) ?? null)) continue;
    itens.push({ tipo: "documento", id: d.id as string, nome: d.titulo as string, excluidoEm: d.excluido_em as string, origem: origem((d.pasta_id as string | null) ?? null) });
  }
  return itens.sort((a, b) => b.excluidoEm.localeCompare(a.excluidoEm));
}

/** Tira da Lixeira. Pasta de origem excluída: volta para a raiz. */
export async function restaurar(tipo: "pasta" | "documento", id: string, quem: QuemDoc): Promise<{ erro?: string }> {
  const db = createAdminClient();
  const todas = await todasAsPastas(true);
  const acesso = await acessoDe(quem);
  const ativas = todas.filter((p) => !p.excluido_em);
  let quando: string | null = null;
  if (tipo === "pasta") {
    const p = todas.find((x) => x.id === id);
    if (!p?.excluido_em || p.excluido_em < inicioDaLixeira() || !podeVerPasta(todas, p.pai_id, acesso)) return { erro: "Não encontrado na Lixeira." };
    if (!edita({ pastas: todas, acesso }, p.pai_id)) return { erro: SO_ADMIN };
    quando = p.excluido_em;
    const paiOk = !p.pai_id || ativas.some((a) => a.id === p.pai_id);
    if (!paiOk) {
      const r = await db.from("doc_pastas").update({ pai_id: null }).eq("id", id);
      if (r.error) throw r.error;
    }
  } else {
    const { data, error } = await db.from("documentos").select("id, pasta_id, excluido_em").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data?.excluido_em || (data.excluido_em as string) < inicioDaLixeira() || !podeVerPasta(todas, (data.pasta_id as string | null) ?? null, acesso)) {
      return { erro: "Não encontrado na Lixeira." };
    }
    if (!edita({ pastas: todas, acesso }, (data.pasta_id as string | null) ?? null)) return { erro: SO_ADMIN };
    quando = data.excluido_em as string;
  }
  // Atas: só uma por reunião.
  const doLote = await db.from("documentos").select("id, reuniao_id").eq("excluido_em", quando).not("reuniao_id", "is", null);
  if (doLote.error) throw doLote.error;
  const reunioes = (tipo === "documento" ? (doLote.data ?? []).filter((d) => d.id === id) : (doLote.data ?? [])).map((d) => d.reuniao_id as string);
  if (reunioes.length) {
    const ja = await db.from("documentos").select("id").in("reuniao_id", reunioes).is("excluido_em", null).limit(1);
    if (ja.error) throw ja.error;
    if (ja.data?.length) return { erro: "Essa reunião já tem outra ata. Exclua ou renomeie a atual antes de restaurar." };
  }
  if (tipo === "pasta") {
    const p = await db.from("doc_pastas").update({ excluido_em: null }).eq("excluido_em", quando);
    if (p.error) throw p.error;
    const lote = await db.from("documentos").update({ excluido_em: null }).eq("excluido_em", quando).select("arquivos");
    if (lote.error) throw lote.error;
    await acertarArquivos((lote.data ?? []).flatMap((d) => (d.arquivos as string[]) ?? []));
  } else {
    const { data: atual } = await db.from("documentos").select("pasta_id").eq("id", id).maybeSingle();
    const pastaOk = !atual?.pasta_id || ativas.some((a) => a.id === atual.pasta_id);
    const r = await db.from("documentos").update({ excluido_em: null, ...(pastaOk ? {} : { pasta_id: null }) }).eq("id", id).select("arquivos");
    if (r.error) throw r.error;
    await acertarArquivos((r.data ?? []).flatMap((d) => (d.arquivos as string[]) ?? []));
  }
  return {};
}

// ---------- documentos ----------

export type DocCarregado = {
  id: string;
  titulo: string;
  pastaId: string | null;
  modelo: ModeloDeDocumento;
  reuniaoId: string | null;
  /** Pasta só de admins e a pessoa não é admin: pode ler, não alterar. */
  somenteLeitura: boolean;
  conteudo: Documento;
  versao: number;
  atualizadoPor: string | null;
  atualizadoEm: string;
  uso: Uso;
};

type LinhaDoc = {
  id: string;
  titulo: string;
  pasta_id: string | null;
  modelo: ModeloDeDocumento;
  reuniao_id: string | null;
  conteudo: Documento;
  versao: number;
  atualizado_em: string;
  autor: { nome: string | null } | null;
};

async function linhaDoDocumento(id: string): Promise<LinhaDoc | null> {
  const { data, error } = await createAdminClient()
    .from("documentos")
    .select("id, titulo, pasta_id, modelo, reuniao_id, conteudo, versao, atualizado_em, autor:contas!atualizado_por(nome)")
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as LinhaDoc | null;
}

/** O documento, se existir e a pessoa puder ver a pasta dele. */
export async function carregarDocumento(id: string, quem: QuemDoc): Promise<DocCarregado | null> {
  const [linha, c] = await Promise.all([linhaDoDocumento(id), contextoDe(quem)]);
  if (!linha || !ve(c, linha.pasta_id)) return null;
  return {
    id: linha.id,
    titulo: linha.titulo,
    pastaId: linha.pasta_id,
    modelo: linha.modelo,
    reuniaoId: linha.reuniao_id,
    somenteLeitura: !edita(c, linha.pasta_id),
    conteudo: linha.conteudo,
    versao: linha.versao,
    atualizadoPor: linha.autor ? nomeDe(linha.autor) : null,
    atualizadoEm: linha.atualizado_em,
    uso: await usoDeDocumentos(),
  };
}

/** Pasta do documento (para o caminho no topo) sem carregar o conteúdo. */
export async function pastaDoDocumento(id: string): Promise<{ pastaId: string | null } | null> {
  const l = await linhaDoDocumento(id);
  return l ? { pastaId: l.pasta_id } : null;
}

async function inserirDocumento(
  titulo: string,
  doc: Documento,
  pastaId: string | null,
  modelo: ModeloDeDocumento,
  quem: QuemDoc,
  reuniaoId: string | null = null,
): Promise<{ id: string } | { erro: string; codigo?: string }> {
  const rotulo = await rotulosDe(doc, await doQuem(quem));
  const { data, error } = await createAdminClient()
    .from("documentos")
    .insert({
      titulo: titulo.slice(0, PAGINA.tituloMaxCaracteres),
      pasta_id: pastaId,
      conteudo: doc,
      conteudo_texto: textoPagina(doc, rotulo),
      modelo,
      reuniao_id: reuniaoId,
      criado_por: quem.contaId,
      atualizado_por: quem.contaId,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { erro: "Essa reunião já tem uma ata.", codigo: "23505" };
    throw error;
  }
  return { id: data.id as string };
}

export async function criarDocumento(modelo: ModeloDeDocumento, pastaId: string | null, quem: QuemDoc): Promise<{ id: string } | { erro: string }> {
  const c = await contextoDe(quem);
  if (pastaId && (!c.pastas.some((p) => p.id === pastaId) || !ve(c, pastaId))) return { erro: "Pasta não encontrada." };
  if (!edita(c, pastaId)) return { erro: SO_ADMIN };
  const pronto = modeloDe(modelo);
  const r = await inserirDocumento(pronto.titulo, pronto.doc, pastaId, modelo, quem);
  if ("id" in r) await registrarAcesso(r.id, quem.contaId);
  return r;
}

async function documentoVisivel(id: string, quem: QuemDoc) {
  const [linha, c] = await Promise.all([linhaDoDocumento(id), contextoDe(quem)]);
  return linha && ve(c, linha.pasta_id) ? { linha, c } : null;
}

export async function renomearDocumento(id: string, titulo: string, quem: QuemDoc): Promise<{ erro?: string }> {
  const t = titulo.trim().replace(/\s+/g, " ");
  if (!t || t.length > PAGINA.tituloMaxCaracteres) return { erro: `O título precisa ter de 1 a ${PAGINA.tituloMaxCaracteres} caracteres.` };
  const achado = await documentoVisivel(id, quem);
  if (!achado) return { erro: "Documento não encontrado." };
  if (!edita(achado.c, achado.linha.pasta_id)) return { erro: SO_ADMIN };
  const { error } = await createAdminClient().from("documentos").update({ titulo: t }).eq("id", id).is("excluido_em", null);
  if (error) throw error;
  return {};
}

export async function moverDocumento(id: string, pastaId: string | null, quem: QuemDoc): Promise<{ erro?: string }> {
  const achado = await documentoVisivel(id, quem);
  if (!achado) return { erro: "Documento não encontrado." };
  if (pastaId && (!achado.c.pastas.some((p) => p.id === pastaId) || !ve(achado.c, pastaId))) return { erro: "Pasta de destino não encontrada." };
  if (!edita(achado.c, achado.linha.pasta_id) || !edita(achado.c, pastaId)) return { erro: SO_ADMIN };
  const { error } = await createAdminClient().from("documentos").update({ pasta_id: pastaId }).eq("id", id).is("excluido_em", null);
  if (error) throw error;
  return {};
}

export async function excluirDocumento(id: string, quem: QuemDoc): Promise<{ erro?: string }> {
  const achado = await documentoVisivel(id, quem);
  if (!achado) return { erro: "Documento não encontrado." };
  if (!edita(achado.c, achado.linha.pasta_id)) return { erro: SO_ADMIN };
  const { data, error } = await createAdminClient()
    .from("documentos")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id)
    .is("excluido_em", null)
    .select("arquivos");
  if (error) throw error;
  await acertarArquivos((data ?? []).flatMap((d) => (d.arquivos as string[]) ?? []));
  return {};
}

async function atualizarCitacoes(id: string, conteudo: Documento, quem: QuemDoc, rotulo: Awaited<ReturnType<typeof rotulosDe>>) {
  try {
    await sincronizarReferencias(id, conteudo, rotulo, DO_DOCUMENTO);
  } catch (e) {
    console.error("Falha ao atualizar as citações do documento:", e);
  }
}

/** Mesmo salvamento das páginas de projeto: só grava se a versão no banco for a que a pessoa carregou. */
export async function salvarDocumento(
  id: string,
  versao: number,
  doc: Documento,
  anexos: AnexoCitado[],
  quem: QuemDoc,
): Promise<ResultadoSalvar | { tipo: "sem_edicao" }> {
  const db = createAdminClient();
  const [{ data: antes, error: erroAntes }, c] = await Promise.all([
    db.from("documentos").select("id, titulo, pasta_id, versao, arquivos, conteudo, autor:contas!atualizado_por(nome)").eq("id", id).is("excluido_em", null).maybeSingle(),
    contextoDe(quem),
  ]);
  if (erroAntes) throw erroAntes;
  if (!antes || !ve(c, antes.pasta_id as string | null)) return { tipo: "nao_achou" };
  if (!edita(c, antes.pasta_id as string | null)) return { tipo: "sem_edicao" };
  const conflito = async (): Promise<ResultadoSalvar> => {
    const atual = await linhaDoDocumento(id);
    return atual ? { tipo: "conflito", por: nomeDe(atual.autor) } : { tipo: "nao_achou" };
  };
  if (antes.versao !== versao) return conflito();

  const q = await doQuem(quem);
  if (!(await citacoesValidas(doc, antes.conteudo as Documento | null, q))) return { tipo: "citacao_invalida" };

  const trocas = await trazerAnexos({ projetoId: null, documentoId: id }, anexos, q);
  const conteudo = trocas.length ? aplicarTrocas(doc, trocas) : doc;
  const destino = new Map(trocas.map((t) => [t.de, t.para]));
  const ids = [...new Set(anexos.map((a) => (destino.has(a.id) ? destino.get(a.id) : a.id)).filter((i): i is string => !!i))];

  const rotulo = await rotulosDe(conteudo, q);
  const agora = new Date().toISOString();
  const { data, error } = await db
    .from("documentos")
    .update({ conteudo, conteudo_texto: textoPagina(conteudo, rotulo), arquivos: ids, versao: versao + 1, atualizado_por: quem.contaId, atualizado_em: agora })
    .eq("id", id)
    .eq("versao", versao)
    .is("excluido_em", null)
    .select("versao");
  if (error) throw error;
  const gravou = !!data?.length;
  try {
    const antigos = (antes.arquivos as string[] | undefined) ?? [];
    await sincronizarArquivos(null, [...antigos, ...ids], undefined, gravou ? id : undefined);
  } catch (e) {
    console.error("Falha ao atualizar os arquivos dos documentos:", e);
  }
  if (!gravou) return conflito();
  await atualizarCitacoes(id, conteudo, quem, rotulo);
  await registrarAcesso(id, quem.contaId);
  const permitidos = await quemVe(c.pastas, antes.pasta_id as string | null);
  const onde = { tipo: "documento" as const, documentoId: id, titulo: antes.titulo as string, permitidos };
  await aoMencionar(conteudo, antes.conteudo as Documento | null, onde, quem.contaId, trechoDaMencao(conteudo, antes.conteudo as Documento | null, rotulo));
  return { tipo: "ok", versao: versao + 1, atualizadoEm: agora, uso: await usoDeDocumentos(), trocas };
}

/** Cópia do documento (ganha bids novos). Vai para a mesma pasta; se ela for só de admins e a pessoa não for, vai para a raiz. */
export async function duplicarDocumento(id: string, quem: QuemDoc): Promise<{ id: string } | { erro: string }> {
  const achado = await documentoVisivel(id, quem);
  if (!achado) return { erro: "Documento não encontrado." };
  const { data, error } = await createAdminClient().from("documentos").select("conteudo, conteudo_texto, arquivos, modelo").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return { erro: "Documento não encontrado." };
  const pastaId = edita(achado.c, achado.linha.pasta_id) ? achado.linha.pasta_id : null;
  const conteudo = renovarBids(data.conteudo as Documento);
  const titulo = `${achado.linha.titulo.slice(0, PAGINA.tituloMaxCaracteres - 8)} (cópia)`;
  const nova = await createAdminClient()
    .from("documentos")
    .insert({ titulo, pasta_id: pastaId, conteudo, conteudo_texto: data.conteudo_texto, arquivos: data.arquivos, modelo: data.modelo, criado_por: quem.contaId, atualizado_por: quem.contaId })
    .select("id")
    .single();
  if (nova.error) throw nova.error;
  const novoId = nova.data.id as string;
  try {
    await sincronizarReferencias(novoId, conteudo, await rotulosDe(conteudo, await doQuem(quem)), DO_DOCUMENTO);
  } catch (e) {
    console.error("Falha ao atualizar as citações da cópia:", e);
  }
  await registrarAcesso(novoId, quem.contaId);
  return { id: novoId };
}

// ---------- listas, recentes, favoritos ----------

export async function documentosDaPasta(pastaId: string | null, quem: QuemDoc): Promise<DocResumo[]> {
  const c = await contextoDe(quem);
  if (!ve(c, pastaId)) return [];
  let consulta = createAdminClient().from("documentos").select(COLUNAS_DOC).is("excluido_em", null).order("titulo").limit(1000);
  consulta = pastaId ? consulta.eq("pasta_id", pastaId) : consulta.is("pasta_id", null);
  const { data, error } = await consulta;
  if (error) throw error;
  return (data ?? []) as unknown as DocResumo[];
}

/** Id, título e pasta de todos os documentos que a pessoa vê (para a árvore da esquerda). */
export async function documentosVisiveis(quem: QuemDoc): Promise<{ id: string; titulo: string; pasta_id: string | null }[]> {
  const [c, r] = await Promise.all([
    contextoDe(quem),
    createAdminClient().from("documentos").select("id, titulo, pasta_id").is("excluido_em", null).order("titulo").limit(3000),
  ]);
  if (r.error) throw r.error;
  return ((r.data ?? []) as { id: string; titulo: string; pasta_id: string | null }[]).filter((d) => ve(c, d.pasta_id));
}

export async function registrarAcesso(documentoId: string, contaId: string): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("documento_acessos")
      .upsert({ conta_id: contaId, documento_id: documentoId, acessado_em: new Date().toISOString() });
    if (error) throw error;
  } catch (e) {
    console.error("Falha ao registrar o acesso ao documento:", e);
  }
}

type LinhaAcesso = { doc: (DocResumo & { excluido_em: string | null }) | null };

/** Os que a pessoa abriu ou editou por último. */
export async function recentes(quem: QuemDoc, limite = 8): Promise<DocResumo[]> {
  const [c, r] = await Promise.all([
    contextoDe(quem),
    createAdminClient()
      .from("documento_acessos")
      .select(`doc:documentos!documento_id(${COLUNAS_DOC}, excluido_em)`)
      .eq("conta_id", quem.contaId)
      .order("acessado_em", { ascending: false })
      .limit(40),
  ]);
  if (r.error) throw r.error;
  return ((r.data ?? []) as unknown as LinhaAcesso[])
    .map((l) => l.doc)
    .filter((d): d is NonNullable<typeof d> => !!d && !d.excluido_em && ve(c, d.pasta_id))
    .slice(0, limite);
}

export async function favoritos(quem: QuemDoc): Promise<DocResumo[]> {
  const [c, r] = await Promise.all([
    contextoDe(quem),
    createAdminClient()
      .from("documento_favoritos")
      .select(`doc:documentos!documento_id(${COLUNAS_DOC}, excluido_em)`)
      .eq("conta_id", quem.contaId)
      .order("criado_em", { ascending: false })
      .limit(200),
  ]);
  if (r.error) throw r.error;
  return ((r.data ?? []) as unknown as LinhaAcesso[])
    .map((l) => l.doc)
    .filter((d): d is NonNullable<typeof d> => !!d && !d.excluido_em && ve(c, d.pasta_id));
}

export async function ehFavorito(documentoId: string, contaId: string): Promise<boolean> {
  const { data, error } = await createAdminClient().from("documento_favoritos").select("documento_id").eq("conta_id", contaId).eq("documento_id", documentoId).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function definirFavorito(documentoId: string, ligado: boolean, quem: QuemDoc): Promise<{ erro?: string }> {
  const db = createAdminClient();
  if (ligado) {
    if (!(await documentoVisivel(documentoId, quem))) return { erro: "Documento não encontrado." };
    const { error } = await db.from("documento_favoritos").upsert({ conta_id: quem.contaId, documento_id: documentoId });
    if (error) throw error;
  } else {
    const { error } = await db.from("documento_favoritos").delete().eq("conta_id", quem.contaId).eq("documento_id", documentoId);
    if (error) throw error;
  }
  return {};
}

// ---------- busca ----------

export type ResultadoDeBusca = { id: string; titulo: string; trecho: string; caminho: { id: string | null; nome: string }[] };

export async function buscarDocumentos(texto: string, quem: QuemDoc): Promise<ResultadoDeBusca[]> {
  const consulta = consultaDeBusca(texto);
  if (!consulta) return [];
  const [c, r] = await Promise.all([contextoDe(quem), createAdminClient().rpc("buscar_documentos", { p_consulta: consulta, p_limite: 100 })]);
  if (r.error) throw r.error;
  type Linha = { id: string; titulo: string; pasta_id: string | null; trecho: string };
  return ((r.data ?? []) as Linha[])
    .filter((l) => ve(c, l.pasta_id))
    .slice(0, 50)
    .map((l) => ({
      id: l.id,
      titulo: l.titulo,
      trecho: l.trecho,
      caminho: [{ id: null, nome: "Documentos" }, ...caminhoDaPasta(c.pastas, l.pasta_id).map((p) => ({ id: p.id as string | null, nome: p.nome }))],
    }));
}

// ---------- ata de reunião ----------

export async function ataDaReuniao(reuniaoId: string): Promise<{ id: string; titulo: string } | null> {
  const { data, error } = await createAdminClient().from("documentos").select("id, titulo").eq("reuniao_id", reuniaoId).is("excluido_em", null).maybeSingle();
  if (error) throw error;
  return data as { id: string; titulo: string } | null;
}

/** Cria a ata na pasta "Atas" (criada na raiz se faltar) ou devolve a que já existe. */
export async function criarAtaDeReuniao(reuniaoId: string, quem: QuemDoc): Promise<{ id: string } | { erro: string }> {
  const reuniao = await reuniaoPorId(reuniaoId);
  if (!reuniao) return { erro: "Reunião não encontrada." };
  const existente = await ataDaReuniao(reuniaoId);
  if (existente) return { id: existente.id };
  const c = await contextoDe(quem);
  const { data, hora } = partesEmBrasilia(reuniao.inicioEm);
  // Reunião de um único comitê: pasta do comitê. Várias origens ou avulsa: 02 · Atas › ano › mês.
  const origens = [...new Set(reuniao.convidados.map((x) => x.origem))];
  const comites = await createAdminClient().from("comites_org").select("slug, nome").in("slug", origens.length ? origens : [""]);
  if (comites.error) throw comites.error;
  const doComite = (comites.data ?? []).length === 1 ? { slug: comites.data![0].slug as string, nome: comites.data![0].nome as string } : null;
  let pastaId: string | null = null;
  try {
    pastaId = await pastaDaAta({ data, comite: doComite, acesso: c.acesso, autorId: quem.contaId });
  } catch (e) {
    // A ata é criada na raiz em vez de falhar.
    console.error("Falha ao achar a pasta da ata:", e);
  }
  const pronto = ataDeReuniao({
    titulo: reuniao.titulo,
    data,
    hora,
    pauta: reuniao.pauta,
    participantes: reuniao.convidados.filter((x) => x.resposta === "vou").map((x) => x.contaId),
  });
  const r = await inserirDocumento(pronto.titulo, pronto.doc, pastaId, "ata", quem, reuniaoId);
  if ("id" in r) {
    await registrarAcesso(r.id, quem.contaId);
    return { id: r.id };
  }
  // Outra pessoa criou ao mesmo tempo.
  if (r.codigo === "23505") {
    const outra = await ataDaReuniao(reuniaoId);
    if (outra) return { id: outra.id };
  }
  return { erro: r.erro };
}

export type { Pasta };

/** Arquivo de documento em pasta restrita: só quem vê a pasta lê. Arquivos de projeto passam direto. */
export async function podeLerArquivo(arquivoId: string, quem: QuemDoc): Promise<boolean> {
  const { data, error } = await createAdminClient().from("projeto_arquivos").select("documento_id, projeto_id").eq("id", arquivoId).maybeSingle();
  if (error) throw error;
  // Arquivo de projeto restrito a outro comitê: só quem vê o projeto lê.
  const projetoId = data?.projeto_id as string | null | undefined;
  if (projetoId && (await ocultosDe(quem.contaId, quem.souAdmin)).has(projetoId)) return false;
  const docId = data?.documento_id as string | null | undefined;
  if (!docId) return true;
  const l = await linhaDoDocumento(docId);
  // Documento excluído: o arquivo deixa de aparecer para todos, menos os admins.
  if (!l) return quem.souAdmin;
  return ve(await contextoDe(quem), l.pasta_id);
}
