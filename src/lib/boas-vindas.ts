import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A pessoa já viu (ou pulou) as boas-vindas? Sem a migração (coluna ausente) ou com qualquer erro,
 * responde "já viu": melhor não mostrar a tela do que mostrá-la a cada acesso.
 */
export async function jaViuBoasVindas(contaId: string): Promise<boolean> {
  const { data, error } = await createAdminClient().from("contas").select("boas_vindas_em").eq("id", contaId).maybeSingle();
  if (error || !data) return true;
  return data.boas_vindas_em != null;
}

export async function marcarBoasVindas(contaId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("contas")
    .update({ boas_vindas_em: new Date().toISOString() })
    .eq("id", contaId)
    .is("boas_vindas_em", null);
  if (error) throw error;
}
