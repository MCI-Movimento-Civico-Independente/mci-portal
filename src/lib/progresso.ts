// Progresso de um grupo ou de um projeto. Funções puras: o servidor e a tela fazem a mesma conta.

/** Uma tarefa de primeiro nível, com a conta das subtarefas dela. */
export type TarefaDoProgresso = { status: string; subtarefas: number; subtarefasFeitas: number };

export type Progresso = {
  /** De 0 a 100, inteiro. */
  pct: number;
  tarefas: number;
  feitas: number;
  subtarefas: number;
  subtarefasFeitas: number;
};

/** Quanto a tarefa já andou, de 0 a 1: concluída vale 1; as outras, a parte das subtarefas concluídas. */
export function contribuicao(t: TarefaDoProgresso): number {
  if (t.status === "concluida") return 1;
  return t.subtarefas ? t.subtarefasFeitas / t.subtarefas : 0;
}

/** Média das contribuições: toda tarefa tem o mesmo peso. */
export function calcularProgresso(tarefas: TarefaDoProgresso[]): Progresso {
  let soma = 0;
  const p: Progresso = { pct: 0, tarefas: tarefas.length, feitas: 0, subtarefas: 0, subtarefasFeitas: 0 };
  for (const t of tarefas) {
    soma += contribuicao(t);
    if (t.status === "concluida") p.feitas++;
    p.subtarefas += t.subtarefas;
    p.subtarefasFeitas += t.subtarefasFeitas;
  }
  if (!soma) return p;
  const media = soma / tarefas.length;
  // O arredondamento não pode dizer "0%" com algo feito, nem "100%" com algo faltando.
  p.pct = media >= 1 ? 100 : Math.min(99, Math.max(1, Math.round(media * 100)));
  return p;
}

type ComSubtarefas = { status: string; subtarefas: { status: string }[] };

/** Tarefa como o quadro a tem (subtarefas aninhadas). */
export const resumirTarefa = (t: ComSubtarefas): TarefaDoProgresso => ({
  status: t.status,
  subtarefas: t.subtarefas.length,
  subtarefasFeitas: t.subtarefas.filter((s) => s.status === "concluida").length,
});

export const progressoDe = (tarefas: ComSubtarefas[]) => calcularProgresso(tarefas.map(resumirTarefa));

/** Texto que aparece ao passar o mouse na porcentagem. */
export function fraseDoProgresso(p: Progresso): string {
  if (!p.tarefas) return "Nenhuma tarefa ainda";
  const tarefas = `${p.feitas} de ${p.tarefas} ${p.tarefas === 1 ? "tarefa concluída" : "tarefas concluídas"}`;
  if (!p.subtarefas) return tarefas;
  return `${tarefas} · ${p.subtarefasFeitas} de ${p.subtarefas} ${p.subtarefas === 1 ? "subtarefa concluída" : "subtarefas concluídas"}`;
}
