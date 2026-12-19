"use server";

import { getSessao } from "@/lib/auth/sessao";
import { getJogador } from "@/lib/jogos/jogador";
import * as Motor from "@/lib/jogos/stop/motor";
import { aplicarNaSala, criarSala, fotosDosJogadores, salaPorId } from "@/lib/jogos/servidor";

// Ações do Stop. A conta é sempre a da sessão; a folha dos outros só aparece depois da rodada.

type Resposta<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEM_LOGIN = { ok: false as const, erro: "Entre no portal de novo para continuar." };
const JOGO = "stop";

function falhou(erro: unknown): { ok: false; erro: string } {
  if (erro instanceof Motor.ErroDoJogo) return { ok: false, erro: erro.message };
  console.error("Jogos (stop): falha numa ação:", erro);
  return { ok: false, erro: "Algo deu errado. Tente de novo em alguns segundos." };
}

const nomeCurto = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40) || "Membro";

export async function criarSalaStopAction(dados: { nome: string; publica: boolean; config: Motor.Config }): Promise<Resposta<{ codigo: string }>> {
  const sessao = await getSessao();
  if (!sessao) return SEM_LOGIN;
  const nome = String(dados.nome ?? "").trim().slice(0, 60) || `Stop de ${sessao.primeiroNome}`;
  try {
    const estado = Motor.criarEstado(dados.config, { id: sessao.conta.id, nome: nomeCurto(sessao.nome) });
    const sala = await criarSala({ jogo: JOGO, nome, publica: !!dados.publica, anfitriao: sessao.conta.id, estado });
    return { ok: true, codigo: sala.codigo };
  } catch (erro) {
    return falhou(erro);
  }
}

export type JogadaStop =
  | { tipo: "entrar" }
  | { tipo: "sair" }
  | { tipo: "iniciar" }
  | { tipo: "entregar"; respostas: string[] }
  | { tipo: "parar"; respostas: string[] }
  | { tipo: "avancar" }
  | { tipo: "anular"; tema: number; autor: string }
  | { tipo: "pronto"; tema: number }
  | { tipo: "proxima" }
  | { tipo: "adicionarBot" }
  | { tipo: "removerBot"; id: string };

type Saida = Resposta<{ visao: Motor.Visao; versao: number; fotos: Record<string, string> }>;

export async function jogarStopAction(salaId: string, jogada: JogadaStop): Promise<Saida> {
  const jogador = await getJogador();
  if (!jogador) return SEM_LOGIN;
  if (!UUID.test(salaId) || !jogada || typeof jogada !== "object") return { ok: false, erro: "Jogada inválida." };
  const eu = jogador.id;
  const respostas = (v: unknown) => (Array.isArray(v) ? v.slice(0, Motor.MAX_TEMAS).map((x) => (typeof x === "string" ? x.slice(0, Motor.TAMANHO_DA_RESPOSTA) : "")) : []);

  const aplicar = (e: Motor.Estado): Motor.Estado => {
    const agora = Date.now();
    const dentro = e.jogadores.some((j) => j.id === eu && j.ativo);
    if (jogada.tipo !== "entrar" && !dentro) throw new Motor.ErroDoJogo("Você não está nesta sala.");
    switch (jogada.tipo) {
      case "entrar":
        return Motor.entrar(e, { id: eu, nome: jogador.nome });
      case "sair":
        return Motor.sair(e, eu, agora);
      case "iniciar":
        return Motor.iniciar(e, eu, Math.random, agora);
      case "entregar":
        return Motor.entregar(e, eu, respostas(jogada.respostas), agora);
      case "parar":
        return Motor.parar(e, eu, respostas(jogada.respostas), agora);
      case "avancar":
        return Motor.avancar(e, agora);
      case "anular":
        return Motor.anular(e, eu, Number.isSafeInteger(jogada.tema) ? jogada.tema : -1, typeof jogada.autor === "string" ? jogada.autor.slice(0, 60) : "");
      case "pronto":
        return Motor.pronto(e, eu, Number.isSafeInteger(jogada.tema) ? jogada.tema : -1, agora);
      case "proxima":
        return Motor.proximaRodada(e, Math.random, agora);
      case "adicionarBot":
        return Motor.adicionarBot(e, eu);
      case "removerBot":
        return Motor.removerBot(e, eu, typeof jogada.id === "string" ? jogada.id.slice(0, 20) : "", agora);
      default:
        throw new Motor.ErroDoJogo("Jogada desconhecida.");
    }
  };

  try {
    const sala = await aplicarNaSala<Motor.Estado>(salaId, aplicar, JOGO);
    const fotos = await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id));
    return { ok: true, visao: Motor.visaoDe(sala.estado, eu), versao: sala.versao, fotos };
  } catch (erro) {
    return falhou(erro);
  }
}

export async function lerVisaoStopAction(salaId: string): Promise<Resposta<{ visao: Motor.Visao; versao: number; status: string; fotos: Record<string, string> }>> {
  const jogador = await getJogador();
  if (!jogador) return SEM_LOGIN;
  if (!UUID.test(salaId)) return { ok: false, erro: "Sala inválida." };
  try {
    const sala = await salaPorId<Motor.Estado>(salaId);
    if (!sala || sala.jogo !== JOGO) return { ok: false, erro: "Sala não encontrada." };
    const fotos = await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id));
    return { ok: true, visao: Motor.visaoDe(sala.estado, jogador.id), versao: sala.versao, status: sala.status, fotos };
  } catch (erro) {
    return falhou(erro);
  }
}
