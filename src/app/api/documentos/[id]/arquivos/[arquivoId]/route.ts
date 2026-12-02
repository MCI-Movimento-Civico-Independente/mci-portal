import { NextResponse } from "next/server";
import { erroApi, FALHOU, lerJson, SEM_CACHE, sessaoDaApi, UUID } from "@/lib/auth/api";
import { carregarDocumento } from "@/lib/documentos/servidor";
import { confirmarEnvio } from "@/lib/paginas/arquivos";

/** Depois do envio: o servidor confere o arquivo que chegou ao Storage. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; arquivoId: string }> }) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const { id, arquivoId } = await params;
  if (!(await lerJson(req)) || !UUID.test(id) || !UUID.test(arquivoId)) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  try {
    const doc = await carregarDocumento(id, { contaId: c.sessao.conta.id, souAdmin: c.sessao.souAdmin });
    if (!doc) return erroApi("Documento não encontrado.", 404);
    if (doc.somenteLeitura) return erroApi("Só admins editam esta pasta.", 403);
    const r = await confirmarEnvio({ coluna: "documento_id", id }, arquivoId, c.sessao.conta.id);
    return "erro" in r ? erroApi(r.erro, r.status) : NextResponse.json(r, { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha ao conferir o envio:", e);
    return erroApi(FALHOU, 500);
  }
}
