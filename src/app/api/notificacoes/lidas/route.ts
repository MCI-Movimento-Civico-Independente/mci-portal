import { NextResponse } from "next/server";
import { erroApi, FALHOU, lerJson, SEM_CACHE, sessaoDaApiMembro, UUID } from "@/lib/auth/api";
import { marcarLidas } from "@/lib/notificacoes/servidor";

/** Corpo: {"ids": [...]} ou {"todas": true}. Só mexe nas notificações da própria pessoa. */
export async function POST(req: Request) {
  const c = await sessaoDaApiMembro();
  if ("resposta" in c) return c.resposta;
  const corpo = await lerJson<{ ids?: unknown; todas?: unknown }>(req);
  const ids = corpo?.ids;
  const lista = Array.isArray(ids) && ids.length <= 200 && ids.every((i) => typeof i === "string" && UUID.test(i)) ? (ids as string[]) : null;
  if (corpo?.todas !== true && !lista) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  try {
    await marcarLidas(c.sessao.conta.id, corpo?.todas === true ? "todas" : lista!);
    return NextResponse.json({}, { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha ao marcar como lidas:", e);
    return erroApi(FALHOU, 500);
  }
}
