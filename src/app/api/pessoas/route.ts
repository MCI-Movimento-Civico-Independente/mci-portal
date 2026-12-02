import { NextResponse } from "next/server";
import { erroApi, FALHOU, SEM_CACHE, sessaoDaApi, UUID } from "@/lib/auth/api";
import { pessoasDaOrg } from "@/lib/pessoas";
import { createAdminClient } from "@/lib/supabase/admin";

/** Pessoas da organização. ?projeto=<id> ou ?tarefa=<id> põe quem participa do projeto primeiro. */
export async function GET(req: Request) {
  const c = await sessaoDaApi();
  if ("resposta" in c) return c.resposta;
  const p = new URL(req.url).searchParams;
  let projeto = p.get("projeto");
  const tarefa = p.get("tarefa");
  if ((projeto && !UUID.test(projeto)) || (tarefa && !UUID.test(tarefa))) return erroApi("Não deu para entender o pedido. Atualize a página e tente de novo.", 400);
  try {
    if (!projeto && tarefa) {
      const { data } = await createAdminClient().from("tarefas").select("projeto_id, pai:tarefas!pai_id(projeto_id)").eq("id", tarefa).maybeSingle();
      const linha = data as unknown as { projeto_id: string | null; pai: { projeto_id: string | null } | null } | null;
      projeto = linha?.projeto_id ?? linha?.pai?.projeto_id ?? null;
    }
    return NextResponse.json({ pessoas: await pessoasDaOrg(projeto) }, { headers: SEM_CACHE });
  } catch (e) {
    console.error("Falha ao listar as pessoas:", e);
    return erroApi(FALHOU, 500);
  }
}
