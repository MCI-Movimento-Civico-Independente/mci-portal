import { NextResponse } from "next/server";
import { recusaDoCron } from "@/lib/auth/cron";
import { avisarLembretes } from "@/lib/reunioes/servidor";

/**
 * Lembretes de reunião, chamada a cada 10 minutos pelo pg_cron do Supabase
 * (supabase/cron/reunioes.sql). Rodar várias vezes não repete lembretes.
 */
export async function POST(req: Request) {
  const recusa = recusaDoCron(req);
  if (recusa) return recusa;
  try {
    return NextResponse.json(await avisarLembretes());
  } catch (erro) {
    console.error("Falha nos lembretes de reunião:", erro);
    return NextResponse.json({ erro: "Falhou." }, { status: 500 });
  }
}
