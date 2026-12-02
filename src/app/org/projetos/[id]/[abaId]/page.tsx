import { notFound, redirect } from "next/navigation";
import { CronogramaDoProjeto } from "@/components/cronograma/CronogramaDoProjeto";
import { CalendarioDoProjeto, TabelaDoProjeto, VisaoGeralDoProjeto } from "@/components/projetos/AbasDeVisao";
import { PaginaProjeto } from "@/components/paginas/PaginaProjeto";
import { getSessao } from "@/lib/auth/sessao";
import { abaPorId } from "@/lib/paginas/paginas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaDaAba({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; abaId: string }>;
  searchParams: Promise<{ tarefa?: string }>;
}) {
  const { id, abaId } = await params;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/org/projetos/${encodeURIComponent(id)}/${encodeURIComponent(abaId)}`);
  if (!sessao.podeOrg) redirect("/comunidade");
  if (!UUID.test(id) || !UUID.test(abaId)) notFound();
  const aba = await abaPorId(abaId);
  if (!aba || aba.projeto_id !== id) notFound();

  if (aba.tipo !== "pagina") {
    const { tarefa } = await searchParams;
    const props = { projetoId: id, abaId: aba.id, tarefaId: tarefa, sessao };
    if (aba.tipo === "cronograma") return <CronogramaDoProjeto key={aba.id} {...props} />;
    if (aba.tipo === "tabela") return <TabelaDoProjeto key={aba.id} {...props} />;
    if (aba.tipo === "calendario") return <CalendarioDoProjeto key={aba.id} {...props} />;
    return <VisaoGeralDoProjeto key={aba.id} {...props} />;
  }

  return <PaginaProjeto key={aba.id} abaId={aba.id} projetoId={id} tituloInicial={aba.titulo} />;
}
