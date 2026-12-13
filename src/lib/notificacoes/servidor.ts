import "server-only";
import { COORDENACAO_GERAL } from "@/lib/comites/regras";
import { after } from "next/server";
import { enviarConvites } from "@/lib/reunioes/envios";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarNoTelegram, type Aviso } from "./telegram";
import { preferenciasPadrao, type NotificacaoView, type Preferencias, type TipoNotificacao } from "./tipos";

export type NovaNotificacao = {
  contaId: string;
  tipo: TipoNotificacao;
  titulo: string;
  corpo: string;
  link: string;
  /** Quem fez a ação (não é notificado do que fez). Null: aviso automático. */
  atorId: string | null;
  origemTipo: "pagina" | "tarefa" | "comentario" | "reuniao" | "documento" | "armazenamento";
  origemId: string;
  referencia: string;
  /** Avisa também quem não entra no portal (só pelo Telegram). */
  externos?: boolean;
  /** Campos a mais no pedido ao bot; vai junto "acesso_portal". */
  telegram?: Record<string, unknown>;
  /** Manda no Telegram mesmo para quem fez a ação (sem pôr no sininho dessa pessoa). */
  incluirAtor?: boolean;
  /** Corpo mais longo que o comum, mantendo as quebras de linha. */
  corpoLongo?: boolean;
  /** Projeto do assunto: se for restrito a um comitê, só membros dele e admins são avisados. */
  projetoId?: string | null;
};

const CORPO = 300;
const CORPO_LONGO = 700;

const cortar = (t: string, max: number, manterLinhas = false) => {
  const limpo = (manterLinhas ? t.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n") : t.replace(/\s+/g, " ")).trim();
  if (limpo.length <= max) return limpo;
  // Corta sem partir ao meio um caractere de duas unidades (emoji), que o banco recusaria.
  return `${limpo.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
};

/** Roda depois da resposta, sem segurar a ação da pessoa. */
export function depois(tarefa: () => Promise<unknown>) {
  try {
    after(tarefa);
  } catch {
    // Fora de uma requisição (testes, scripts): dispara sem esperar.
    void tarefa();
  }
}

/**
 * Tira os avisos de projetos restritos para quem não é do comitê (nem admin, nem da coordenação): nem o sininho nem o
 * Telegram devem mostrar o título de uma tarefa que a pessoa não vê. Sem a migração, nada muda.
 */
async function soQuemPodeVer(lista: NovaNotificacao[]): Promise<NovaNotificacao[]> {
  const projetos = [...new Set(lista.map((n) => n.projetoId).filter((i): i is string => !!i))];
  if (!projetos.length) return lista;
  const db = createAdminClient();
  const r = await db.from("projetos").select("id, restrito_ao_comite").in("id", projetos).not("restrito_ao_comite", "is", null);
  if (r.error) {
    if (r.error.code === "42703") return lista;
    throw r.error;
  }
  const restritos = new Map((r.data ?? []).map((p) => [p.id as string, p.restrito_ao_comite as string]));
  if (!restritos.size) return lista;
  const contas = [...new Set(lista.map((n) => n.contaId))];
  const [membros, admins] = await Promise.all([
    db.from("comite_membros").select("conta_id, comite_slug").in("conta_id", contas).in("comite_slug", [...new Set([...restritos.values(), COORDENACAO_GERAL])]),
    db.from("contas").select("id").in("id", contas).eq("papel", "admin"),
  ]);
  if (membros.error) throw membros.error;
  if (admins.error) throw admins.error;
  const dentro = new Set((membros.data ?? []).map((m) => `${m.conta_id}|${m.comite_slug}`));
  const souAdmin = new Set((admins.data ?? []).map((a) => a.id as string));
  return lista.filter((n) => {
    const comite = n.projetoId ? restritos.get(n.projetoId) : undefined;
    return !comite || souAdmin.has(n.contaId) || dentro.has(`${n.contaId}|${comite}`) || dentro.has(`${n.contaId}|${COORDENACAO_GERAL}`);
  });
}

/**
 * Grava as notificações (respeitando as preferências, sem repetir) e avisa no Telegram as que
 * são novas. Nunca lança erro: a ação que gerou o aviso vale de qualquer jeito.
 */
export async function notificar(lista: NovaNotificacao[]): Promise<number> {
  try {
    const db = createAdminClient();
    const unicas = await soQuemPodeVer([
      ...new Map(
        lista.filter((n) => n.contaId !== n.atorId || n.incluirAtor).map((n) => [`${n.contaId}|${n.tipo}|${n.referencia}`, n]),
      ).values(),
    ]);
    if (!unicas.length) return 0;
    const ids = [...new Set(unicas.map((n) => n.contaId))];
    const [contas, preferencias] = await Promise.all([
      // Quem tem acesso à organização. Os outros só recebem os avisos marcados com `externos`.
      db.from("contas").select("id").in("id", ids).in("papel", ["organizacao", "admin"]),
      db.from("notificacao_preferencias").select("conta_id, tipo, no_portal, no_telegram").in("conta_id", ids),
    ]);
    if (contas.error) throw contas.error;
    if (preferencias.error) throw preferencias.error;
    const comAcesso = new Set((contas.data ?? []).map((c) => c.id as string));
    const escolha = new Map(
      (preferencias.data ?? []).map((p) => [`${p.conta_id}|${p.tipo}`, { portal: p.no_portal as boolean, telegram: p.no_telegram as boolean }]),
    );
    const padrao = preferenciasPadrao();
    const preferencia = (n: NovaNotificacao) => escolha.get(`${n.contaId}|${n.tipo}`) ?? padrao[n.tipo];

    const linhas = unicas
      .filter((n) => (comAcesso.has(n.contaId) || n.externos) && (preferencia(n).portal || preferencia(n).telegram))
      .map((n) => ({
        conta_id: n.contaId,
        tipo: n.tipo,
        titulo: cortar(n.titulo, 200),
        corpo: cortar(n.corpo, n.corpoLongo ? CORPO_LONGO : CORPO, n.corpoLongo),
        link: n.link,
        ator_conta_id: n.atorId,
        origem_tipo: n.origemTipo,
        origem_id: n.origemId,
        referencia: n.referencia,
        no_portal: preferencia(n).portal && comAcesso.has(n.contaId) && n.contaId !== n.atorId,
      }));
    if (!linhas.length) return 0;
    // ignoreDuplicates: volta só o que entrou agora, e só isso vai para o Telegram.
    const { data, error } = await db
      .from("notificacoes")
      .upsert(linhas, { onConflict: "conta_id,tipo,referencia", ignoreDuplicates: true })
      .select("conta_id, tipo, titulo, corpo, link, referencia");
    if (error) throw error;
    const novas = (data ?? []) as { conta_id: string; tipo: TipoNotificacao; titulo: string; corpo: string; link: string; referencia: string }[];
    const pedidos = new Map(unicas.map((n) => [`${n.contaId}|${n.tipo}|${n.referencia}`, n]));
    const paraTelegram = novas
      .filter((n) => (escolha.get(`${n.conta_id}|${n.tipo}`) ?? padrao[n.tipo]).telegram)
      .map(({ conta_id, tipo, titulo, corpo, link, referencia }): Aviso => {
        const extras = pedidos.get(`${conta_id}|${tipo}|${referencia}`)?.telegram;
        return { conta_id, titulo, corpo, link, extras: extras && { ...extras, acesso_portal: comAcesso.has(conta_id) } };
      });
    // Convites com botões têm fila própria, com repetição se o bot não responder.
    const convites = paraTelegram.filter((n) => n.extras?.presenca === true);
    const comuns = paraTelegram.filter((n) => n.extras?.presenca !== true);
    if (convites.length) depois(() => enviarConvites(convites));
    if (comuns.length) depois(() => avisarNoTelegram(comuns));
    return novas.length;
  } catch (erro) {
    console.error("Falha ao gerar notificações:", erro);
    return 0;
  }
}

export async function listarNotificacoes(
  contaId: string,
  { tipo, limite = 30 }: { tipo?: TipoNotificacao; limite?: number } = {},
): Promise<{ itens: NotificacaoView[]; naoLidas: number }> {
  const db = createAdminClient();
  let lista = db
    .from("notificacoes")
    .select("id, tipo, titulo, corpo, link, lida_em, criado_em")
    .eq("conta_id", contaId)
    .eq("no_portal", true)
    .order("criado_em", { ascending: false })
    .limit(limite);
  if (tipo) lista = lista.eq("tipo", tipo);
  const [itens, contagem] = await Promise.all([
    lista,
    db.from("notificacoes").select("id", { count: "exact", head: true }).eq("conta_id", contaId).eq("no_portal", true).is("lida_em", null),
  ]);
  if (itens.error) throw itens.error;
  if (contagem.error) throw contagem.error;
  return {
    naoLidas: contagem.count ?? 0,
    itens: (itens.data ?? []).map((n) => ({
      id: n.id as string,
      tipo: n.tipo as TipoNotificacao,
      titulo: n.titulo as string,
      corpo: n.corpo as string,
      link: n.link as string,
      lida: !!n.lida_em,
      criadoEm: n.criado_em as string,
    })),
  };
}

/** Marca como lidas as notificações da própria pessoa: as informadas ou todas. */
export async function marcarLidas(contaId: string, ids: string[] | "todas"): Promise<void> {
  let consulta = createAdminClient()
    .from("notificacoes")
    .update({ lida_em: new Date().toISOString() })
    .eq("conta_id", contaId)
    .is("lida_em", null);
  if (ids !== "todas") consulta = consulta.in("id", ids);
  const { error } = await consulta;
  if (error) throw error;
}

export async function preferenciasDe(contaId: string): Promise<Preferencias> {
  const { data, error } = await createAdminClient()
    .from("notificacao_preferencias")
    .select("tipo, no_portal, no_telegram")
    .eq("conta_id", contaId);
  if (error) throw error;
  const saida = preferenciasPadrao();
  for (const p of data ?? []) saida[p.tipo as TipoNotificacao] = { portal: p.no_portal as boolean, telegram: p.no_telegram as boolean };
  return saida;
}

export async function salvarPreferencia(contaId: string, tipo: TipoNotificacao, valor: { portal: boolean; telegram: boolean }) {
  const { error } = await createAdminClient()
    .from("notificacao_preferencias")
    .upsert({ conta_id: contaId, tipo, no_portal: valor.portal, no_telegram: valor.telegram }, { onConflict: "conta_id,tipo" });
  if (error) throw error;
}
