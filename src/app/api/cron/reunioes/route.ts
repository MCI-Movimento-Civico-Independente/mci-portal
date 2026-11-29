import { NextResponse } from "next/server";
import { recusaDoCron } from "@/lib/auth/cron";
import { reenviarConvites } from "@/lib/reunioes/envios";
import { avisarLembretes } from "@/lib/reunioes/servidor";

export const maxDuration = 60;

/**
 * Lembretes de reunião e reenvio dos convites que falharam, chamada pelo pg_cron do Supabase
 * (supabase/cron/reunioes.sql). Rodar várias vezes não repete lembretes nem convites.
 */
export async function POST(req: Request) {
  const recusa = recusaDoCron(req);
  if (recusa) return recusa;
  // Uma parte não segura a outra.
  const [lembretes, reenvios] = await Promise.allSettled([avisarLembretes(), reenviarConvites()]);
  for (const r of [lembretes, reenvios]) if (r.status === "rejected") console.error("Falha na rotina das reuniões:", r.reason);
  const falhou = lembretes.status === "rejected" || reenvios.status === "rejected";
  return NextResponse.json(
    {
      lembretes: lembretes.status === "fulfilled" ? lembretes.value : null,
      reenvios: reenvios.status === "fulfilled" ? reenvios.value : null,
    },
    { status: falhou ? 500 : 200 },
  );
}
