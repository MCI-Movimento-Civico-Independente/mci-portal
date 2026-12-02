import { NextResponse } from "next/server";
import { erroApi, FALHOU, lerJson, SEM_CACHE, sessaoDaApi, UUID } from "@/lib/auth/api";
import { carregarDocumento } from "@/lib/documentos/servidor";
import { reservarEnvio } from "@/lib/paginas/arquivos";

/** Antes de cada envio: confere tipo, tamanho e as cotas (Documentos e organização) e devolve a URL assinada. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const { id } = await params;
  const corpo = await lerJson<{ nome?: unknown; tamanho?: unknown; especie?: unknown }>(req);
  const { nome, tamanho, especie } = corpo ?? {};
  if (
    !UUID.test(id) ||
    typeof nome !== "string" ||
    typeof tamanho !== "number" ||
    !Number.isInteger(tamanho) ||
    tamanho <= 0 ||
    (especie !== "imagem" && especie !== "arquivo")
  ) {
    return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  }
  try {
    const doc = await carregarDocumento(id, { contaId: c.sessao.conta.id, souAdmin: c.sessao.souAdmin });
    if (!doc) return erroApi("Documento não encontrado.", 404);
    if (doc.somenteLeitura) return erroApi("Só admins editam esta pasta.", 403);
    const r = await reservarEnvio({ projetoId: null, documentoId: id }, c.sessao.conta.id, { nome, tamanho, especie });
    return "erro" in r ? erroApi(r.erro, r.status) : NextResponse.json(r, { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha ao preparar o envio:", e);
    return erroApi(FALHOU, 500);
  }
}
