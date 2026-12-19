"use server";

import { getSessao } from "@/lib/auth/sessao";
import { getJogador } from "@/lib/jogos/jogador";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import * as Motor from "@/lib/jogos/plenario/motor";
import { aplicarNaSala, cartasDosPacotes, criarSala, fotosDosJogadores, salaPorId } from "@/lib/jogos/servidor";

// Ações dos jogos. A conta é sempre a da sessão; nada vindo do navegador escolhe quem joga.

export type RespostaDaAcao<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,40}$/;
const SEM_LOGIN = { ok: false as const, erro: "Entre no portal de novo para continuar." };

function falhou(erro: unknown): { ok: false; erro: string } {
  if (erro instanceof Motor.ErroDoJogo) return { ok: false, erro: erro.message };
  console.error("Jogos: falha numa ação:", erro);
  return { ok: false, erro: "Algo deu errado. Tente de novo em alguns segundos." };
}

const nomeCurto = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40) || "Membro";

export type DadosDaNovaSala = {
  jogo: string;
  nome: string;
  pacotes: string[];
  pontosParaVencer: number;
  segundosPorRodada: number | null;
  maxJogadores: number;
  publica: boolean;
};

export async function criarSalaAction(dados: DadosDaNovaSala): Promise<RespostaDaAcao<{ codigo: string }>> {
  const sessao = await getSessao();
  if (!sessao) return SEM_LOGIN;
  if (!jogoPorSlug(dados.jogo) || dados.jogo !== "plenario") return { ok: false, erro: "Jogo desconhecido." };
  const nome = String(dados.nome ?? "").trim().slice(0, 60) || `Sala de ${sessao.primeiroNome}`;
  const pacotes = [...new Set((Array.isArray(dados.pacotes) ? dados.pacotes : []).filter((p) => typeof p === "string" && SLUG.test(p)))].slice(0, 30);
  if (!pacotes.length) return { ok: false, erro: "Escolha pelo menos um pacote de cartas." };
  const pontos = Math.round(Number(dados.pontosParaVencer));
  const segundos = dados.segundosPorRodada == null ? null : Math.round(Number(dados.segundosPorRodada));
  const max = Math.round(Number(dados.maxJogadores));
  if (!(pontos >= 3 && pontos <= 15)) return { ok: false, erro: "Pontos para vencer: de 3 a 15." };
  if (segundos !== null && !(segundos >= 30 && segundos <= 300)) return { ok: false, erro: "Tempo por rodada inválido." };
  if (!(max >= Motor.MIN_JOGADORES && max <= Motor.MAX_JOGADORES)) return { ok: false, erro: `Jogadores: de ${Motor.MIN_JOGADORES} a ${Motor.MAX_JOGADORES}.` };

  try {
    const cartas = await cartasDosPacotes(pacotes);
    const pautas = cartas.filter((c) => c.tipo === "pauta").length;
    const respostas = cartas.length - pautas;
    if (!pautas) return { ok: false, erro: "Os pacotes escolhidos não têm pautas." };
    if (respostas < Motor.MIN_JOGADORES * (Motor.CARTAS_NA_MAO + 2)) return { ok: false, erro: "Poucas cartas de resposta. Escolha mais pacotes." };
    const estado = Motor.criarEstado(
      { pacotes, pontosParaVencer: pontos, segundosPorRodada: segundos, maxJogadores: max },
      { id: sessao.conta.id, nome: nomeCurto(sessao.nome) },
      cartas,
    );
    const sala = await criarSala({ jogo: dados.jogo, nome, publica: !!dados.publica, anfitriao: sessao.conta.id, estado });
    return { ok: true, codigo: sala.codigo };
  } catch (erro) {
    return falhou(erro);
  }
}

export type Jogada =
  | { tipo: "entrar" }
  | { tipo: "sair" }
  | { tipo: "iniciar" }
  | { tipo: "jogar"; cartas: number[] }
  | { tipo: "recolher" }
  | { tipo: "nomear"; nome: string }
  | { tipo: "revelar"; indice: number }
  | { tipo: "escolher"; indice: number }
  | { tipo: "proxima" }
  | { tipo: "avancar" }
  | { tipo: "adicionarBot" }
  | { tipo: "removerBot"; id: string }
  | { tipo: "bots" };

/** Faz uma jogada e devolve a visão nova de quem jogou. */
export async function jogarAction(salaId: string, jogada: Jogada): Promise<RespostaDaAcao<{ visao: Motor.Visao; versao: number; fotos: Record<string, string> }>> {
  const jogador = await getJogador();
  if (!jogador) return SEM_LOGIN;
  if (!UUID.test(salaId) || !jogada || typeof jogada !== "object") return { ok: false, erro: "Jogada inválida." };
  const eu = jogador.id;
  const n = (v: unknown) => (Number.isSafeInteger(v) ? (v as number) : -1);

  const aplicar = (e: Motor.Estado): Motor.Estado => {
    const dentro = e.jogadores.some((j) => j.id === eu && j.ativo);
    if (jogada.tipo !== "entrar" && !dentro) throw new Motor.ErroDoJogo("Você não está nesta sala.");
    switch (jogada.tipo) {
      case "entrar":
        return Motor.entrar(e, { id: eu, nome: jogador.nome });
      case "sair":
        return Motor.sair(e, eu);
      case "iniciar":
        return Motor.iniciar(e, eu);
      case "jogar":
        return Motor.jogar(e, eu, Array.isArray(jogada.cartas) ? jogada.cartas.slice(0, 3).map(n) : []);
      case "recolher":
        return Motor.recolher(e, eu);
      case "nomear":
        return Motor.nomear(e, eu, typeof jogada.nome === "string" ? jogada.nome.slice(0, 200) : "");
      case "revelar":
        return Motor.revelar(e, eu, n(jogada.indice));
      case "escolher":
        return Motor.escolher(e, eu, n(jogada.indice));
      case "proxima":
        return Motor.proximaRodada(e, eu);
      case "avancar":
        return Motor.avancar(e, eu);
      case "adicionarBot":
        return Motor.adicionarBot(e, eu);
      case "removerBot":
        return Motor.removerBot(e, eu, typeof jogada.id === "string" ? jogada.id.slice(0, 20) : "");
      case "bots":
        // Só a tela de quem criou a sala move os bots, para não andarem em dobro.
        if (e.anfitriao !== eu) throw new Motor.ErroDoJogo("Só quem criou a sala move os bots.");
        return Motor.passoDosBots(e);
      default:
        throw new Motor.ErroDoJogo("Jogada desconhecida.");
    }
  };

  try {
    const sala = await aplicarNaSala(salaId, aplicar);
    const fotos = await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id));
    return { ok: true, visao: Motor.visaoDe(sala.estado, eu), versao: sala.versao, fotos };
  } catch (erro) {
    return falhou(erro);
  }
}

/** Visão atual da sala para quem está nela (chamada quando chega o aviso "o estado mudou"). */
export async function lerVisaoAction(salaId: string): Promise<RespostaDaAcao<{ visao: Motor.Visao; versao: number; status: string; fotos: Record<string, string> }>> {
  const jogador = await getJogador();
  if (!jogador) return SEM_LOGIN;
  if (!UUID.test(salaId)) return { ok: false, erro: "Sala inválida." };
  try {
    const sala = await salaPorId(salaId);
    if (!sala || sala.jogo !== "plenario") return { ok: false, erro: "Sala não encontrada." };
    const fotos = await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id));
    return { ok: true, visao: Motor.visaoDe(sala.estado, jogador.id), versao: sala.versao, status: sala.status, fotos };
  } catch (erro) {
    return falhou(erro);
  }
}
