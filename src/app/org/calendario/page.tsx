import { notFound, redirect } from "next/navigation";
import { CalendarioView } from "@/components/calendario/CalendarioView";
import { getSessao } from "@/lib/auth/sessao";
import { mesValido, semanasDoMes } from "@/lib/calendario";
import { itensDeTarefas } from "@/lib/calendario-tarefas";
import { listarCamposPersonalizados } from "@/lib/campos-personalizados";
import { dataValida, hojeSP } from "@/lib/datas";
import { listarDebates } from "@/lib/debates";
import { listarFormularios } from "@/lib/formularios";
import { listarGrupos } from "@/lib/grupos";
import { comitesBasicos, projetosBasicos } from "@/lib/organizacao";
import { listarReunioes } from "@/lib/reunioes/servidor";
import { contarSemData, listarTarefas, membrosOrg, tarefaPorId } from "@/lib/tarefas";

export const metadata = { title: "Calendário · MCi" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; dia?: string; quem?: string; comite?: string; projeto?: string; tarefa?: string }>;
}) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/calendario");
  if (!sessao.podeOrg) redirect("/comunidade");

  const { mes: mesParam, dia: diaParam, quem, comite: comiteParam, projeto: projetoParam, tarefa: tarefaId } = await searchParams;
  const hoje = hojeSP();
  const mes = mesValido(mesParam) ? mesParam : hoje.slice(0, 7);
  const dias = semanasDoMes(mes).flat();
  const [de, ate] = [dias[0], dias.at(-1)!];

  const [membros, comites, projetos, formularios, camposPersonalizados, grupos] = await Promise.all([
    membrosOrg(),
    comitesBasicos(),
    projetosBasicos(),
    listarFormularios(),
    listarCamposPersonalizados(),
    listarGrupos(),
  ]);
  // Só aceita filtros que existem de verdade.
  const comite = comites.find((c) => c.slug === comiteParam)?.slug;
  const projeto = projetos.find((p) => p.id === projetoParam)?.id;
  const minhas = quem === "minhas";

  const [tarefas, semData, aberta, debates, reunioes] = await Promise.all([
    // Só as tarefas com data no período: o calendário não precisa (nem deve levar ao navegador) o quadro inteiro.
    listarTarefas({ comite, projetoId: projeto, janela: { de, ate } }),
    contarSemData({ comite, projetoId: projeto, executorId: minhas ? sessao.conta.id : undefined }),
    tarefaId && UUID.test(tarefaId) ? tarefaPorId(tarefaId) : Promise.resolve(null),
    // Os debates não são de um comitê nem de um projeto: saem de cena com esses filtros.
    comite || projeto ? Promise.resolve([]) : listarDebates(de, ate),
    // Reunião não é de um projeto.
    projeto ? Promise.resolve([]) : listarReunioes(de, ate, sessao.conta.id, { comite, soMinhas: minhas }),
  ]);
  if (tarefaId && !aberta) notFound();
  const { itens } = itensDeTarefas(tarefas, { de, ate, hoje, executor: minhas ? sessao.conta.id : undefined });

  // Dia escolhido: o do endereço, hoje (no mês atual) ou o primeiro do mês.
  const diaInicial =
    diaParam && dataValida(diaParam) && dias.includes(diaParam) ? diaParam : hoje.startsWith(mes) ? hoje : `${mes}-01`;

  return (
    <CalendarioView
      // Outro mês ou outro filtro começa do zero.
      key={`${mes}|${minhas}|${comite}|${projeto}`}
      mes={mes}
      hoje={hoje}
      diaInicial={diaInicial}
      itens={[...reunioes, ...debates, ...itens]}
      filtros={{ minhas, comite, projeto }}
      comites={comites}
      projetos={projetos}
      semData={semData}
      janela={{
        tarefas,
        inicial: aberta,
        membros,
        formularios,
        grupos,
        camposPersonalizados,
        euId: sessao.conta.id,
        souAdmin: sessao.souAdmin,
      }}
    />
  );
}
