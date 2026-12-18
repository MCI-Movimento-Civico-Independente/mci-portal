import "server-only";
import { randomInt } from "node:crypto";
import { urlDoAvatar } from "@/lib/avatares";
import { createAdminClient } from "@/lib/supabase/admin";
import { CANAL_SALAS, canalDaSala, jogoPorSlug } from "./catalogo";
import { ehBot, ErroDoJogo, type CartaDoBanco, type Estado } from "./plenario/motor";

/** O que o servidor precisa saber do estado de qualquer jogo. */
export type EstadoBase = { fase: string; anfitriao: string; jogadores: { id: string; ativo: boolean }[]; config: { maxJogadores: number } };

// Leituras e escritas dos jogos, só no servidor. Quem chama passa a conta da SESSÃO.

const db = () => createAdminClient();

export type Pacote = { slug: string; nome: string; descricao: string | null; pautas: number; respostas: number };

export type SalaResumo = {
  id: string;
  jogo: string;
  codigo: string;
  nome: string;
  status: "saguao" | "jogando" | "encerrada";
  jogadores: number;
  maxJogadores: number;
  anfitriao: string;
  souJogador: boolean;
  atualizadaEm: string;
};

export type Sala<E extends EstadoBase = Estado> = {
  id: string;
  jogo: string;
  codigo: string;
  nome: string;
  status: "saguao" | "jogando" | "encerrada";
  publica: boolean;
  estado: E;
  versao: number;
};

/** Sala sem movimento há mais tempo que isto some da lista. */
const SALA_PARADA_MS = 2 * 60 * 60 * 1000;

export async function listarPacotes(jogo: string): Promise<Pacote[]> {
  const [pacotes, cartas] = await Promise.all([
    db().from("cartas_pacotes").select("slug, nome, descricao").eq("jogo", jogo).eq("ativo", true).order("ordem"),
    db().from("cartas").select("pacote, tipo").eq("ativa", true).limit(10000),
  ]);
  if (pacotes.error) throw pacotes.error;
  if (cartas.error) throw cartas.error;
  const conta = new Map<string, { pautas: number; respostas: number }>();
  for (const c of cartas.data ?? []) {
    const n = conta.get(c.pacote as string) ?? { pautas: 0, respostas: 0 };
    if (c.tipo === "pauta") n.pautas++;
    else n.respostas++;
    conta.set(c.pacote as string, n);
  }
  return (pacotes.data ?? []).map((p) => ({
    slug: p.slug as string,
    nome: p.nome as string,
    descricao: (p.descricao as string | null) ?? null,
    ...(conta.get(p.slug as string) ?? { pautas: 0, respostas: 0 }),
  }));
}

export async function cartasDosPacotes(pacotes: string[]): Promise<CartaDoBanco[]> {
  const { data, error } = await db().from("cartas").select("id, tipo, texto, lacunas").in("pacote", pacotes).eq("ativa", true).limit(10000);
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: Number(c.id), tipo: c.tipo as "pauta" | "resposta", texto: c.texto as string, lacunas: Number(c.lacunas) || 0 }));
}

/** Salas abertas (públicas, ou em que eu jogo), da mais movimentada para a menos. */
export async function listarSalas(contaId: string, jogo?: string): Promise<SalaResumo[]> {
  const desde = new Date(Date.now() - SALA_PARADA_MS).toISOString();
  let q = db()
    .from("jogo_salas")
    .select("id, jogo, codigo, nome, status, publica, jogadores_n, max_jogadores, atualizada_em, contas!jogo_salas_anfitriao_fkey(nome)")
    .neq("status", "encerrada")
    .gt("jogadores_n", 0)
    .gte("atualizada_em", desde)
    .order("atualizada_em", { ascending: false })
    .limit(60);
  if (jogo) q = q.eq("jogo", jogo);
  const [salas, minhas] = await Promise.all([q, db().from("jogo_sala_jogadores").select("sala_id").eq("conta_id", contaId).is("saiu_em", null)]);
  if (salas.error) throw salas.error;
  if (minhas.error) throw minhas.error;
  const souJogador = new Set((minhas.data ?? []).map((m) => m.sala_id as string));
  return (salas.data ?? [])
    .filter((s) => s.publica || souJogador.has(s.id as string))
    .map((s) => {
      const dono = s.contas as unknown as { nome: string | null } | { nome: string | null }[] | null;
      const nome = Array.isArray(dono) ? dono[0]?.nome : dono?.nome;
      return {
        id: s.id as string,
        jogo: s.jogo as string,
        codigo: s.codigo as string,
        nome: s.nome as string,
        status: s.status as SalaResumo["status"],
        jogadores: Number(s.jogadores_n),
        maxJogadores: Number(s.max_jogadores),
        anfitriao: (nome ?? "Membro").split(/\s+/)[0],
        souJogador: souJogador.has(s.id as string),
        atualizadaEm: s.atualizada_em as string,
      };
    });
}

export async function salaPorCodigo<E extends EstadoBase = Estado>(codigo: string): Promise<Sala<E> | null> {
  const { data, error } = await db().from("jogo_salas").select("id, jogo, codigo, nome, status, publica, estado, versao").eq("codigo", codigo).maybeSingle();
  if (error) throw error;
  return data ? (data as unknown as Sala<E>) : null;
}

export async function salaPorId<E extends EstadoBase = Estado>(id: string): Promise<Sala<E> | null> {
  const { data, error } = await db().from("jogo_salas").select("id, jogo, codigo, nome, status, publica, estado, versao").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? (data as unknown as Sala<E>) : null;
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const novoCodigo = () => Array.from({ length: 5 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

const statusDe = (e: EstadoBase): Sala["status"] => (e.jogadores.some((j) => j.ativo) ? (e.fase === "saguao" || e.fase === "fim" ? "saguao" : "jogando") : "encerrada");

export async function criarSala(dados: { jogo: string; nome: string; publica: boolean; anfitriao: string; estado: EstadoBase }): Promise<Sala<EstadoBase>> {
  if (!jogoPorSlug(dados.jogo)) throw new ErroDoJogo("Jogo desconhecido.");
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const { data, error } = await db()
      .from("jogo_salas")
      .insert({
        jogo: dados.jogo,
        codigo: novoCodigo(),
        nome: dados.nome,
        publica: dados.publica,
        anfitriao: dados.anfitriao,
        max_jogadores: dados.estado.config.maxJogadores,
        jogadores_n: 1,
        estado: dados.estado,
      })
      .select("id, jogo, codigo, nome, status, publica, estado, versao")
      .single();
    if (error?.code === "23505") continue; // código repetido: sorteia outro
    if (error) throw error;
    const sala = data as unknown as Sala<EstadoBase>;
    await sincronizarJogadores(sala.id, dados.estado);
    await avisarLista();
    return sala;
  }
  throw new Error("Não foi possível gerar o código da sala.");
}

/** Mantém a tabela de jogadores (usada pelas policies do Realtime) igual ao estado. */
async function sincronizarJogadores(salaId: string, e: EstadoBase) {
  const agora = new Date().toISOString();
  // Bots não têm conta: ficam só no estado da partida.
  const pessoas = e.jogadores.filter((j) => !ehBot(j.id));
  const ativos = pessoas.filter((j) => j.ativo).map((j) => j.id);
  const saidos = pessoas.filter((j) => !j.ativo).map((j) => j.id);
  if (ativos.length) {
    const { error } = await db()
      .from("jogo_sala_jogadores")
      .upsert(ativos.map((conta_id) => ({ sala_id: salaId, conta_id, saiu_em: null })), { onConflict: "sala_id,conta_id" });
    if (error) throw error;
  }
  if (saidos.length) {
    const { error } = await db().from("jogo_sala_jogadores").update({ saiu_em: agora }).eq("sala_id", salaId).in("conta_id", saidos).is("saiu_em", null);
    if (error) throw error;
  }
}

/**
 * Aplica uma jogada com controle de versão: lê, calcula, grava só se ninguém gravou antes.
 * Se outra jogada chegou primeiro, tenta de novo com o estado novo.
 */
export async function aplicarNaSala<E extends EstadoBase = Estado>(salaId: string, jogada: (e: E) => E, jogo = "plenario"): Promise<Sala<E>> {
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const sala = await salaPorId<E>(salaId);
    if (!sala || sala.jogo !== jogo) throw new ErroDoJogo("Sala não encontrada.");
    if (sala.status === "encerrada") throw new ErroDoJogo("Esta sala já foi encerrada.");
    const antes = JSON.stringify(sala.estado);
    const novo = jogada(sala.estado);
    if (JSON.stringify(novo) === antes) return sala;
    const status = statusDe(novo);
    const jogadoresN = novo.jogadores.filter((j) => j.ativo).length;
    const { data, error } = await db()
      .from("jogo_salas")
      .update({ estado: novo, versao: sala.versao + 1, status, jogadores_n: jogadoresN, anfitriao: novo.anfitriao, atualizada_em: new Date().toISOString() })
      .eq("id", salaId)
      .eq("versao", sala.versao)
      .select("id, jogo, codigo, nome, status, publica, estado, versao")
      .maybeSingle();
    if (error) throw error;
    if (!data) continue; // outra jogada gravou antes
    const salva = data as unknown as Sala<E>;
    const mudouGente = JSON.stringify(novo.jogadores.map((j) => [j.id, j.ativo])) !== JSON.stringify(sala.estado.jogadores.map((j) => [j.id, j.ativo]));
    if (mudouGente) await sincronizarJogadores(salaId, novo);
    await Promise.all([avisarSala(salaId, salva.versao), mudouGente || status !== sala.status ? avisarLista() : null]);
    return salva;
  }
  throw new ErroDoJogo("Muita gente jogando ao mesmo tempo. Tente de novo.");
}

// ---------- Avisos ao vivo ----------

async function transmitir(topico: string, evento: string, payload: Record<string, unknown>) {
  const cliente = db();
  const canal = cliente.channel(topico, { config: { private: true } });
  try {
    const r = await canal.httpSend(evento, payload);
    if (!r.success) console.error(`Jogos: falha ao avisar ${topico}:`, r.error);
  } catch (erro) {
    // O aviso ao vivo é só conveniência: a jogada já está gravada e a mesa se recupera ao recarregar.
    console.error(`Jogos: falha ao avisar ${topico}:`, erro);
  } finally {
    await cliente.removeChannel(canal);
  }
}

export const avisarSala = (salaId: string, versao: number) => transmitir(canalDaSala(salaId), "estado", { versao });
export const avisarLista = () => transmitir(CANAL_SALAS, "salas", { em: Date.now() });

/** Fotos de perfil dos jogadores (id → endereço). Falhou: ninguém tem foto, a mesa mostra as iniciais. */
export async function fotosDosJogadores(ids: string[]): Promise<Record<string, string>> {
  const contas = ids.filter((id) => !ehBot(id));
  if (!contas.length) return {};
  const { data, error } = await db().from("contas").select("id, avatar_caminho").in("id", contas.slice(0, 20));
  if (error) {
    if (error.code !== "42703") console.error("Jogos: falha ao ler as fotos:", error);
    return {};
  }
  const saida: Record<string, string> = {};
  for (const c of data ?? []) {
    const url = urlDoAvatar(c.avatar_caminho as string | null);
    if (url) saida[c.id as string] = url;
  }
  return saida;
}
