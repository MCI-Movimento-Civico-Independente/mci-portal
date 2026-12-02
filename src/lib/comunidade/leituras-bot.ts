import "server-only";
import { cache } from "react";
import { chamarBot, type RespostaDoBot } from "./bot";

export type Pendencia = { chave: string; titulo: string; detalhe: string; xp: number; feito: boolean; acao: string };

export type EnvioDaPessoa = {
  chave: string;
  tipo: string;
  titulo: string;
  criado_em: string | null;
  status: "pendente" | "aprovado" | "recusado" | "corrigido" | string;
  motivo_recusa: string | null;
};

/** "Para hoje": as pendências do dia, como o bot calcula (voto, praça, perfil, presença). */
export type InicioDoBot = {
  pendencias: Pendencia[];
  telegram_vinculado: boolean;
  perfil?: { falta: number | null; proximo_nome: string | null };
};

// Memoizada por requisição: o bloco de boas-vindas e "Para hoje" usam a mesma resposta.
export const lerPendencias = cache(async (): Promise<RespostaDoBot<InicioDoBot>> => chamarBot("GET", "/api/inicio"));

export const lerMeusEnvios = async (): Promise<RespostaDoBot<{ envios: EnvioDaPessoa[] }>> => chamarBot("GET", "/api/meus-envios");

export const ROTULO_DO_ENVIO: Record<string, string> = {
  radar: "Notícia",
  propor: "Debate",
  pauta: "Pauta",
  fiscalizar: "Fiscalização",
  eventos: "Evento",
  comite: "Comitê",
};

export const ROTULO_DO_STATUS: Record<string, string> = {
  pendente: "Em análise",
  aprovado: "Aprovado",
  recusado: "Recusado",
  corrigido: "Corrigido",
};

export type PerguntaDoPerfil = { slug: string; texto: string; resposta: string | null };

/** "Sobre você": as perguntas e as respostas da pessoa (o bot guarda pelo Telegram dela). */
export const lerSobreVoce = async (): Promise<RespostaDoBot<{ perguntas?: PerguntaDoPerfil[] }>> => chamarBot("GET", "/api/perfil");
