import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const resumo = (t: string) => createHash("sha256").update(t).digest();

/**
 * Rotas chamadas pelo pg_cron do Supabase, protegidas por "Authorization: Bearer CRON_SECRET".
 * Devolve a resposta de recusa, ou null se o pedido pode seguir.
 */
export function recusaDoCron(req: Request): NextResponse | null {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return NextResponse.json({ erro: "CRON_SECRET não configurado." }, { status: 503 });
  // Compara os resumos: mesmo tamanho sempre, sem vazar pelo tempo de resposta.
  if (!timingSafeEqual(resumo(req.headers.get("authorization") ?? ""), resumo(`Bearer ${segredo}`))) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  return null;
}
