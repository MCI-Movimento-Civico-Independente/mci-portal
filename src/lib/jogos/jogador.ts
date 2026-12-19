import "server-only";
import { cache } from "react";
import { getSessao } from "@/lib/auth/sessao";
import { createClient } from "@/lib/supabase/server";

// Quem está jogando: um membro (conta do portal) ou um convidado (login anônimo do Supabase,
// criado na tela de entrada da sala). O convidado não tem conta: o id dele é o do login anônimo
// e o nome é o que ele digitou. Convidado só entra em salas pelo link; não cria sala.

export type Jogador = { id: string; nome: string; primeiroNome: string; convidado: boolean };

export const MAX_NOME_CONVIDADO = 24;

/** Limpa o nome digitado pelo convidado: sem caracteres de controle, espaços e tamanho sob controle. */
export function limparNomeDeConvidado(bruto: unknown): string {
  if (typeof bruto !== "string") return "";
  return bruto
    .replace(/[\u0000-\u001f\u007f-\u009f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NOME_CONVIDADO);
}

const nomeCurto = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40) || "Membro";

export const getJogador = cache(async (): Promise<Jogador | null> => {
  const sessao = await getSessao();
  if (sessao) return { id: sessao.conta.id, nome: nomeCurto(sessao.nome), primeiroNome: sessao.primeiroNome, convidado: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.is_anonymous) return null;
  const nome = limparNomeDeConvidado(user.user_metadata?.nome) || "Convidado";
  return { id: user.id, nome, primeiroNome: nome.split(" ")[0] || nome, convidado: true };
});
