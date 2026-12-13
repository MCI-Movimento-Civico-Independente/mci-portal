import "server-only";
import { depois } from "@/lib/notificacoes/servidor";
import { avisarNoTelegram, pedirConviteDeComite } from "@/lib/notificacoes/telegram";
import { createAdminClient } from "@/lib/supabase/admin";
import { premiarEntradaNoComite } from "@/lib/xp";
import { papeisDe, podeGerir, type Quem } from "./membros";
import { COORDENACAO_GERAL, ehCoordenacaoGeral } from "./regras";

// Pedidos para entrar num comitê, feitos pela comunidade (o bot grava em pedidos_comite pelo
// Telegram da pessoa). Aqui a coordenação decide: aprovar põe a pessoa em comite_membros.

export type StatusDoPedido = "pendente" | "aprovado" | "recusado";

export type PedidoDeComite = {
  id: number;
  comite: string;
  status: StatusDoPedido;
  contaId: string | null;
  nome: string;
  habilidades: string;
  disponibilidade: string;
  /** Quando o pedido foi feito (a coluna pode não existir). */
  criadoEm: string | null;
  nivel: { numero: number; nome: string | null } | null;
  /** Entrada da conta no portal (ISO). */
  desde: string | null;
  /** Comitês em que a pessoa já está. */
  jaEm: string[];
};

const SEM_TABELA = new Set(["PGRST205", "42P01"]);
const SEM_COLUNA = "42703";
const STATUS = new Set<string>(["pendente", "aprovado", "recusado"]);

/** Pedidos (de qualquer status) que `quem` pode decidir, do mais novo ao mais antigo. */
export async function listarPedidos(quem: Quem): Promise<PedidoDeComite[]> {
  const papeis = await papeisDe(quem);
  const todos = ehCoordenacaoGeral(papeis);
  // O admin que não é da coordenação geral só decide os do próprio Comitê de Coordenação.
  const comitesQueGere = quem.souAdmin ? [...new Set([...papeis.coordena, COORDENACAO_GERAL])] : [...papeis.coordena];
  if (!todos && comitesQueGere.length === 0) return [];
  const db = createAdminClient();
  const ler = (colunas: string) => {
    let c = db.from("pedidos_comite").select(colunas).order("id", { ascending: false }).limit(300);
    if (!todos) c = c.in("comite", comitesQueGere);
    return c;
  };
  let resp = await ler("id, telegram_id, comite, habilidades, disponibilidade, status, criado_em");
  // Sem a coluna da data, a tela mostra os pedidos sem "há quanto tempo".
  if (resp.error?.code === SEM_COLUNA) resp = await ler("id, telegram_id, comite, habilidades, disponibilidade, status");
  const { data, error } = resp;
  // Sem a tabela do bot ainda, simplesmente não há pedidos para mostrar.
  if (error) {
    if (error.code && SEM_TABELA.has(error.code)) return [];
    throw error;
  }
  const linhas = (data ?? []) as unknown as Record<string, unknown>[];
  if (!linhas.length) return [];

  const ids = [...new Set(linhas.map((l) => String(l.telegram_id)))];
  const { data: identidades, error: e2 } = await db.from("identidades").select("conta_id, externo_id").eq("provedor", "telegram").in("externo_id", ids);
  if (e2) throw e2;
  const contaDe = new Map((identidades ?? []).map((i) => [String(i.externo_id), i.conta_id as string]));
  const contas = [...new Set(contaDe.values())];

  // Nome é essencial; nível, entrada e comitês são enfeites do painel (se falharem, ficam vazios).
  const [nomes, niveis, membros] = contas.length
    ? await Promise.all([
        db.from("contas").select("id, nome, criado_em").in("id", contas),
        db.from("perfil_xp").select("conta_id, nivel, nivel_nome").in("conta_id", contas),
        db.from("comite_membros").select("conta_id, comite_slug").in("conta_id", contas),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  let nomesLidos = nomes;
  if (nomes.error?.code === SEM_COLUNA) nomesLidos = (await db.from("contas").select("id, nome").in("id", contas)) as unknown as typeof nomes;
  if (nomesLidos.error) throw nomesLidos.error;
  const nomeDe = new Map((nomesLidos.data ?? []).map((c) => [c.id as string, c as { nome?: string | null; criado_em?: string | null }]));
  const nivelDe = new Map((niveis.error ? [] : (niveis.data ?? [])).map((n) => [n.conta_id as string, { numero: Number(n.nivel), nome: (n.nivel_nome as string | null) ?? null }]));
  const jaEm = new Map<string, string[]>();
  for (const m of membros.error ? [] : (membros.data ?? [])) jaEm.set(m.conta_id as string, [...(jaEm.get(m.conta_id as string) ?? []), m.comite_slug as string]);

  return linhas.map((l) => {
    const contaId = contaDe.get(String(l.telegram_id)) ?? null;
    const conta = contaId ? nomeDe.get(contaId) : undefined;
    return {
      id: Number(l.id),
      comite: l.comite as string,
      status: STATUS.has(l.status as string) ? (l.status as StatusDoPedido) : "pendente",
      contaId,
      nome: conta?.nome?.trim() || `Telegram ${l.telegram_id}`,
      habilidades: (l.habilidades as string | null) ?? "",
      disponibilidade: (l.disponibilidade as string | null) ?? "",
      criadoEm: (l.criado_em as string | null | undefined) ?? null,
      nivel: (contaId && nivelDe.get(contaId)) || null,
      desde: conta?.criado_em ?? null,
      jaEm: (contaId && jaEm.get(contaId)) || [],
    };
  });
}

/**
 * Aprova ou recusa. Aprovar: entra em comite_membros, registra o XP comite_entrada (e pede os
 * cards ao bot) e avisa a pessoa no Telegram. Devolve a mensagem de erro, se houver.
 */
export async function decidirPedido(quem: Quem, pedidoId: number, aprovar: boolean, motivo?: string): Promise<{ erro?: string; aviso?: string }> {
  const db = createAdminClient();
  const { data: pedido, error } = await db.from("pedidos_comite").select("id, telegram_id, comite, status").eq("id", pedidoId).maybeSingle();
  if (error) throw error;
  if (!pedido) return { erro: "Pedido não encontrado." };
  if (pedido.status !== "pendente") return { erro: "Esse pedido já foi decidido." };
  const comite = pedido.comite as string;
  const porque = motivo?.trim().slice(0, 300) ?? "";
  if (!aprovar && porque.length < 3) return { erro: "Escreva o motivo da recusa." };
  if (!(await podeGerir(comite, quem))) return { erro: "Só a coordenação do comitê ou a coordenação geral decide este pedido." };

  const { data: ident, error: e2 } = await db.from("identidades").select("conta_id").eq("provedor", "telegram").eq("externo_id", String(pedido.telegram_id)).maybeSingle();
  if (e2) throw e2;
  const contaId = (ident?.conta_id as string | undefined) ?? null;

  if (aprovar) {
    if (!contaId) return { erro: "Essa pessoa ainda não tem conta no portal. Peça para ela entrar no portal pelo Telegram e aprove de novo." };
    const { error: e3 } = await db.from("comite_membros").insert({ comite_slug: comite, conta_id: contaId, papel: "membro" });
    // 23505: já era membro (o pedido fica resolvido do mesmo jeito).
    if (e3 && e3.code !== "23505") {
      if (e3.code === "23503") return { erro: "Esse comitê não existe no portal." };
      throw e3;
    }
  }

  // Só decide se ainda estiver pendente: duas pessoas clicando não duplicam o XP.
  const { data: atualizado, error: e4 } = await db.from("pedidos_comite").update({ status: aprovar ? "aprovado" : "recusado" }).eq("id", pedidoId).eq("status", "pendente").select("id");
  if (e4) throw e4;
  if (!atualizado?.length) return { erro: "Esse pedido já foi decidido." };

  let aviso: string | undefined;
  if (contaId) {
    const nome = (await db.from("comites_org").select("nome").eq("slug", comite).maybeSingle()).data?.nome ?? comite;
    if (aprovar) {
      await premiarEntradaNoComite(contaId, comite);
      // O convite do chat vai uma vez só por aprovação; o bot avisa a pessoa quando ele sai.
      aviso = (await pedirConviteDeComite(contaId, comite)) ?? undefined;
    }
    // Quem não recebeu o convite do bot ainda merece o aviso de que foi aprovada (ou recusada).
    if (!aprovar || aviso) {
      depois(() =>
        avisarNoTelegram([
          {
            conta_id: contaId,
            titulo: aprovar ? `Você entrou no comitê ${nome}!` : `Pedido para o comitê ${nome}`,
            corpo: aprovar ? "A coordenação aprovou seu pedido. Bem-vindo(a)! Você vai receber o convite do chat em breve." : `Seu pedido não foi aprovado desta vez. Motivo: ${porque}`,
            link: "/comunidade/comites",
          },
        ]),
      );
    }
  }
  return aviso ? { aviso } : {};
}
