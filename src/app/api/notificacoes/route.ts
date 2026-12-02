import { NextResponse } from "next/server";
import { erroApi, FALHOU, SEM_CACHE, sessaoDaApiMembro } from "@/lib/auth/api";
import { listarNotificacoes } from "@/lib/notificacoes/servidor";
import { ehTipo } from "@/lib/notificacoes/tipos";

/** As notificações de quem está logado. ?tipo=<tipo>&limite=<até 200> */
export async function GET(req: Request) {
  const c = await sessaoDaApiMembro();
  if ("resposta" in c) return c.resposta;
  const p = new URL(req.url).searchParams;
  const tipo = p.get("tipo");
  const limite = Math.min(200, Math.max(1, Number(p.get("limite")) || 30));
  try {
    return NextResponse.json(await listarNotificacoes(c.sessao.conta.id, { tipo: ehTipo(tipo) ? tipo : undefined, limite }), { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha ao listar as notificações:", e);
    return erroApi(FALHOU, 500);
  }
}
