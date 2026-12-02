import { carregarDadosDaAba, JanelaDaAba } from "@/components/projetos/dados-da-aba";
import type { Sessao } from "@/lib/auth/sessao";
import { ligacoesEntre } from "@/lib/vinculos/dependencias";
import { Cronograma } from "./Cronograma";

/** Carrega os dados da aba Cronograma. Quem chama já conferiu o login, o papel e a aba. */
export async function CronogramaDoProjeto({ projetoId, abaId, tarefaId, sessao }: { projetoId: string; abaId: string; tarefaId?: string; sessao: Sessao }) {
  const dados = await carregarDadosDaAba(projetoId, tarefaId);
  const ligacoes = await ligacoesEntre(dados.tarefas.flatMap((t) => [t.id, ...t.subtarefas.map((s) => s.id)]));
  const caminho = `/org/projetos/${projetoId}/${abaId}`;

  return (
    <>
      <Cronograma projetoId={projetoId} grupos={dados.grupos} tarefas={dados.tarefas} ligacoes={ligacoes} membros={dados.membros} hoje={dados.hoje} caminho={caminho} />
      <JanelaDaAba dados={dados} caminho={caminho} sessao={sessao} />
    </>
  );
}
