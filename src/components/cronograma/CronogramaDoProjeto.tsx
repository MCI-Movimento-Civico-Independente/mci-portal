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
import { ligacoesEntre } from "@/lib/vinculos/dependencias";
import { Cronograma } from "./Cronograma";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Carrega os dados da aba Cronograma. Quem chama já conferiu o login, o papel e a aba. */
export async function CronogramaDoProjeto({ projetoId, abaId, tarefaId, sessao }: { projetoId: string; abaId: string; tarefaId?: string; sessao: Sessao }) {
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
  const ligacoes = await ligacoesEntre(tarefas.flatMap((t) => [t.id, ...t.subtarefas.map((s) => s.id)]));
  const caminho = `/org/projetos/${projetoId}/${abaId}`;
  const hoje = hojeSP();

  return (
    <>
      <Cronograma
        projetoId={projetoId}
        grupos={todosGrupos.filter((g) => g.projeto_id === projetoId)}
        tarefas={tarefas}
        ligacoes={ligacoes}
        membros={membros}
        hoje={hoje}
        caminho={caminho}
      />
      <Suspense fallback={null}>
        <JanelasTarefa
          tarefas={tarefas}
          inicial={aberta}
          membros={membros}
          comites={comites}
          projetos={projetos}
          formularios={formularios}
          grupos={todosGrupos}
          camposPersonalizados={camposPersonalizados}
          caminho={caminho}
          base={caminho}
          qs=""
          euId={sessao.conta.id}
          souAdmin={sessao.souAdmin}
          hoje={hoje}
        />
      </Suspense>
    </>
  );
}
