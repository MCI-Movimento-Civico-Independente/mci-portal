import { Suspense } from "react";
import { notFound } from "next/navigation";
import { JanelasTarefa } from "@/components/tarefas/JanelasTarefa";
import type { Sessao } from "@/lib/auth/sessao";
import { listarCamposPersonalizados } from "@/lib/campos-personalizados";
import { hojeSP } from "@/lib/datas";
import { listarFormularios } from "@/lib/formularios";
import { listarGrupos } from "@/lib/grupos";
import { comitesBasicos, projetosBasicos } from "@/lib/organizacao";
import { listarTarefas, membrosOrg, tarefaPorId } from "@/lib/tarefas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O que toda aba de visão do projeto (Visão geral, Tabela, Calendário, Cronograma) precisa. */
export async function carregarDadosDaAba(projetoId: string, tarefaId?: string) {
  const [comites, projetos, todosGrupos, tarefas, membros, formularios, camposPersonalizados, aberta] = await Promise.all([
    comitesBasicos(),
    projetosBasicos(),
    listarGrupos(),
    listarTarefas({ projetoId }),
    membrosOrg(),
    listarFormularios(),
    listarCamposPersonalizados(),
    tarefaId && UUID.test(tarefaId) ? tarefaPorId(tarefaId) : Promise.resolve(null),
  ]);
  if (tarefaId && !aberta) notFound();
  return {
    comites,
    projetos,
    todosGrupos,
    grupos: todosGrupos.filter((g) => g.projeto_id === projetoId),
    tarefas,
    membros,
    formularios,
    camposPersonalizados,
    aberta,
    hoje: hojeSP(),
  };
}
export type DadosDaAba = Awaited<ReturnType<typeof carregarDadosDaAba>>;

/** A janela da tarefa por cima da aba: abre com `?tarefa=` e volta para a mesma aba. */
export function JanelaDaAba({ dados, caminho, sessao }: { dados: DadosDaAba; caminho: string; sessao: Sessao }) {
  return (
    <Suspense fallback={null}>
      <JanelasTarefa
        tarefas={dados.tarefas}
        inicial={dados.aberta}
        membros={dados.membros}
        comites={dados.comites}
        projetos={dados.projetos}
        formularios={dados.formularios}
        grupos={dados.todosGrupos}
        camposPersonalizados={dados.camposPersonalizados}
        caminho={caminho}
        base={caminho}
        qs=""
        euId={sessao.conta.id}
        souAdmin={sessao.souAdmin}
        hoje={dados.hoje}
      />
    </Suspense>
  );
}
