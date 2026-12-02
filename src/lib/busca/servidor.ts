import "server-only";
import { podeVerProjeto } from "@/lib/auth/projetos";
import { buscarDocumentos } from "@/lib/documentos/servidor";
import { ocultosDe } from "@/lib/projetos/acesso";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerCodigo, linkDaTarefa } from "@/lib/vinculos/tipos";
import { MAX_POR_TIPO, TIPOS_DE_BUSCA, type GrupoDeBusca, type ItemDeBusca, type TipoDeBusca } from "./tipos";

type Quem = { contaId: string; souAdmin: boolean; podeOrg: boolean };
type Linha = { tipo: TipoDeBusca; id: string; titulo: string; detalhe: string | null; projeto_id: string | null; aba_id: string | null; numero: number | null };

const SEM_FUNCAO = ["PGRST202", "42883"];

/**
 * Busca em tudo ao mesmo tempo, já agrupada por tipo. Pastas de documentos e projetos que a pessoa
 * não pode ver ficam de fora (filtro feito aqui, antes de contar o "mais"). Um tipo que falhar não
 * derruba os outros.
 */
export async function buscaGlobal(texto: string, quem: Quem, porTipo = MAX_POR_TIPO, tipos?: TipoDeBusca[]): Promise<GrupoDeBusca[]> {
  const q = texto.trim().slice(0, 100);
  const numero = lerCodigo(q);
  // Duas letras no mínimo (um código como "T-4" ou "4" também vale).
  if (!q || (q.length < 2 && numero === null)) return [];
  const querTipo = (t: TipoDeBusca) => !tipos || tipos.includes(t);
  // Projetos restritos a comitês de que a pessoa não faz parte não aparecem (tarefas e páginas incluídas).
  const quemVe = { contaId: quem.contaId, podeOrg: quem.podeOrg, ocultos: await ocultosDe(quem.contaId, quem.souAdmin) };

  const doBanco = async (): Promise<ItemDeBusca[]> => {
    // Pede de sobra: o filtro de permissão pode tirar alguns.
    const { data, error } = await createAdminClient().rpc("buscar_global", { p_termo: q, p_numero: numero, p_limite: Math.min(100, porTipo * 4 + 1) });
    if (error) {
      // Migração da busca ainda não rodada: só os documentos aparecem.
      if (!SEM_FUNCAO.includes(error.code ?? "")) throw error;
      console.error("A função buscar_global não existe: rode a migração 20261215140000_busca_global.sql.");
      return [];
    }
    return ((data ?? []) as Linha[])
      .filter((l) => querTipo(l.tipo) && (l.tipo === "pessoa" || l.tipo === "comite" || podeVerProjeto(quemVe, l.projeto_id)))
      .map((l): ItemDeBusca => {
        const href =
          l.tipo === "tarefa"
            ? linkDaTarefa({ id: l.id, projeto_id: l.projeto_id })
            : l.tipo === "projeto"
              ? `/org/projetos/${l.id}`
              : l.tipo === "pagina"
                ? `/org/projetos/${l.projeto_id}/${l.aba_id}`
                : l.tipo === "pessoa"
                  ? `/org/tarefas?pessoa=${l.id}`
                  : `/org/projetos?comite=${l.id}`;
        return { tipo: l.tipo, id: l.id, titulo: l.titulo, detalhe: l.tipo === "tarefa" ? [`T-${l.numero}`, l.detalhe].filter(Boolean).join(" · ") : l.detalhe, href };
      });
  };

  const dosDocumentos = async (): Promise<ItemDeBusca[]> => {
    if (!querTipo("documento")) return [];
    const r = await buscarDocumentos(q, quem);
    return r.map((d) => ({ tipo: "documento", id: d.id, titulo: d.titulo, detalhe: d.caminho.map((c) => c.nome).join(" / "), href: `/org/documentos/${d.id}` }));
  };

  const [banco, docs] = await Promise.all([
    doBanco().catch((e) => (console.error("Falha na busca global:", e), [] as ItemDeBusca[])),
    dosDocumentos().catch((e) => (console.error("Falha na busca de documentos:", e), [] as ItemDeBusca[])),
  ]);
  const todos = [...banco, ...docs];
  return TIPOS_DE_BUSCA.flatMap(({ tipo, titulo }) => {
    const itens = todos.filter((i) => i.tipo === tipo);
    return itens.length ? [{ tipo, titulo, itens: itens.slice(0, porTipo), mais: itens.length > porTipo }] : [];
  });
}
