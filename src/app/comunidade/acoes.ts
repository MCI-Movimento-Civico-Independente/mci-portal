"use server";

import { revalidatePath } from "next/cache";
import { getSessao } from "@/lib/auth/sessao";
import { BUCKET_AVATARES } from "@/lib/avatares";
import { createAdminClient } from "@/lib/supabase/admin";
import { comiteAceitaPedidos } from "@/lib/comunidade/dados";
import { chamarBot, linkDoGrupo, type FalhaDoBot } from "@/lib/comunidade/bot";
import { FORMULARIOS, type AvisoDoXp, type ChaveDoFormulario, type Placar, type Resultado, type Voto } from "@/lib/comunidade/tipos";

// Ações da comunidade: SEMPRE pelo bot. A conta que vai no X-Conta-Id é a da sessão (lida em
// chamarBot); nada vindo do navegador escolhe a conta. O XP e os cards são do bot: o portal não
// chama /api/portal/xp depois destas ações.

type XpDoBot = { ganho: number; nivel: number; subiu_de_nivel?: boolean; novas_conquistas?: { nome: string }[]; limite_atingido?: boolean } | null;

const aviso = (xp: XpDoBot | undefined): AvisoDoXp | null =>
  xp ? { ganho: xp.ganho, nivel: xp.nivel, subiuDeNivel: !!xp.subiu_de_nivel, conquistas: (xp.novas_conquistas ?? []).map((c) => c.nome), limite: !!xp.limite_atingido } : null;

const falha = (f: FalhaDoBot): Resultado<never> => ({
  ok: false,
  erro: f.erro,
  motivo: f.motivo,
  grupoUrl: f.motivo === "fora_do_grupo" ? linkDoGrupo() : null,
});

const SEM_LOGIN: Resultado<never> = { ok: false, erro: "Entre no portal de novo para continuar.", motivo: "login" };
const SLUG = /^[a-z0-9_-]{1,60}$/i;

export async function votarAction(conteudoId: number, voto: Voto): Promise<Resultado<{ placar: Placar; meuVoto: Voto; xp: AvisoDoXp | null }>> {
  if (!Number.isSafeInteger(conteudoId) || conteudoId <= 0 || (voto !== "absurdo" && voto !== "excelente")) return { ok: false, erro: "Voto inválido." };
  if (!(await getSessao())) return SEM_LOGIN;
  const r = await chamarBot<{ placar: Placar; meuVoto: Voto; xp: XpDoBot }>("POST", `/api/radar/${conteudoId}/voto`, { voto });
  if (!r.ok) return falha(r);
  // Sem revalidar a página inteira: o cartão já mostra o placar novo.
  return { ok: true, placar: r.dados.placar, meuVoto: r.dados.meuVoto, xp: aviso(r.dados.xp) };
}

/**
 * Envia um dos formulários. Só os campos que a definição conhece seguem para o bot, cortados no
 * tamanho máximo. A notícia vai pelo Radar; os outros, pelo /api/formulario.
 */
export async function enviarFormularioAction(chave: ChaveDoFormulario, valores: Record<string, string>, extras?: { comite?: string; agendaId?: number }): Promise<Resultado<{ xp: AvisoDoXp | null }>> {
  const def = FORMULARIOS[chave];
  if (!def) return { ok: false, erro: "Formulário desconhecido." };
  if (!(await getSessao())) return SEM_LOGIN;

  const corpo: Record<string, string> = {};
  for (const c of def.campos) {
    const v = String(valores[c.nome] ?? "").trim().slice(0, c.max ?? 2000);
    if (c.obrigatorio && !v) return { ok: false, erro: `Preencha o campo "${c.rotulo.replace(/ \(opcional\)/, "")}".` };
    if (v) corpo[c.nome] = v;
  }
  if (chave === "comite") {
    const slug = extras?.comite ?? "";
    if (!SLUG.test(slug)) return { ok: false, erro: "Escolha um comitê da lista." };
    try {
      if (!(await comiteAceitaPedidos(slug))) return { ok: false, erro: "Este comitê não está aceitando pedidos agora." };
    } catch (erro) {
      console.error("Comunidade: falha ao conferir o comitê:", erro);
      return { ok: false, erro: "Algo deu errado. Tente de novo em alguns minutos." };
    }
    corpo.comite = slug;
  }

  // Evento da agenda: o bot não precisa adivinhar pelo título.
  if (chave === "eventos" && Number.isSafeInteger(extras?.agendaId) && (extras?.agendaId ?? 0) > 0) corpo.agenda_id = String(extras!.agendaId);

  const r =
    chave === "noticia"
      ? await chamarBot<{ xp?: XpDoBot }>("POST", "/api/radar/sugerir", corpo)
      : await chamarBot<{ xp?: XpDoBot }>("POST", "/api/formulario", { tipo: chave, ...corpo });
  // Já inscrita no evento: não é erro, a pessoa só estava de novo no formulário.
  if (!r.ok && chave === "eventos" && r.status === 409 && !r.motivo) {
    revalidatePath("/comunidade", "layout");
    return { ok: true, xp: null };
  }
  if (!r.ok) return falha(r);
  revalidatePath("/comunidade", "layout");
  return { ok: true, xp: aviso(r.dados.xp) };
}

export async function presencaAction(debateId: number): Promise<Resultado<{ jaConfirmado: boolean; xp: AvisoDoXp | null }>> {
  if (!Number.isSafeInteger(debateId) || debateId <= 0) return { ok: false, erro: "Debate não encontrado." };
  if (!(await getSessao())) return SEM_LOGIN;
  const r = await chamarBot<{ ja_confirmado?: boolean; xp?: XpDoBot }>("POST", `/api/debates/${debateId}/presenca`, {});
  if (!r.ok) return falha(r);
  revalidatePath("/comunidade", "layout");
  return { ok: true, jaConfirmado: !!r.dados.ja_confirmado, xp: aviso(r.dados.xp) };
}

export async function salvarRespostaAction(slug: string, resposta: string): Promise<Resultado<{ xp: AvisoDoXp | null }>> {
  if (!SLUG.test(slug)) return { ok: false, erro: "Pergunta não encontrada." };
  const texto = resposta.trim();
  if (!texto) return { ok: false, erro: "Escreva uma resposta." };
  if (!(await getSessao())) return SEM_LOGIN;
  const r = await chamarBot<{ xp?: XpDoBot }>("PUT", `/api/perfil/${slug}`, { resposta: texto.slice(0, 1000) });
  if (!r.ok) return falha(r);
  revalidatePath("/comunidade/perfil");
  return { ok: true, xp: aviso(r.dados.xp) };
}

export async function apagarRespostaAction(slug: string): Promise<Resultado> {
  if (!SLUG.test(slug)) return { ok: false, erro: "Pergunta não encontrada." };
  if (!(await getSessao())) return SEM_LOGIN;
  const r = await chamarBot("DELETE", `/api/perfil/${slug}`);
  if (!r.ok) return falha(r);
  revalidatePath("/comunidade/perfil");
  return { ok: true };
}


// Foto do Telegram. A conta é sempre a da sessão; o caminho a apagar vem do banco, nunca do navegador.

/** Liga ou desliga "Usar minha foto do Telegram". Desligar apaga a foto do bucket e limpa avatar_caminho. */
export async function usarFotoAction(ligar: boolean): Promise<{ ok: boolean; erro?: string }> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: SEM_LOGIN.erro };
  const db = createAdminClient();
  const id = sessao.conta.id;
  try {
    if (ligar) {
      const { error } = await db.from("contas").update({ usar_foto_telegram: true }).eq("id", id);
      if (error) throw error;
    } else {
      const { data, error } = await db.from("contas").select("avatar_caminho").eq("id", id).maybeSingle();
      if (error) throw error;
      const caminho = data?.avatar_caminho as string | null | undefined;
      if (caminho) {
        const apagou = await db.storage.from(BUCKET_AVATARES).remove([caminho]);
        if (apagou.error) throw apagou.error;
      }
      const { error: e2 } = await db.from("contas").update({ usar_foto_telegram: false, avatar_caminho: null }).eq("id", id);
      if (e2) throw e2;
    }
  } catch (erro) {
    console.error("Comunidade: falha ao mudar a foto do Telegram:", erro);
    return { ok: false, erro: "Não deu para salvar. Tente de novo." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export type ResultadoDaFoto = "atualizado" | "igual" | "sem_foto" | "desativado" | "sem_telegram" | "aguarde";

/** Pede ao bot que busque de novo a foto do Telegram desta conta; devolve o resultado dele e a nova foto. */
export async function atualizarFotoAction(): Promise<{ ok: true; resultado: ResultadoDaFoto; avatarUrl: string | null } | { ok: false; erro: string }> {
  if (!(await getSessao())) return { ok: false, erro: SEM_LOGIN.erro };
  const r = await chamarBot<{ resultado?: string; avatar_url?: string | null }>("POST", "/api/portal/avatar", {});
  if (!r.ok) {
    if (r.motivo === "sem_telegram") return { ok: true, resultado: "sem_telegram", avatarUrl: null };
    if (r.status === 429) return { ok: true, resultado: "aguarde", avatarUrl: null };
    return { ok: false, erro: r.erro };
  }
  const valores: ResultadoDaFoto[] = ["atualizado", "igual", "sem_foto", "desativado", "sem_telegram", "aguarde"];
  const resultado = valores.find((v) => v === r.dados.resultado) ?? "atualizado";
  if (resultado === "atualizado" || resultado === "igual") revalidatePath("/", "layout");
  return { ok: true, resultado, avatarUrl: typeof r.dados.avatar_url === "string" ? r.dados.avatar_url : null };
}
