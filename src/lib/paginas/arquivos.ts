import "server-only";
import { podeVerProjeto, type Quem } from "@/lib/auth/projetos";
import { avisarArmazenamento } from "@/lib/notificacoes/armazenamento";
import { depois } from "@/lib/notificacoes/servidor";
import { createAdminClient } from "@/lib/supabase/admin";
import { ARQUIVO, COTA_DOCUMENTOS, COTA_ORGANIZACAO, COTA_PROJETO, IMAGEM } from "@/lib/limites";
import {
  ARQUIVO_GRANDE,
  conteudoConfere,
  extensaoDe,
  IMAGEM_GRANDE,
  nomeLimpo,
  RECUSA_TIPO,
  SEM_ESPACO,
  SEM_ESPACO_DOCUMENTOS,
  SEM_ESPACO_ORGANIZACAO,
  type Especie,
  type Uso,
} from "./arquivos-tipos";
import type { AnexoCitado } from "./documento";
import type { Troca } from "./trocas";

// Mesmo modelo de acesso das páginas: quem chama já conferiu o login e o papel.

export const BUCKET_PAGINAS = "paginas";
/** Um pedido de envio ainda não confirmado reserva espaço por este tempo. */
const RESERVA_MS = 60 * 60 * 1000;
const PAGINA_DE_LINHAS = 1000;

type Recusa = { erro: string; status: number };

/** De quem é o arquivo: de uma aba de projeto ou de um documento (projetoId nulo). */
export type Dono = { projetoId: string | null; abaId?: string; documentoId?: string };

/**
 * Soma os arquivos em uso: confirmados, ou reservados há menos de uma hora. `projetoId`:
 * os de um projeto; nulo, os de Documentos; `"todos"`, o portal inteiro.
 */
async function somarUso(escopo: string | null | "todos", ignorar?: string): Promise<number> {
  const limiteReserva = new Date(Date.now() - RESERVA_MS).toISOString();
  let usado = 0;
  for (let de = 0; ; de += PAGINA_DE_LINHAS) {
    let consulta = createAdminClient()
      .from("projeto_arquivos")
      .select("id, tamanho")
      .is("excluido_em", null)
      .or(`confirmado.eq.true,criado_em.gt."${limiteReserva}"`)
      .order("id")
      .range(de, de + PAGINA_DE_LINHAS - 1);
    if (escopo === null) consulta = consulta.is("projeto_id", null);
    else if (escopo !== "todos") consulta = consulta.eq("projeto_id", escopo);
    const { data, error } = await consulta;
    if (error) throw error;
    for (const a of data ?? []) if (a.id !== ignorar) usado += Number(a.tamanho);
    if ((data?.length ?? 0) < PAGINA_DE_LINHAS) return usado;
  }
}

export async function usoDoProjeto(projetoId: string, ignorar?: string): Promise<Uso> {
  return { usado: await somarUso(projetoId, ignorar), maximo: COTA_PROJETO.maxBytes };
}

export async function usoDeDocumentos(ignorar?: string): Promise<Uso> {
  return { usado: await somarUso(null, ignorar), maximo: COTA_DOCUMENTOS.maxBytes };
}

/** Uso de todos os projetos somado ao de Documentos. */
export const usoGeral = (ignorar?: string) => somarUso("todos", ignorar);

export const usoDoDono = (dono: Pick<Dono, "projetoId">, ignorar?: string) =>
  dono.projetoId ? usoDoProjeto(dono.projetoId, ignorar) : usoDeDocumentos(ignorar);

/** Confere tipo, tamanho e cota, registra o arquivo e devolve a URL assinada de envio. */
export async function reservarEnvio(
  dono: Dono,
  autorId: string,
  pedido: { nome: string; tamanho: number; especie: Especie },
): Promise<{ id: string; caminho: string; token: string; tipo: string; uso: Uso } | Recusa> {
  const nome = nomeLimpo(pedido.nome);
  const ext = pedido.especie === "imagem" ? (/\.jpe?g$/i.test(nome) ? "jpg" : "webp") : extensaoDe(nome);
  if (!ext) return { erro: RECUSA_TIPO, status: 415 };
  const tipo = ext === "webp" ? IMAGEM.tipo : ext === "jpg" ? IMAGEM.tipoReserva : ARQUIVO.tipos[ext];
  if (pedido.especie === "imagem" && pedido.tamanho > IMAGEM.maxBytes) return { erro: IMAGEM_GRANDE, status: 413 };
  if (pedido.especie === "arquivo" && pedido.tamanho > ARQUIVO.maxBytes) return { erro: ARQUIVO_GRANDE, status: 413 };

  const uso = await usoDoDono(dono);
  if (uso.usado + pedido.tamanho > uso.maximo) return { erro: dono.projetoId ? SEM_ESPACO : SEM_ESPACO_DOCUMENTOS, status: 403 };
  // O espaço da organização (todos os projetos e Documentos) é um só: perto do limite, ninguém envia.
  const geral = await usoGeral();
  if (geral + pedido.tamanho > COTA_ORGANIZACAO.bloqueioBytes) return { erro: SEM_ESPACO_ORGANIZACAO, status: 403 };
  avisarSeCheio(geral + pedido.tamanho);

  const db = createAdminClient();
  const caminho = `${dono.projetoId ?? "documentos"}/${dono.abaId ?? dono.documentoId}/${crypto.randomUUID()}.${ext}`;
  const { data: url, error: erroUrl } = await db.storage.from(BUCKET_PAGINAS).createSignedUploadUrl(caminho);
  if (erroUrl || !url) throw erroUrl ?? new Error("Sem URL de upload.");
  const { data, error } = await db
    .from("projeto_arquivos")
    .insert({
      projeto_id: dono.projetoId,
      aba_id: dono.abaId ?? null,
      documento_id: dono.documentoId ?? null,
      caminho,
      nome,
      tamanho: pedido.tamanho,
      tipo,
      criado_por: autorId,
    })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id as string, caminho, token: url.token, tipo, uso: { ...uso, usado: uso.usado + pedido.tamanho } };
}

/**
 * Depois do envio direto ao Storage: lê o arquivo, confere tamanho real, primeiros bytes e cota.
 * Se não passar, apaga o arquivo e o registro.
 */
export async function confirmarEnvio(dono: { coluna: "aba_id" | "documento_id"; id: string }, arquivoId: string, autorId: string): Promise<{ tamanho: number; uso: Uso } | Recusa> {
  const db = createAdminClient();
  const { data: linha, error } = await db
    .from("projeto_arquivos")
    .select("id, projeto_id, caminho, tipo, tamanho, confirmado")
    .eq("id", arquivoId)
    .eq(dono.coluna, dono.id)
    .eq("criado_por", autorId)
    .maybeSingle();
  if (error) throw error;
  if (!linha) return { erro: "Arquivo não encontrado.", status: 404 };
  const projetoId = linha.projeto_id as string | null;
  if (linha.confirmado) return { tamanho: Number(linha.tamanho), uso: await usoDoDono({ projetoId }) };

  const caminho = linha.caminho as string;
  const { data: blob, error: erroDownload } = await db.storage.from(BUCKET_PAGINAS).download(caminho);
  if (erroDownload || !blob) return { erro: "O envio não terminou. Tente de novo.", status: 409 };

  const recusar = async (erro: string, status: number): Promise<Recusa> => {
    await db.storage.from(BUCKET_PAGINAS).remove([caminho]);
    await db.from("projeto_arquivos").delete().eq("id", arquivoId);
    return { erro, status };
  };
  const imagem = (linha.tipo as string).startsWith("image/");
  if (blob.size > (imagem ? IMAGEM.maxBytes : ARQUIVO.maxBytes)) return recusar(imagem ? IMAGEM_GRANDE : ARQUIVO_GRANDE, 413);
  if (!conteudoConfere(linha.tipo as string, new Uint8Array(await blob.arrayBuffer()))) {
    return recusar("O conteúdo do arquivo não bate com o tipo dele.", 415);
  }
  const antes = await usoDoDono({ projetoId }, arquivoId);
  if (antes.usado + blob.size > antes.maximo) return recusar(projetoId ? SEM_ESPACO : SEM_ESPACO_DOCUMENTOS, 403);
  if ((await usoGeral(arquivoId)) + blob.size > COTA_ORGANIZACAO.bloqueioBytes) return recusar(SEM_ESPACO_ORGANIZACAO, 403);

  const { error: erroUpd } = await db.from("projeto_arquivos").update({ confirmado: true, tamanho: blob.size }).eq("id", arquivoId);
  if (erroUpd) throw erroUpd;
  return { tamanho: blob.size, uso: { ...antes, usado: antes.usado + blob.size } };
}

/** URL assinada, gerada na hora. Com `baixar`, o navegador salva com o nome original. */
export async function urlDeLeitura(arquivoId: string, baixar: boolean, segundos: number): Promise<string | null> {
  const db = createAdminClient();
  const { data, error } = await db.from("projeto_arquivos").select("caminho, nome, confirmado").eq("id", arquivoId).maybeSingle();
  if (error) throw error;
  if (!data?.confirmado) return null;
  const { data: url, error: erroUrl } = await db.storage
    .from(BUCKET_PAGINAS)
    .createSignedUrl(data.caminho as string, segundos, baixar ? { download: data.nome as string } : undefined);
  if (erroUrl) throw erroUrl;
  return url.signedUrl;
}

type Origem = {
  id: string;
  projeto_id: string | null;
  caminho: string;
  nome: string;
  tamanho: number;
  tipo: string;
  confirmado: boolean;
};

/**
 * Confere os anexos citados numa página. O que é de outro projeto é copiado para este (conta na
 * cota). O que não dá para usar nem copiar vira troca com `para: null`, e a página salva assim mesmo.
 */
export async function trazerAnexos(
  destino: Dono,
  anexos: AnexoCitado[],
  quem: Quem,
): Promise<Troca[]> {
  if (anexos.length === 0) return [];
  const db = createAdminClient();
  const { data, error } = await db
    .from("projeto_arquivos")
    .select("id, projeto_id, caminho, nome, tamanho, tipo, confirmado")
    .in("id", [...new Set(anexos.map((a) => a.id))]);
  if (error) throw error;
  const linhas = new Map((data as Origem[]).map((l) => [l.id, l]));

  const trocas: Troca[] = [];
  let uso: Uso | null = null;
  for (const anexo of new Map(anexos.map((a) => [a.id, a])).values()) {
    const origem = linhas.get(anexo.id);
    const serve = !!origem?.confirmado && (anexo.especie === "imagem") === origem.tipo.startsWith("image/");
    if (serve && origem.projeto_id === destino.projetoId) continue;
    let para: string | null = null;
    if (serve && podeVerProjeto(quem, origem.projeto_id)) {
      try {
        uso ??= await usoDoDono(destino);
        para = await copiar(origem, destino, quem, uso);
      } catch (e) {
        console.error("Falha ao copiar o arquivo de outro projeto:", e);
      }
    }
    trocas.push({ de: anexo.id, para });
  }
  return trocas;
}

/** Id da cópia no projeto de destino (reaproveita a que já existir). Null se a cota não der. */
async function copiar(origem: Origem, destino: Dono, quem: Quem, uso: Uso): Promise<string | null> {
  const db = createAdminClient();
  const tamanho = Number(origem.tamanho);
  const cabe = () => uso.usado + tamanho <= uso.maximo;

  const consultaPronta = db.from("projeto_arquivos").select("id, excluido_em").eq("origem_id", origem.id).eq("confirmado", true).limit(1);
  const { data: prontas, error } = await (destino.projetoId ? consultaPronta.eq("projeto_id", destino.projetoId) : consultaPronta.is("projeto_id", null));
  if (error) throw error;
  const pronta = prontas?.[0];
  if (pronta) {
    // Uma cópia que tinha saído das páginas volta a ocupar espaço.
    if (pronta.excluido_em) {
      if (!cabe()) return null;
      uso.usado += tamanho;
    }
    return pronta.id as string;
  }
  if (!cabe()) return null;

  const caminho = `${destino.projetoId ?? "documentos"}/${destino.abaId ?? destino.documentoId}/${crypto.randomUUID()}${origem.caminho.slice(origem.caminho.lastIndexOf("."))}`;
  const { error: erroCopia } = await db.storage.from(BUCKET_PAGINAS).copy(origem.caminho, caminho);
  if (erroCopia) throw erroCopia;
  const { data: nova, error: erroLinha } = await db
    .from("projeto_arquivos")
    .insert({
      projeto_id: destino.projetoId,
      aba_id: destino.abaId ?? null,
      documento_id: destino.documentoId ?? null,
      origem_id: origem.id,
      caminho,
      nome: origem.nome,
      tamanho,
      tipo: origem.tipo,
      confirmado: true,
      criado_por: quem.contaId,
    })
    .select("id")
    .single();
  if (erroLinha) {
    await db.storage.from(BUCKET_PAGINAS).remove([caminho]);
    throw erroLinha;
  }
  uso.usado += tamanho;
  return nova.id as string;
}

/**
 * Marca como excluídos os candidatos que nenhuma página (ou documento) ativa usa, e desmarca os
 * que voltaram a ser usados (desfazer, restaurar, colar em outra).
 * `projetoId` nulo: o escopo é Documentos. `daAba` e `doDocumento`: incluem como candidatos os
 * enviados por aquela página ou documento.
 */
export async function sincronizarArquivos(
  projetoId: string | null,
  candidatos: string[],
  daAba?: string,
  doDocumento?: string,
): Promise<void> {
  const db = createAdminClient();
  const ids = new Set(candidatos);
  const extra = daAba ? (["aba_id", daAba] as const) : doDocumento ? (["documento_id", doDocumento] as const) : null;
  if (extra) {
    const { data, error } = await db.from("projeto_arquivos").select("id").eq(extra[0], extra[1]);
    if (error) throw error;
    for (const a of data ?? []) ids.add(a.id as string);
  }
  if (ids.size === 0) return;

  let usados: Set<string>;
  if (projetoId) {
    const { data: abas, error } = await db
      .from("projeto_abas")
      .select("pagina:projeto_paginas(arquivos)")
      .eq("projeto_id", projetoId)
      .is("excluido_em", null);
    if (error) throw error;
    type Pagina = { arquivos: string[] } | null;
    // A relação é um para um, mas aceitamos as duas formas que a API pode devolver.
    usados = new Set((abas as unknown as { pagina: Pagina | Pagina[] }[]).flatMap((a) => [a.pagina].flat().flatMap((p) => p?.arquivos ?? [])));
  } else {
    usados = new Set();
    for (let de = 0; ; de += PAGINA_DE_LINHAS) {
      const { data, error } = await db
        .from("documentos")
        .select("arquivos")
        .is("excluido_em", null)
        .order("id")
        .range(de, de + PAGINA_DE_LINHAS - 1);
      if (error) throw error;
      for (const d of data ?? []) for (const a of (d.arquivos as string[]) ?? []) usados.add(a);
      if ((data?.length ?? 0) < PAGINA_DE_LINHAS) break;
    }
  }

  const fora = [...ids].filter((i) => !usados.has(i));
  const dentro = [...ids].filter((i) => usados.has(i));
  if (fora.length) {
    const r = await db.from("projeto_arquivos").update({ excluido_em: new Date().toISOString() }).in("id", fora).is("excluido_em", null);
    if (r.error) throw r.error;
  }
  if (dentro.length) {
    const r = await db.from("projeto_arquivos").update({ excluido_em: null }).in("id", dentro).not("excluido_em", "is", null);
    if (r.error) throw r.error;
  }
}

/** Avisa os admins (uma vez por mês e por nível) quando o espaço da organização passa de 800 MB. */
function avisarSeCheio(usado: number) {
  if (usado < COTA_ORGANIZACAO.avisoBytes) return;
  depois(() => avisarArmazenamento(usado));
}

export type ArquivoDoProjeto = { id: string; nome: string; tamanho: number; pagina: string | null; criadoEm: string };

export async function listarArquivosDoProjeto(projetoId: string): Promise<ArquivoDoProjeto[]> {
  const { data, error } = await createAdminClient()
    .from("projeto_arquivos")
    .select("id, nome, tamanho, criado_em, aba:projeto_abas!aba_id(titulo)")
    .eq("projeto_id", projetoId)
    .eq("confirmado", true)
    .is("excluido_em", null)
    .order("tamanho", { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data as unknown as { id: string; nome: string; tamanho: number; criado_em: string; aba: { titulo: string } | null }[]).map((a) => ({
    id: a.id,
    nome: a.nome,
    tamanho: Number(a.tamanho),
    pagina: a.aba?.titulo ?? null,
    criadoEm: a.criado_em,
  }));
}
