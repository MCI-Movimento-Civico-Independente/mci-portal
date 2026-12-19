"use server";

import { getSessao } from "@/lib/auth/sessao";
import { getJogador } from "@/lib/jogos/jogador";
import * as Motor from "@/lib/jogos/jabuti/motor";
import { aplicarNaSala, criarSala, fotosDosJogadores, salaPorId } from "@/lib/jogos/servidor";

// Ações do Emenda Jabuti. A conta é sempre a da sessão; o navegador nunca vê o papel dos outros.

type Resposta<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEM_LOGIN = { ok: false as const, erro: "Entre no portal de novo para continuar." };
const JOGO = "jabuti";

function falhou(erro: unknown): { ok: false; erro: string } {
  if (erro instanceof Motor.ErroDoJogo) return { ok: false, erro: erro.message };
  console.error("Jogos (jabuti): falha numa ação:", erro);
  return { ok: false, erro: "Algo deu errado. Tente de novo em alguns segundos." };
}

const nomeCurto = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40) || "Membro";

export async function criarSalaJabutiAction(dados: { nome: string; maxJogadores: number; publica: boolean }): Promise<Resposta<{ codigo: string }>> {
  const sessao = await getSessao();
  if (!sessao) return SEM_LOGIN;
  const nome = String(dados.nome ?? "").trim().slice(0, 60) || `Sessão de ${sessao.primeiroNome}`;
  const max = Math.round(Number(dados.maxJogadores));
  if (!(max >= Motor.MIN_JOGADORES && max <= Motor.MAX_JOGADORES)) return { ok: false, erro: `Jogadores: de ${Motor.MIN_JOGADORES} a ${Motor.MAX_JOGADORES}.` };
  try {
    const estado = Motor.criarEstado({ maxJogadores: max }, { id: sessao.conta.id, nome: nomeCurto(sessao.nome) });
    const sala = await criarSala({ jogo: JOGO, nome, publica: !!dados.publica, anfitriao: sessao.conta.id, estado });
    return { ok: true, codigo: sala.codigo };
  } catch (erro) {
    return falhou(erro);
  }
}

export type JogadaJabuti =
  | { tipo: "entrar" }
  | { tipo: "sair" }
  | { tipo: "iniciar" }
  | { tipo: "propor"; membros: string[] }
  | { tipo: "votar"; aprovar: boolean }
  | { tipo: "votarProjeto"; aprovar: boolean }
  | { tipo: "proximo" }
  | { tipo: "pularPresidencia" }
  | { tipo: "adicionarBot" }
  | { tipo: "removerBot"; id: string }
  | { tipo: "bots" };

type Saida = Resposta<{ visao: Motor.Visao; versao: number; fotos: Record<string, string> }>;

export async function jogarJabutiAction(salaId: string, jogada: JogadaJabuti): Promise<Saida> {
  const jogador = await getJogador();
  if (!jogador) return SEM_LOGIN;
  if (!UUID.test(salaId) || !jogada || typeof jogada !== "object") return { ok: false, erro: "Jogada inválida." };
  const eu = jogador.id;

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
      case "propor":
        return Motor.propor(e, eu, Array.isArray(jogada.membros) ? jogada.membros.slice(0, 10).filter((m) => typeof m === "string").map((m) => m.slice(0, 60)) : []);
      case "votar":
        return Motor.votar(e, eu, jogada.aprovar === true);
      case "votarProjeto":
        return Motor.votarProjeto(e, eu, jogada.aprovar === true);
      case "proximo":
        return Motor.proximoProjeto(e, eu);
      case "pularPresidencia":
        return Motor.pularPresidencia(e, eu);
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
    const sala = await aplicarNaSala<Motor.Estado>(salaId, aplicar, JOGO);
    const fotos = await fotosDosJogadores(sala.estado.jogadores.filter((j) => j.ativo).map((j) => j.id));
    return { ok: true, visao: Motor.visaoDe(sala.estado, eu), versao: sala.versao, fotos };
  } catch (erro) {
    return falhou(erro);
  }
}

export async function lerVisaoJabutiAction(salaId: string): Promise<Resposta<{ visao: Motor.Visao; versao: number; status: string; fotos: Record<string, string> }>> {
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
