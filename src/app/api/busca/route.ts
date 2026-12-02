import { NextResponse } from "next/server";
import { erroApi, FALHOU, SEM_CACHE, sessaoDaApi } from "@/lib/auth/api";
import { buscaGlobal } from "@/lib/busca/servidor";

/** Busca global: ?q=<texto>. Já filtrada pelo que a pessoa pode ver. */
export async function GET(req: Request) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.length > 200) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  try {
    const grupos = await buscaGlobal(q, { contaId: c.sessao.conta.id, souAdmin: c.sessao.souAdmin, podeOrg: c.sessao.podeOrg });
    return NextResponse.json({ grupos }, { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha na busca global:", e);
    return erroApi(FALHOU, 500);
  }
}
