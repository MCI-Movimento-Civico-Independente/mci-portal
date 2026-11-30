import "server-only";
import { listarCamposPersonalizados } from "@/lib/campos-personalizados";
import { chaveFormulario } from "@/lib/campos-personalizados-tipos";
import { vinculos } from "@/lib/comites/membros";
import { hojeSP } from "@/lib/datas";
import { documentoDeTexto } from "@/lib/editor/documento";
import { listarFormularios } from "@/lib/formularios";
import { resolverFormulario } from "@/lib/formularios-tipos";
import { listarGrupos } from "@/lib/grupos";
import { aoImportar, type Atribuicao } from "@/lib/notificacoes/eventos";
import { comitesBasicos, projetosBasicos } from "@/lib/organizacao";
import { createAdminClient } from "@/lib/supabase/admin";
import { membrosOrg } from "@/lib/tarefas";
import { analisar, semResposta, type Catalogos, type Escolhas, type ItemPrevia, type Previa, type ProjetoExistente } from "./analise";
import { lerPlano } from "./formato";

// Quem chama já conferiu a sessão e o papel na organização.

export async function catalogos(): Promise<Catalogos> {
  const [membros, membrosDeComite, comites, projetos] = await Promise.all([membrosOrg(), vinculos(), comitesBasicos(), projetosBasicos()]);
  return {
    pessoas: membros.map((m) => ({
      id: m.id,
      nome: m.nome?.trim() || "Membro",
      comites: membrosDeComite.filter((v) => v.contaId === m.id).map((v) => v.comite),
    })),
    comites,
    projetos: projetos.map((p) => ({ nome: p.nome, comite: p.comite_slug })),
    hoje: hojeSP(),
  };
}

/** O que um projeto ativo já tem. Null se não existe ou está arquivado. */
export async function estruturaDoProjeto(id: string): Promise<ProjetoExistente | null> {
  const db = createAdminClient();
  const projeto = (await projetosBasicos()).find((p) => p.id === id && p.status === "ativo");
  if (!projeto) return null;
  const [grupos, topo] = await Promise.all([
    listarGrupos(id),
    db.from("tarefas").select("id, titulo, grupo_id").eq("projeto_id", id).is("pai_id", null).order("ordem").limit(1000),
  ]);
  if (topo.error) throw topo.error;
  const tarefas = (topo.data ?? []) as { id: string; titulo: string; grupo_id: string | null }[];
  const subtarefas = new Map<string, string[]>();
  // Em partes, para o endereço da consulta não ficar grande demais.
  for (let i = 0; i < tarefas.length; i += 150) {
    const r = await db
      .from("tarefas")
      .select("titulo, pai_id")
      .in("pai_id", tarefas.slice(i, i + 150).map((t) => t.id))
      .order("ordem")
      .limit(2000);
    if (r.error) throw r.error;
    for (const s of (r.data ?? []) as { titulo: string; pai_id: string }[]) {
      subtarefas.set(s.pai_id, [...(subtarefas.get(s.pai_id) ?? []), s.titulo]);
    }
  }
  return {
    id,
    nome: projeto.nome,
    comite: projeto.comite_slug,
    grupos: grupos.map((g) => ({
      id: g.id,
      nome: g.nome,
      cor: g.cor,
      tarefas: tarefas.filter((t) => t.grupo_id === g.id).map((t) => ({ id: t.id, titulo: t.titulo, subtarefas: subtarefas.get(t.id) ?? [] })),
    })),
  };
}

export type Entrada = Escolhas & {
  texto: string;
  /** Projeto que vai receber; null cria um novo. */
  destino: string | null;
};

type Conferencia = { erros: string[] } | { previa: Previa; formularioId: string | null };

export async function conferir(entrada: Entrada, cat: Catalogos): Promise<Conferencia> {
  const leitura = lerPlano(entrada.texto);
  if ("erros" in leitura) return leitura;
  const atual = entrada.destino ? await estruturaDoProjeto(entrada.destino) : null;
  if (entrada.destino && !atual) return { erros: ["Esse projeto não existe mais ou está arquivado."] };

  const previa = analisar(leitura.plano, cat, entrada, atual);
  previa.avisos.push(...leitura.avisos);

  // Mesmo formulário que a criação manual usaria; campos personalizados não são importados.
  let formularioId: string | null = null;
  if (previa.projeto.comite) {
    const [formularios, campos] = await Promise.all([listarFormularios(), listarCamposPersonalizados()]);
    const formulario = resolverFormulario(formularios, previa.projeto.comite);
    formularioId = formulario?.id ?? null;
    const obrigatorios = campos.filter((c) => c.obrigatorio && formulario?.campos.includes(chaveFormulario(c.id)));
    if (obrigatorios.length && previa.contagem.tarefas) {
      previa.avisos.push(
        `O formulário “${formulario!.nome}” pede campos que a importação não preenche: ${obrigatorios.map((c) => c.rotulo).join(", ")}.`,
      );
    }
  }
  return { previa, formularioId };
}

type Resultado = {
  projeto_id: string;
  grupos: number;
  tarefas: number;
  subtarefas: number;
  atribuicoes: Atribuicao[];
};

export type Importado = { projetoId: string } | { erros: string[] };

async function jaImportado(id: string, contaId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().from("importacoes").select("conta_id, projeto_id").eq("id", id).maybeSingle();
  if (error) throw error;
  return data && data.conta_id === contaId ? (data.projeto_id as string) : null;
}

export async function importar(contaId: string, importacaoId: string, entrada: Entrada, avisar: boolean): Promise<Importado> {
  // Reenvio do mesmo pedido (a resposta se perdeu, por exemplo): já está feito.
  const feito = await jaImportado(importacaoId, contaId);
  if (feito) return { projetoId: feito };

  const conferido = await conferir(entrada, await catalogos());
  if ("erros" in conferido) return conferido;
  const { previa, formularioId } = conferido;
  if (previa.impedimentos.length) return { erros: previa.impedimentos };
  // As escolhas válidas já entraram na prévia: o que continua em aberto aqui impede a importação.
  const pendentes = semResposta(previa.grupos, {});
  if (pendentes.length) return { erros: [`Escolha o responsável de: ${pendentes.slice(0, 5).map((i) => i.titulo).join(", ")}.`] };

  const paraGravar = (i: ItemPrevia) => ({
    id: i.existente,
    titulo: i.titulo,
    descricao: i.descricao,
    descricao_doc: i.descricao ? documentoDeTexto(i.descricao) : null,
    responsavel_id: i.responsavel || null,
    prioridade: i.prioridade,
    data_inicio: i.inicio,
    prazo: i.entrega,
  });
  const grupos = previa.grupos.flatMap((g) => {
    const tarefas = g.tarefas.flatMap((t) => {
      const subtarefas = t.subtarefas.filter((s) => !s.jaExiste).map(paraGravar);
      return t.jaExiste && !subtarefas.length ? [] : [{ ...paraGravar(t), subtarefas }];
    });
    return g.existente && !tarefas.length ? [] : [{ id: g.existente, nome: g.nome, cor: g.cor, tarefas }];
  });

  const { data, error } = await createAdminClient().rpc("portal_importar", {
    p: {
      id: importacaoId,
      conta_id: contaId,
      formulario_id: formularioId,
      projeto: previa.projeto.id
        ? { id: previa.projeto.id }
        : { nome: previa.projeto.nome, comite_slug: previa.projeto.comite, descricao: previa.projeto.descricao },
      grupos,
    },
  });
  if (error) throw error;
  const r = data as Resultado;
  if (avisar) {
    await aoImportar({ importacaoId, projetoId: r.projeto_id, projetoNome: previa.projeto.nome, atorId: contaId, atribuicoes: r.atribuicoes });
  }
  return { projetoId: r.projeto_id };
}
