import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { colunasValidas, TODAS_AS_COLUNAS, type ChaveColuna } from "@/lib/tabela";

// Preferências de tela por pessoa. Quem chama já conferiu o login e o papel.

const chaveDasColunas = (projetoId: string) => `tabela:colunas:${projetoId}`;
const semTabela = (code?: string) => code === "PGRST205" || code === "42P01";

/** As colunas que a pessoa escolheu para a Tabela do projeto (todas, se nunca escolheu). */
export async function lerColunas(contaId: string, projetoId: string): Promise<ChaveColuna[]> {
  const { data, error } = await createAdminClient()
    .from("preferencias_de_tela")
    .select("valor")
    .eq("conta_id", contaId)
    .eq("chave", chaveDasColunas(projetoId))
    .maybeSingle();
  if (error) {
    // Migração ainda não aplicada: a Tabela abre com todas as colunas.
    if (semTabela(error.code)) return TODAS_AS_COLUNAS;
    throw error;
  }
  return data ? colunasValidas(data.valor) : TODAS_AS_COLUNAS;
}

/** Devolve falso se a tabela de preferências ainda não existe no banco. */
export async function gravarColunas(contaId: string, projetoId: string, colunas: ChaveColuna[]): Promise<boolean> {
  const { error } = await createAdminClient()
    .from("preferencias_de_tela")
    .upsert({ conta_id: contaId, chave: chaveDasColunas(projetoId), valor: colunas, atualizado_em: new Date().toISOString() });
  if (error) {
    if (semTabela(error.code)) return false;
    throw error;
  }
  return true;
}
