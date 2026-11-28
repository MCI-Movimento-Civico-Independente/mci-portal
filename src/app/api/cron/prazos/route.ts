import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { avisarPrazos } from "@/lib/notificacoes/eventos";

const resumo = (t: string) => createHash("sha256").update(t).digest();

/**
 * Rotina diária dos avisos de prazo, chamada pelo pg_cron do Supabase (supabase/cron/prazos.sql).
 * Protegida por "Authorization: Bearer CRON_SECRET". Rodar duas vezes no dia não repete avisos.
 */
export async function POST(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return NextResponse.json({ erro: "CRON_SECRET não configurado." }, { status: 503 });
  // Compara os resumos: mesmo tamanho sempre, sem vazar pelo tempo de resposta.
  if (!timingSafeEqual(resumo(req.headers.get("authorization") ?? ""), resumo(`Bearer ${segredo}`))) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  try {
    return NextResponse.json(await avisarPrazos());
  } catch (erro) {
    console.error("Falha nos avisos de prazo:", erro);
    return NextResponse.json({ erro: "Falhou." }, { status: 500 });
  }
}
