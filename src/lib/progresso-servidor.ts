import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emPartes, todasAsLinhas } from "@/lib/supabase/paginar";
import type { TarefaDoProgresso } from "./progresso";

export type TarefaContada = TarefaDoProgresso & {
  comite_slug: string | null;
  projeto_id: string | null;
  grupo_id: string | null;
};

/**
 * Tarefas de primeiro nível com a conta das subtarefas: todas, ou só as de um projeto ou de
 * alguns grupos. Quem chama já conferiu o que a pessoa pode ver.
 */
export async function tarefasParaProgresso(recorte?: { coluna: "projeto_id" | "grupo_id"; valores: string[] }): Promise<TarefaContada[]> {
  const db = createAdminClient();
  const topo = await todasAsLinhas<Omit<TarefaContada, "subtarefas" | "subtarefasFeitas"> & { id: string }>((de, ate) => {
    let q = db.from("tarefas").select("id, status, comite_slug, projeto_id, grupo_id").is("pai_id", null);
    if (recorte) q = q.in(recorte.coluna, recorte.valores);
    return q.order("id").range(de, ate);
  });

  type Sub = { pai_id: string; status: string };
  // Sem recorte, todas as subtarefas de uma vez; com recorte, só as das tarefas lidas (os grupos
  // de ids são buscados ao mesmo tempo).
  const subs: Sub[] = (
    await Promise.all(
      (recorte ? emPartes(topo.map((t) => t.id)) : [null]).map((pais) =>
        todasAsLinhas<Sub>((de, ate) => {
          const q = db.from("tarefas").select("pai_id, status");
          return (pais ? q.in("pai_id", pais) : q.not("pai_id", "is", null)).order("id").range(de, ate);
        }),
      ),
    )
  ).flat();

  const contas = new Map<string, [number, number]>();
  for (const s of subs) {
    const [total, feitas] = contas.get(s.pai_id) ?? [0, 0];
    contas.set(s.pai_id, [total + 1, feitas + (s.status === "concluida" ? 1 : 0)]);
  }
  return topo.map(({ id, ...t }) => {
    const [subtarefas, subtarefasFeitas] = contas.get(id) ?? [0, 0];
    return { ...t, subtarefas, subtarefasFeitas };
  });
}
