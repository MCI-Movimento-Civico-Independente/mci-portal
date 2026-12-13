"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessao } from "@/lib/auth/sessao";
import {
  adicionarMembro,
  buscarContas,
  buscarPessoas,
  mudarPapelNoComite,
  papeisDe,
  podeGerir,
  removerMembro,
  type PapelNoComite,
  type PessoaDaLista,
  type Quem,
  type Situacao,
} from "@/lib/comites/membros";
import { decidirPedido } from "@/lib/comites/pedidos";
import { podeConfigurarPedidos } from "@/lib/comites/regras";
import { createAdminClient } from "@/lib/supabase/admin";
import { comitesBasicos } from "@/lib/organizacao";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHOU = "Algo deu errado. Tente de novo em alguns minutos.";

async function exigirOrg(): Promise<Quem> {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/membros");
  if (!sessao.podeOrg) redirect("/comunidade");
  return { contaId: sessao.conta.id, souAdmin: sessao.souAdmin };
}

const comiteExiste = async (slug: string) => (await comitesBasicos()).some((c) => c.slug === slug);
const ehPapel = (p: string): p is PapelNoComite => p === "coordenador" || p === "membro";

async function mudar(comite: string, contaId: string, fazer: () => Promise<{ erro?: string }>) {
  try {
    if (!UUID.test(contaId) || !(await comiteExiste(comite))) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
    const r = await fazer();
    if (!r.erro) revalidatePath("/org", "layout");
    return r;
  } catch (erro) {
    console.error("Falha ao mudar os membros do comitê:", erro);
    return { erro: FALHOU };
  }
}

/** Busca de contas para adicionar: só para quem pode mexer no comitê. */
export async function buscarContasAction(comite: string, busca: string): Promise<{ contas?: Situacao[]; erro?: string }> {
  const quem = await exigirOrg();
  try {
    if (typeof busca !== "string" || !(await comiteExiste(comite)) || !(await podeGerir(comite, quem))) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
    return { contas: await buscarContas(comite, busca) };
  } catch (erro) {
    console.error("Falha ao buscar contas:", erro);
    return { erro: FALHOU };
  }
}

export async function adicionarMembroAction(comite: string, contaId: string, papel: string) {
  const quem = await exigirOrg();
  if (!ehPapel(papel)) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  return mudar(comite, contaId, () => adicionarMembro(quem, comite, contaId, papel));
}

export async function removerMembroAction(comite: string, contaId: string) {
  const quem = await exigirOrg();
  return mudar(comite, contaId, () => removerMembro(quem, comite, contaId));
}

export async function mudarPapelNoComiteAction(comite: string, contaId: string, papel: string) {
  const quem = await exigirOrg();
  if (!ehPapel(papel)) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  return mudar(comite, contaId, () => mudarPapelNoComite(quem, comite, contaId, papel));
}

/** Aprova ou recusa o pedido de alguém da comunidade para entrar num comitê. */
export async function decidirPedidoAction(pedidoId: number, aprovar: boolean, motivo?: string): Promise<{ erro?: string; aviso?: string }> {
  const quem = await exigirOrg();
  if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  try {
    const r = await decidirPedido(quem, pedidoId, aprovar === true, typeof motivo === "string" ? motivo : undefined);
    if (!r.erro) revalidatePath("/org", "layout");
    return r;
  } catch (erro) {
    console.error("Falha ao decidir o pedido de comitê:", erro);
    return { erro: FALHOU };
  }
}

/** Liga ou desliga os pedidos da comunidade para um comitê. */
export async function aceitarPedidosAction(comite: string, ativo: boolean): Promise<{ erro?: string }> {
  const quem = await exigirOrg();
  try {
    if (!podeConfigurarPedidos(await papeisDe(quem))) return { erro: "Só a coordenação geral ou um admin liga ou desliga os pedidos." };
    if (typeof ativo !== "boolean" || !(await comiteExiste(comite))) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
    const { error } = await createAdminClient().from("comites_org").update({ ativo }).eq("slug", comite);
    if (error) throw error;
    revalidatePath("/org", "layout");
    revalidatePath("/comunidade", "layout");
    return {};
  } catch (erro) {
    console.error("Falha ao mudar se o comitê aceita pedidos:", erro);
    return { erro: FALHOU };
  }
}

/** Busca de pessoas pelo nome, para a lateral da página de membros. */
export async function buscarPessoasAction(busca: string): Promise<{ pessoas?: PessoaDaLista[]; erro?: string }> {
  await exigirOrg();
  try {
    if (typeof busca !== "string") return { erro: "Não deu para entender o pedido." };
    return { pessoas: await buscarPessoas(busca) };
  } catch (erro) {
    console.error("Falha ao buscar pessoas:", erro);
    return { erro: FALHOU };
  }
}
