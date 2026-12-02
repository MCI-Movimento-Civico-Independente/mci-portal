import "server-only";
import { COTA_ORGANIZACAO } from "@/lib/limites";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatarTamanho } from "@/lib/paginas/arquivos-tipos";
import { notificar } from "./servidor";

/**
 * Aviso aos admins no sininho: o espaço da organização passou de 800 MB (ou de 950 MB, quando os
 * envios são bloqueados). Um aviso por nível e por mês: a mesma referência não repete.
 */
export async function avisarArmazenamento(usado: number): Promise<void> {
  try {
    const bloqueado = usado >= COTA_ORGANIZACAO.bloqueioBytes;
    const { data, error } = await createAdminClient().from("contas").select("id").eq("papel", "admin");
    if (error) throw error;
    const mes = new Date().toISOString().slice(0, 7);
    const nivel = bloqueado ? "bloqueio" : "aviso";
    await notificar(
      (data ?? []).map((c) => ({
        contaId: c.id as string,
        tipo: "armazenamento" as const,
        titulo: bloqueado ? "O espaço da organização está quase cheio: envios bloqueados" : "O espaço da organização passou de 800 MB",
        corpo: `${formatarTamanho(usado)} de 1 GB em uso. Veja o que dá para limpar em Administração › Armazenamento.`,
        link: "/org/admin/armazenamento",
        atorId: null,
        origemTipo: "armazenamento" as const,
        // Referência fixa por mês: cada nível avisa uma vez.
        origemId: c.id as string,
        referencia: `armazenamento:${nivel}:${mes}`,
      })),
    );
  } catch (erro) {
    console.error("Falha ao avisar sobre o armazenamento:", erro);
  }
}
