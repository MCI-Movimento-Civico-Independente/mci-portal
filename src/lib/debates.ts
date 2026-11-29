import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { somarDias, type ItemDebate } from "./calendario";

const FUSO = "America/Sao_Paulo";

/**
 * Debates agendados pelo bot Carcará (tabela agenda_debates), só para consulta, entre os dias
 * `de` e `ate`. Os cancelados ficam de fora. Falha não derruba o calendário.
 */
export async function listarDebates(de: string, ate: string): Promise<ItemDebate[]> {
  const { data, error } = await createAdminClient()
    .from("agenda_debates")
    .select("id, titulo, descricao, data_hora, status")
    .neq("status", "cancelado")
    // O Brasil não tem horário de verão desde 2019: Brasília é sempre UTC-3.
    .gte("data_hora", `${de}T00:00:00-03:00`)
    .lt("data_hora", `${somarDias(ate, 1)}T00:00:00-03:00`)
    .order("data_hora")
    .limit(200);
  if (error) {
    console.error("Falha ao ler os debates:", error.message);
    return [];
  }
  return (data ?? []).map((d) => {
    const quando = new Date(d.data_hora as string);
    const dia = quando.toLocaleDateString("en-CA", { timeZone: FUSO });
    return {
      tipo: "debate",
      id: String(d.id),
      titulo: d.titulo as string,
      de: dia,
      ate: dia,
      hora: quando.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }),
      descricao: (d.descricao as string | null) ?? null,
      publicado: d.status !== "agendado",
    };
  });
}
