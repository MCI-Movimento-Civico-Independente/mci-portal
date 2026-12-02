import type { Sessao } from "@/lib/auth/sessao";
import { lerColunas } from "@/lib/preferencias";
import { CalendarioProjeto } from "./CalendarioProjeto";
import { carregarDadosDaAba, JanelaDaAba } from "./dados-da-aba";
import { TabelaProjeto } from "./TabelaProjeto";
import { VisaoGeral } from "./VisaoGeral";

type Props = { projetoId: string; abaId: string; tarefaId?: string; sessao: Sessao };

/** Visão geral do projeto. Quem chama já conferiu o login, o papel e a aba. */
export async function VisaoGeralDoProjeto({ projetoId, abaId, tarefaId, sessao }: Props) {
  const dados = await carregarDadosDaAba(projetoId, tarefaId);
  const caminho = `/org/projetos/${projetoId}/${abaId}`;
  return (
    <>
      <VisaoGeral grupos={dados.grupos} tarefas={dados.tarefas} membros={dados.membros} hoje={dados.hoje} caminho={caminho} caminhoDoQuadro={`/org/projetos/${projetoId}`} />
      <JanelaDaAba dados={dados} caminho={caminho} sessao={sessao} />
    </>
  );
}

export async function TabelaDoProjeto({ projetoId, abaId, tarefaId, sessao }: Props) {
  const [dados, colunas] = await Promise.all([carregarDadosDaAba(projetoId, tarefaId), lerColunas(sessao.conta.id, projetoId)]);
  const caminho = `/org/projetos/${projetoId}/${abaId}`;
  return (
    <>
      <TabelaProjeto projetoId={projetoId} grupos={dados.grupos} tarefas={dados.tarefas} membros={dados.membros} hoje={dados.hoje} caminho={caminho} colunasIniciais={colunas} />
      <JanelaDaAba dados={dados} caminho={caminho} sessao={sessao} />
    </>
  );
}

export async function CalendarioDoProjeto({ projetoId, abaId, tarefaId, sessao }: Props) {
  const dados = await carregarDadosDaAba(projetoId, tarefaId);
  const caminho = `/org/projetos/${projetoId}/${abaId}`;
  return (
    <>
      <CalendarioProjeto tarefas={dados.tarefas} membros={dados.membros} hoje={dados.hoje} caminho={caminho} />
      <JanelaDaAba dados={dados} caminho={caminho} sessao={sessao} />
    </>
  );
}
