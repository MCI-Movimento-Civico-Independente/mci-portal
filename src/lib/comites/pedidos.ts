import "server-only";
import { depois } from "@/lib/notificacoes/servidor";
import { avisarNoTelegram, pedirConviteDeComite } from "@/lib/notificacoes/telegram";
import { createAdminClient } from "@/lib/supabase/admin";
import { premiarEntradaNoComite } from "@/lib/xp";
import { podeGerir, type Quem } from "./membros";

// Pedidos para entrar num comitê, feitos pela comunidade (o bot grava em pedidos_comite pelo
// Telegram da pessoa). Aqui a coordenação decide: aprovar põe a pessoa em comite_membros.

export type PedidoDeComite = {
  id: number;
  comite: string;
  contaId: string | null;
  nome: string;
  habilidades: string;
  disponibilidade: string;
};

const SEM_TABELA = new Set(["PGRST205", "42P01"]);

/** Pedidos pendentes dos comitês que `quem` pode gerir (admin: todos). */
export async function listarPedidos(quem: Quem, comitesQueGere: string[]): Promise<PedidoDeComite[]> {
  if (!quem.souAdmin && comitesQueGere.length === 0) return [];
  const db = createAdminClient();
  let consulta = db.from("pedidos_comite").select("id, telegram_id, comite, habilidades, disponibilidade").eq("status", "pendente").order("id").limit(200);
  if (!quem.souAdmin) consulta = consulta.in("comite", comitesQueGere);
  const { data, error } = await consulta;
  // Sem a tabela do bot ainda, simplesmente não há pedidos para mostrar.
  if (error) {
    if (error.code && SEM_TABELA.has(error.code)) return [];
    throw error;
  }
  const linhas = data ?? [];
  if (!linhas.length) return [];

  const ids = [...new Set(linhas.map((l) => String(l.telegram_id)))];
  const { data: identidades, error: e2 } = await db.from("identidades").select("conta_id, externo_id").eq("provedor", "telegram").in("externo_id", ids);
  if (e2) throw e2;
  const contaDe = new Map((identidades ?? []).map((i) => [String(i.externo_id), i.conta_id as string]));
  const contas = [...new Set(contaDe.values())];
  const { data: nomes, error: e3 } = contas.length ? await db.from("contas").select("id, nome").in("id", contas) : { data: [], error: null };
  if (e3) throw e3;
  const nomeDe = new Map((nomes ?? []).map((c) => [c.id as string, (c.nome as string | null)?.trim() || "Sem nome"]));

  return linhas.map((l) => {
    const contaId = contaDe.get(String(l.telegram_id)) ?? null;
    return {
      id: Number(l.id),
      comite: l.comite as string,
      contaId,
      nome: (contaId && nomeDe.get(contaId)) || `Telegram ${l.telegram_id}`,
      habilidades: (l.habilidades as string | null) ?? "",
      disponibilidade: (l.disponibilidade as string | null) ?? "",
    };
  });
}

/**
 * Aprova ou recusa. Aprovar: entra em comite_membros, registra o XP comite_entrada (e pede os
 * cards ao bot) e avisa a pessoa no Telegram. Devolve a mensagem de erro, se houver.
 */
export async function decidirPedido(quem: Quem, pedidoId: number, aprovar: boolean): Promise<{ erro?: string; aviso?: string }> {
  const db = createAdminClient();
  const { data: pedido, error } = await db.from("pedidos_comite").select("id, telegram_id, comite, status").eq("id", pedidoId).maybeSingle();
  if (error) throw error;
  if (!pedido) return { erro: "Pedido não encontrado." };
  if (pedido.status !== "pendente") return { erro: "Esse pedido já foi decidido." };
  const comite = pedido.comite as string;
  if (!(await podeGerir(comite, quem))) return { erro: "Só a coordenação do comitê ou um admin decide este pedido." };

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
            corpo: aprovar ? "A coordenação aprovou seu pedido. Bem-vindo(a)! Você vai receber o convite do chat em breve." : "Seu pedido não foi aprovado desta vez.",
            link: "/comunidade/comites",
          },
        ]),
      );
    }
  }
  return aviso ? { aviso } : {};
}
