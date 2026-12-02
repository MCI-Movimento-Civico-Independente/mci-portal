import { NextResponse } from "next/server";
import { erroApi, FALHOU, SEM_CACHE, sessaoDaApi, UUID } from "@/lib/auth/api";
import { carregarDocumento, salvarDocumento } from "@/lib/documentos/servidor";
import { PAGINA } from "@/lib/limites";
import { validarPagina } from "@/lib/paginas/documento";

const quemDe = (s: { conta: { id: string }; souAdmin: boolean }) => ({ contaId: s.conta.id, souAdmin: s.souAdmin });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const { id } = await params;
  if (!UUID.test(id)) return erroApi("Documento não encontrado.", 404);
  try {
    const doc = await carregarDocumento(id, quemDe(c.sessao));
    return doc ? NextResponse.json(doc, { headers: SEM_CACHE }) : erroApi("Documento não encontrado.", 404);
  } catch (e) {
    console.error("Falha ao carregar o documento:", e);
    return erroApi(FALHOU, 500);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const { id } = await params;
  if (!UUID.test(id)) return erroApi("Documento não encontrado.", 404);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 415);

  const texto = await req.text();
  if (Buffer.byteLength(texto) > PAGINA.conteudoMaxBytes + 1024) {
    return erroApi(`O documento passou do limite de ${PAGINA.conteudoMaxBytes / 1024} KB.`, 413);
  }
  let corpo: { versao?: unknown; conteudo?: unknown };
  try {
    corpo = JSON.parse(texto);
  } catch {
    return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  }
  const versao = corpo?.versao;
  if (typeof versao !== "number" || !Number.isInteger(versao) || versao < 1) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  const v = validarPagina(corpo.conteudo);
  if ("erro" in v) return erroApi(v.erro, v.grande ? 413 : 400);

  try {
    const r = await salvarDocumento(id, versao, v.doc, v.anexos, quemDe(c.sessao));
    if (r.tipo === "nao_achou") return erroApi("Este documento foi excluído.", 404);
    if (r.tipo === "sem_edicao") return erroApi("Só admins editam esta pasta.", 403);
    if (r.tipo === "citacao_invalida") {
      return erroApi("O documento cita uma tarefa ou um grupo que não existe mais. Tire o bloco “removido” para salvar.", 400);
    }
    if (r.tipo === "conflito") return NextResponse.json({ conflito: true, por: r.por }, { status: 409, headers: SEM_CACHE });
    return NextResponse.json(
      { versao: r.versao, atualizadoEm: r.atualizadoEm, atualizadoPor: c.sessao.nome, uso: r.uso, trocas: r.trocas },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    console.error("Falha ao salvar o documento:", e);
    return erroApi(FALHOU, 500);
  }
}
