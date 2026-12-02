import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { TbFileImport, TbPlus } from "react-icons/tb";
import { BotaoArquivar } from "@/components/projetos/BotaoArquivar";
import { DestaqueNoQuadro } from "@/components/projetos/DestaqueNoQuadro";
import { QuadroGrupos } from "@/components/projetos/QuadroGrupos";
import { JanelasTarefa } from "@/components/tarefas/JanelasTarefa";
import { Botao } from "@/components/ui/Botao";
import { Card } from "@/components/ui/Card";
import { listarCamposPersonalizados } from "@/lib/campos-personalizados";
import { getSessao } from "@/lib/auth/sessao";
import { hojeSP } from "@/lib/datas";
import { listarFormularios } from "@/lib/formularios";
import { listarGrupos } from "@/lib/grupos";
import { comitesBasicos, projetoSimples, projetosBasicos } from "@/lib/organizacao";
import { fraseDoProgresso, progressoDe } from "@/lib/progresso";
import { listarTarefas, membrosOrg, tarefaPorId } from "@/lib/tarefas";
import { STATUS_OPCOES } from "@/lib/tarefas-campos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProjetoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tarefa?: string; grupo?: string; status?: string; executor?: string }>;
}) {
  const { id } = await params;
  const { tarefa: tarefaId, grupo: grupoParam, status: statusParam, executor: executorParam } = await searchParams;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/org/projetos/${encodeURIComponent(id)}`);
  if (!UUID.test(id)) notFound();

  const [projeto, comites, todosProjetos, todosGrupos, tarefas, membros, formularios, camposPersonalizados, aberta] =
    await Promise.all([
      projetoSimples(id),
      comitesBasicos(),
      projetosBasicos(),
      listarGrupos(),
      listarTarefas({ projetoId: id }),
      membrosOrg(),
      listarFormularios(),
      listarCamposPersonalizados(),
      tarefaId && UUID.test(tarefaId) ? tarefaPorId(tarefaId) : Promise.resolve(null),
    ]);
  if (!projeto) notFound();
  if (tarefaId && !aberta) notFound();

  const caminho = `/org/projetos/${id}`;
  const grupos = todosGrupos.filter((g) => g.projeto_id === id);
  const hoje = hojeSP();
  // Filtro vindo da Visão geral: só vale o que existe de verdade.
  const filtro = {
    grupo: grupos.find((g) => g.id === grupoParam)?.id,
    status: STATUS_OPCOES.find((o) => o.valor === statusParam)?.valor,
    executor: executorParam === "ninguem" ? "ninguem" : membros.find((m) => m.id === executorParam)?.id,
  };
  const progresso = progressoDe(tarefas);
  const { pct, feitas: feitasTotal } = progresso;
  const frase = fraseDoProgresso(progresso);
  const arquivado = projeto.status === "arquivado";
  const hrefNova = (grupoId?: string) => `${caminho}?nova=1${grupoId ? `&grupo=${grupoId}` : ""}`;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-4">
        <p className="min-w-0 max-w-2xl text-sm text-suave md:flex-1 md:text-base">{projeto.descricao}</p>
        <div className="flex items-center gap-2">
          <Botao href={hrefNova()} local className="max-md:flex-1">
            <TbPlus size={17} aria-hidden="true" />
            Nova tarefa
          </Botao>
          {!arquivado && (
            // No celular, a mesma ação fica no menu "...".
            <Botao href={`/org/projetos/importar?projeto=${id}`} variante="secundario" className="max-md:hidden!">
              <TbFileImport size={17} aria-hidden="true" />
              Importar tarefas
            </Botao>
          )}
          <BotaoArquivar id={projeto.id} arquivado={arquivado} />
        </div>
      </div>

      <Card className="p-3 md:p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <p className="flex items-end gap-3" title={frase}>
            <span className="font-impacto text-3xl leading-[0.85] md:text-5xl">{pct}%</span>
            <span className="rotulo pb-0.5 text-suave">concluído</span>
          </p>
          <p className="rotulo text-suave max-md:text-[10px]">
            {tarefas.length - feitasTotal} em aberto · {feitasTotal} concluídas · {tarefas.length} no total · {grupos.length}{" "}
            {grupos.length === 1 ? "grupo" : "grupos"}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Progresso do projeto"
          aria-valuenow={pct}
          aria-valuetext={`${pct}%. ${frase}`}
          aria-valuemin={0}
          aria-valuemax={100}
          title={frase}
          className="mt-3 h-2 bg-sutil md:mt-4 md:h-2.5"
        >
          <div className="h-full bg-ouro" style={{ width: `${pct}%` }} />
        </div>
      </Card>

      <Suspense fallback={null}>
        <DestaqueNoQuadro />
      </Suspense>

      <QuadroGrupos
        projetoId={id}
        grupos={grupos}
        tarefas={tarefas}
        membros={membros}
        comites={comites}
        projetos={todosProjetos}
        hoje={hoje}
        caminho={caminho}
        filtro={filtro}
      />

      <Suspense fallback={null}>
        <JanelasTarefa
          tarefas={tarefas}
          inicial={aberta}
          membros={membros}
          comites={comites}
          projetos={todosProjetos}
          formularios={formularios}
          grupos={todosGrupos}
          camposPersonalizados={camposPersonalizados}
          caminho={caminho}
          base={caminho}
          qs=""
          euId={sessao.conta.id}
          souAdmin={sessao.souAdmin}
          hoje={hoje}
          retornoNova={{ projetoId: id }}
        />
      </Suspense>
    </div>
  );
}
