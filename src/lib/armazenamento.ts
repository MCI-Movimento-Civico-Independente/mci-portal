import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGINA_DE_LINHAS = 1000;
const RESERVA_MS = 60 * 60 * 1000;

export type UsoDeProjeto = { id: string; nome: string; bytes: number; arquivos: number };
export type ResumoDeArmazenamento = {
  /** Em uso (projetos + Documentos): é o que a cota geral conta. */
  total: number;
  porProjeto: UsoDeProjeto[];
  documentos: { bytes: number; arquivos: number };
  /** Arquivos que saíram das páginas (ou foram para a Lixeira) mas ainda ocupam espaço no Storage. */
  removidos: { bytes: number; arquivos: number };
};

/** O uso geral, por projeto, para a tela "Armazenamento" dos admins. */
export async function resumoDeArmazenamento(): Promise<ResumoDeArmazenamento> {
  const db = createAdminClient();
  const limiteReserva = Date.now() - RESERVA_MS;
  const porProjeto = new Map<string, { bytes: number; arquivos: number }>();
  const documentos = { bytes: 0, arquivos: 0 };
  const removidos = { bytes: 0, arquivos: 0 };

  for (let de = 0; ; de += PAGINA_DE_LINHAS) {
    const { data, error } = await db
      .from("projeto_arquivos")
      .select("projeto_id, tamanho, confirmado, criado_em, excluido_em")
      .order("id")
      .range(de, de + PAGINA_DE_LINHAS - 1);
    if (error) throw error;
    for (const a of data ?? []) {
      const bytes = Number(a.tamanho);
      if (a.excluido_em) {
        // Só ocupa espaço de verdade o que chegou a subir.
        if (a.confirmado) {
          removidos.bytes += bytes;
          removidos.arquivos++;
        }
        continue;
      }
      // Mesma regra da cota: confirmado, ou reservado há menos de uma hora.
      if (!a.confirmado && Date.parse(a.criado_em as string) <= limiteReserva) continue;
      const alvo = a.projeto_id ? (porProjeto.get(a.projeto_id as string) ?? { bytes: 0, arquivos: 0 }) : documentos;
      alvo.bytes += bytes;
      alvo.arquivos++;
      if (a.projeto_id) porProjeto.set(a.projeto_id as string, alvo);
    }
    if ((data?.length ?? 0) < PAGINA_DE_LINHAS) break;
  }

  const ids = [...porProjeto.keys()];
  const nomes = new Map<string, string>();
  if (ids.length) {
    const { data, error } = await db.from("projetos").select("id, nome").in("id", ids);
    if (error) throw error;
    for (const p of data ?? []) nomes.set(p.id as string, p.nome as string);
  }
  const lista = [...porProjeto.entries()]
    .map(([id, v]) => ({ id, nome: nomes.get(id) ?? "Projeto removido", ...v }))
    .sort((a, b) => b.bytes - a.bytes);
  return { total: lista.reduce((s, p) => s + p.bytes, documentos.bytes), porProjeto: lista, documentos, removidos };
}
