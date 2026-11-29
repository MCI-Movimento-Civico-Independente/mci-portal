import "server-only";
import { somarDias, type ItemReuniao } from "@/lib/calendario";
import { situacaoDasContas, vinculos } from "@/lib/comites/membros";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarConvidados } from "./avisos";
import {
  fimDe,
  instante,
  ORIGEM_AVULSA,
  partesEmBrasilia,
  podeAlterar,
  type Convidavel,
  type Convite,
  type DadosReuniao,
  type Resposta,
  type ReuniaoView,
} from "./tipos";

// Quem chama já conferiu a sessão e o papel na organização. Qualquer pessoa da organização
// agenda e vê; alterar e cancelar é de quem criou ou de um admin.

const COLUNAS = "id, titulo, pauta, inicio_em, duracao_min, local, link, criado_por, remarcada_em, cancelada_em, motivo_cancelamento";

type Linha = {
  id: string;
  titulo: string;
  pauta: string;
  inicio_em: string;
  duracao_min: number;
  local: string | null;
  link: string | null;
  criado_por: string | null;
  remarcada_em: string | null;
  cancelada_em: string | null;
  motivo_cancelamento: string | null;
};

type LinhaConvidado = { reuniao_id: string; conta_id: string; origem: string; resposta: Resposta; respondido_por: "portal" | "telegram" | null };

export type Quem = { contaId: string; souAdmin: boolean };
export type Resultado = { id: string; erro?: undefined } | { erro: string };

async function linha(id: string): Promise<Linha | null> {
  const { data, error } = await createAdminClient().from("reunioes").select(COLUNAS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as Linha | null;
}

async function convidadosDe(ids: string[]): Promise<LinhaConvidado[]> {
  if (!ids.length) return [];
  const { data, error } = await createAdminClient()
    .from("reuniao_convidados")
    .select("reuniao_id, conta_id, origem, resposta, respondido_por")
    .in("reuniao_id", ids)
    .limit(10_000);
  if (error) throw error;
  return (data ?? []) as LinhaConvidado[];
}

/** Pessoas com acesso à organização e membros de comitês, por nome. */
export async function pessoasConvidaveis(): Promise<Convidavel[]> {
  const [org, membros] = await Promise.all([
    createAdminClient().from("contas").select("id").in("papel", ["organizacao", "admin"]),
    vinculos(),
  ]);
  if (org.error) throw org.error;
  const ids = [...new Set([...(org.data ?? []).map((c) => c.id as string), ...membros.map((m) => m.contaId)])];
  const pessoas = await situacaoDasContas(ids);
  return [...pessoas.values()]
    .map((p) => ({ ...p, comites: membros.filter((m) => m.contaId === p.id).map((m) => m.comite) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function reuniaoPorId(id: string): Promise<ReuniaoView | null> {
  const r = await linha(id);
  if (!r) return null;
  const convidados = await convidadosDe([id]);
  const pessoas = await situacaoDasContas([...new Set([...convidados.map((c) => c.conta_id), ...(r.criado_por ? [r.criado_por] : [])])]);
  return {
    id: r.id,
    titulo: r.titulo,
    pauta: r.pauta,
    inicioEm: r.inicio_em,
    duracao: r.duracao_min,
    local: r.local,
    link: r.link,
    criadoPor: r.criado_por,
    criadorNome: r.criado_por ? (pessoas.get(r.criado_por)?.nome ?? null) : null,
    remarcadaEm: r.remarcada_em,
    canceladaEm: r.cancelada_em,
    motivo: r.motivo_cancelamento,
    encerrada: fimDe(r.inicio_em, r.duracao_min) <= Date.now(),
    convidados: convidados
      .map((c) => {
        const p = pessoas.get(c.conta_id);
        return {
          contaId: c.conta_id,
          nome: p?.nome ?? "Sem nome",
          origem: c.origem,
          resposta: c.resposta,
          respondidoPor: c.respondido_por,
          acesso: p?.acesso ?? false,
          telegram: p?.telegram ?? false,
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

/**
 * Reuniões entre os dias `de` e `ate`, para o calendário. `comite` mantém as que convidaram
 * aquele comitê; `soDe`, as que a pessoa criou ou para as quais foi convidada. Falha não derruba.
 */
export async function listarReunioes(
  de: string,
  ate: string,
  contaId: string,
  { comite, soMinhas = false }: { comite?: string; soMinhas?: boolean } = {},
): Promise<ItemReuniao[]> {
  try {
    const { data, error } = await createAdminClient()
      .from("reunioes")
      .select(COLUNAS)
      .gte("inicio_em", `${de}T00:00:00-03:00`)
      .lt("inicio_em", `${somarDias(ate, 1)}T00:00:00-03:00`)
      .order("inicio_em")
      .limit(300);
    if (error) throw error;
    const linhas = (data ?? []) as unknown as Linha[];
    const convidados = await convidadosDe(linhas.map((r) => r.id));
    return linhas.flatMap((r): ItemReuniao[] => {
      const lista = convidados.filter((c) => c.reuniao_id === r.id);
      const minha = lista.find((c) => c.conta_id === contaId)?.resposta ?? null;
      if (comite && !lista.some((c) => c.origem === comite)) return [];
      if (soMinhas && !minha && r.criado_por !== contaId) return [];
      const { data: dia, hora } = partesEmBrasilia(r.inicio_em);
      const fim = fimDe(r.inicio_em, r.duracao_min);
      return [
        {
          tipo: "reuniao",
          id: r.id,
          titulo: r.titulo,
          de: dia,
          ate: dia,
          hora,
          fim: partesEmBrasilia(new Date(fim).toISOString()).hora,
          local: r.local,
          cancelada: !!r.cancelada_em,
          encerrada: fim < Date.now(),
          minha,
          confirmados: lista.filter((c) => c.resposta === "vou").length,
          convidados: lista.length,
        },
      ];
    });
  } catch (erro) {
    console.error("Falha ao ler as reuniões:", erro);
    return [];
  }
}

/**
 * Confere os convidados. Quem organiza sempre entra. Quem já estava continua como estava; gente
 * nova precisa ser da organização ou de um comitê, e só guarda o comitê de origem se for membro.
 */
async function conferirConvidados(pedidos: Convite[], antes: Map<string, string>, organizador: string | null): Promise<Convite[] | null> {
  const pessoas = new Map((await pessoasConvidaveis()).map((p) => [p.id, p]));
  const saida: Convite[] = [];
  const falta = organizador && !pedidos.some((c) => c.contaId === organizador);
  for (const c of falta ? [{ contaId: organizador, origem: ORIGEM_AVULSA }, ...pedidos] : pedidos) {
    const ficava = antes.get(c.contaId);
    if (ficava !== undefined) {
      saida.push({ contaId: c.contaId, origem: ficava });
      continue;
    }
    const p = pessoas.get(c.contaId);
    if (!p && c.contaId !== organizador) return null;
    saida.push({ contaId: c.contaId, origem: p?.comites.includes(c.origem) ? c.origem : ORIGEM_AVULSA });
  }
  return saida;
}

const CONVIDADO_INVALIDO = "Um dos convidados não está mais na organização nem em um comitê. Revise a lista.";
const NO_PASSADO = "Escolha uma data e um horário que ainda não passaram.";

const campos = (d: DadosReuniao) => ({
  titulo: d.titulo,
  pauta: d.pauta,
  duracao_min: d.duracao,
  local: d.local || null,
  link: d.link || null,
});

/** Quem organiza já entra com "vou"; os outros, sem resposta. */
const linhasDeConvidados = (reuniaoId: string, lista: Convite[], organizador: string | null, quando: string) =>
  lista.map((c) => {
    const organiza = c.contaId === organizador;
    return {
      reuniao_id: reuniaoId,
      conta_id: c.contaId,
      origem: c.origem,
      resposta: organiza ? "vou" : "pendente",
      respondido_em: organiza ? quando : null,
      respondido_por: organiza ? "portal" : null,
    };
  });

export async function criarReuniao(autor: Quem, d: DadosReuniao, agora = Date.now()): Promise<Resultado> {
  const inicio = instante(d.data, d.hora);
  if (Date.parse(inicio) <= agora) return { erro: NO_PASSADO };
  const convidados = await conferirConvidados(d.convidados, new Map(), autor.contaId);
  if (!convidados) return { erro: CONVIDADO_INVALIDO };

  const db = createAdminClient();
  const { data, error } = await db
    .from("reunioes")
    .insert({ ...campos(d), inicio_em: inicio, criado_por: autor.contaId })
    .select("id")
    .single();
  if (error) throw error;
  const id = data.id as string;
  const carimbo = new Date(agora).toISOString();
  const { error: erroConvidados } = await db.from("reuniao_convidados").insert(linhasDeConvidados(id, convidados, autor.contaId, carimbo));
  if (erroConvidados) {
    // Sem convidados a reunião não faz sentido: desfaz.
    await db.from("reunioes").delete().eq("id", id);
    throw erroConvidados;
  }
  const r = { id, titulo: d.titulo, inicioEm: inicio, duracao: d.duracao, local: d.local || null, link: d.link || null, pauta: d.pauta };
  // Quem organiza não recebe convite: é quem está agendando.
  await avisarConvidados("convite", r, convidados.filter((c) => c.contaId !== autor.contaId), autor.contaId, carimbo);
  return { id };
}

/** Reunião que ainda pode ser mudada por essa pessoa. */
async function paraAlterar(quem: Quem, id: string, agora: number): Promise<{ r: Linha } | { erro: string }> {
  const r = await linha(id);
  if (!r) return { erro: "Reunião não encontrada." };
  if (!podeAlterar({ criadoPor: r.criado_por }, quem)) return { erro: "Só quem criou a reunião ou um admin pode mudá-la." };
  if (r.cancelada_em) return { erro: "Esta reunião foi cancelada." };
  if (fimDe(r.inicio_em, r.duracao_min) <= agora) return { erro: "Esta reunião já aconteceu." };
  return { r };
}

export async function editarReuniao(quem: Quem, id: string, d: DadosReuniao, agora = Date.now()): Promise<Resultado> {
  const achada = await paraAlterar(quem, id, agora);
  if ("erro" in achada) return achada;
  const { r } = achada;
  const inicio = instante(d.data, d.hora);
  // Compara o instante, não o texto: o banco devolve em outro formato.
  const remarcou = Date.parse(inicio) !== Date.parse(r.inicio_em);
  if (remarcou && Date.parse(inicio) <= agora) return { erro: NO_PASSADO };

  const antes = await convidadosDe([id]);
  const organizador = r.criado_por;
  const convidados = await conferirConvidados(d.convidados, new Map(antes.map((c) => [c.conta_id, c.origem])), organizador);
  if (!convidados) return { erro: CONVIDADO_INVALIDO };

  const db = createAdminClient();
  const carimbo = new Date(agora).toISOString();
  const { data: mudou, error } = await db
    .from("reunioes")
    .update({ ...campos(d), atualizado_em: carimbo, ...(remarcou ? { inicio_em: inicio, remarcada_em: carimbo } : {}) })
    .eq("id", id)
    .is("cancelada_em", null)
    .select("id");
  if (error) throw error;
  if (!mudou?.length) return { erro: "Esta reunião foi cancelada." };

  // Ao mudar inicio_em, o próprio banco volta as respostas para "pendente" (a de quem organiza,
  // para "vou"), na mesma transação (gatilho reunioes_remarcada).
  const estava = new Set(antes.map((c) => c.conta_id));
  const fica = new Set(convidados.map((c) => c.contaId));
  const entram = convidados.filter((c) => !estava.has(c.contaId));
  const saem = antes.filter((c) => !fica.has(c.conta_id)).map((c) => ({ contaId: c.conta_id }));
  if (saem.length) {
    const { error: erroSair } = await db.from("reuniao_convidados").delete().eq("reuniao_id", id).in("conta_id", saem.map((c) => c.contaId));
    if (erroSair) throw erroSair;
  }
  if (entram.length) {
    const { error: erroEntrar } = await db.from("reuniao_convidados").insert(linhasDeConvidados(id, entram, organizador, carimbo));
    if (erroEntrar) throw erroEntrar;
  }

  const nova = { id, titulo: d.titulo, inicioEm: inicio, duracao: d.duracao, local: d.local || null, link: d.link || null, pauta: d.pauta };
  const continuam = convidados.filter((c) => estava.has(c.contaId));
  // Mudança de título ou pauta não incomoda ninguém.
  const mudouOnde = nova.local !== r.local || nova.link !== r.link || nova.duracao !== r.duracao_min;
  await avisarConvidados("convite", nova, entram.filter((c) => c.contaId !== organizador), quem.contaId, carimbo);
  await avisarConvidados("retirado", nova, saem, quem.contaId, carimbo);
  if (remarcou) {
    // Todos respondem de novo, menos quem organiza. Um admin convidado que remarca também
    // recebe os botões, porque o convite antigo dele deixa de valer.
    const comBotoes = convidados.filter((c) => c.contaId !== organizador && (estava.has(c.contaId) || c.contaId === quem.contaId));
    await avisarConvidados("remarcada", nova, comBotoes, quem.contaId, carimbo);
    // Se outra pessoa remarcou, quem organiza fica sabendo, sem botões.
    const avisarOrganizador = convidados.filter((c) => c.contaId === organizador);
    await avisarConvidados("remarcada-organizador", nova, avisarOrganizador, quem.contaId, carimbo);
  } else if (mudouOnde) await avisarConvidados("alterada", nova, continuam, quem.contaId, carimbo);
  return { id };
}

export async function cancelarReuniao(quem: Quem, id: string, motivo: string, agora = Date.now()): Promise<Resultado> {
  const achada = await paraAlterar(quem, id, agora);
  if ("erro" in achada) return achada;
  const { r } = achada;
  const carimbo = new Date(agora).toISOString();
  const { data, error } = await createAdminClient()
    .from("reunioes")
    .update({ cancelada_em: carimbo, motivo_cancelamento: motivo || null, atualizado_em: carimbo })
    .eq("id", id)
    .is("cancelada_em", null)
    .select("id");
  if (error) throw error;
  if (!data?.length) return { erro: "Esta reunião já estava cancelada." };
  const convidados = await convidadosDe([id]);
  await avisarConvidados(
    "cancelada",
    { id, titulo: r.titulo, inicioEm: r.inicio_em, duracao: r.duracao_min, local: r.local, link: r.link, motivo },
    convidados.map((c) => ({ contaId: c.conta_id })),
    quem.contaId,
    "unica",
  );
  return { id };
}

/** Resposta pelo portal, só da própria pessoa. */
export async function responderReuniao(contaId: string, id: string, resposta: "vou" | "nao_vou", agora = Date.now()): Promise<Resultado> {
  const r = await linha(id);
  if (!r) return { erro: "Reunião não encontrada." };
  if (r.cancelada_em) return { erro: "Esta reunião foi cancelada." };
  if (fimDe(r.inicio_em, r.duracao_min) <= agora) return { erro: "Esta reunião já aconteceu." };
  const { data, error } = await createAdminClient()
    .from("reuniao_convidados")
    .update({ resposta, respondido_em: new Date(agora).toISOString(), respondido_por: "portal" })
    .eq("reuniao_id", id)
    .eq("conta_id", contaId)
    .select("conta_id");
  if (error) throw error;
  return data?.length ? { id } : { erro: "Você não está entre os convidados desta reunião." };
}

const HORA = 3_600_000;
const SEMANA = 7 * 24 * HORA;

export type MinhaReuniao = { id: string; titulo: string; inicioEm: string; local: string | null; resposta: Resposta };

/**
 * Reuniões dos próximos 7 dias em que a pessoa é convidada e não disse que não vai (as que estão
 * acontecendo contam). Null se não deu para ler.
 */
export async function minhasProximas(contaId: string, agora = Date.now()): Promise<MinhaReuniao[] | null> {
  try {
    const db = createAdminClient();
    const { data, error } = await db
      .from("reunioes")
      .select(COLUNAS)
      .is("cancelada_em", null)
      // Uma reunião dura no máximo 12 horas: as que começaram antes disso já acabaram.
      .gte("inicio_em", new Date(agora - 12 * HORA).toISOString())
      .lte("inicio_em", new Date(agora + SEMANA).toISOString())
      .order("inicio_em")
      .limit(300);
    if (error) throw error;
    const abertas = ((data ?? []) as unknown as Linha[]).filter((r) => fimDe(r.inicio_em, r.duracao_min) > agora);
    if (!abertas.length) return [];
    const meus = await db
      .from("reuniao_convidados")
      .select("reuniao_id, resposta")
      .eq("conta_id", contaId)
      .in("reuniao_id", abertas.map((r) => r.id));
    if (meus.error) throw meus.error;
    const resposta = new Map((meus.data ?? []).map((c) => [c.reuniao_id as string, c.resposta as Resposta]));
    return abertas.flatMap((r) => {
      const minha = resposta.get(r.id);
      return minha && minha !== "nao_vou" ? [{ id: r.id, titulo: r.titulo, inicioEm: r.inicio_em, local: r.local, resposta: minha }] : [];
    });
  } catch (erro) {
    console.error("Falha ao buscar as próximas reuniões:", erro);
    return null;
  }
}

/**
 * Lembretes de 1 dia e de 1 hora antes, para quem não disse que não vai. Rodar várias vezes não
 * repete. Quem foi convidado (ou remarcado) já dentro da janela não ganha lembrete dela.
 */
export async function avisarLembretes(agora = Date.now()): Promise<{ umDia: number; umaHora: number }> {
  const { data, error } = await createAdminClient()
    .from("reunioes")
    .select(`${COLUNAS}, criado_em`)
    .is("cancelada_em", null)
    .gte("inicio_em", new Date(agora).toISOString())
    .lte("inicio_em", new Date(agora + 24 * HORA).toISOString())
    .limit(200);
  if (error) throw error;
  const total = { umDia: 0, umaHora: 0 };
  const linhas = (data ?? []) as unknown as (Linha & { criado_em: string })[];
  const convidados = await convidadosDe(linhas.map((r) => r.id));
  for (const r of linhas) {
    const inicio = Date.parse(r.inicio_em);
    const marcadaEm = Date.parse(r.remarcada_em ?? r.criado_em);
    const falta = inicio - agora;
    const aviso =
      falta <= HORA && marcadaEm <= inicio - HORA
        ? ("lembrete-1h" as const)
        : falta > 22 * HORA && marcadaEm <= inicio - 24 * HORA
          ? ("lembrete-1d" as const)
          : null;
    if (!aviso) continue;
    const quantos = await avisarConvidados(
      aviso,
      { id: r.id, titulo: r.titulo, inicioEm: r.inicio_em, duracao: r.duracao_min, local: r.local, link: r.link },
      convidados.filter((c) => c.reuniao_id === r.id && c.resposta !== "nao_vou").map((c) => ({ contaId: c.conta_id, pendente: c.resposta === "pendente" })),
      null,
      new Date(inicio).toISOString(),
    );
    if (aviso === "lembrete-1d") total.umDia += quantos;
    else total.umaHora += quantos;
  }
  return total;
}
