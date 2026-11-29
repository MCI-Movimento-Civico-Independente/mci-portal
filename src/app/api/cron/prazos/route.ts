import { NextResponse } from "next/server";
import { recusaDoCron } from "@/lib/auth/cron";
import { avisarPrazos } from "@/lib/notificacoes/eventos";

/**
 * Rotina diária dos avisos de prazo, chamada pelo pg_cron do Supabase (supabase/cron/prazos.sql).
 * Rodar duas vezes no dia não repete avisos.
 */
export async function POST(req: Request) {
  const recusa = recusaDoCron(req);
  if (recusa) return recusa;
  try {
    return NextResponse.json(await avisarPrazos());
  } catch (erro) {
    console.error("Falha nos avisos de prazo:", erro);
    return NextResponse.json({ erro: "Falhou." }, { status: 500 });
  }
}
