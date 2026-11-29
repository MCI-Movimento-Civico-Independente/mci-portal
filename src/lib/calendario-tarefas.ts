// Tarefas do quadro como itens do calendário. Sem "server-only": é uma conta pura.
import type { ItemTarefa } from "./calendario";
import type { TarefaDb } from "./tarefas";

/**
 * Tarefas e subtarefas com data, entre os dias `de` e `ate`. Com início e conclusão, ocupam o
 * período; com uma data só, aparecem nela. `executor` mantém só as dessa pessoa. Também conta
 * as abertas sem data nenhuma, que não têm onde aparecer.
 */
export function itensDeTarefas(
  tarefas: TarefaDb[],
  { de, ate, hoje, executor }: { de: string; ate: string; hoje: string; executor?: string },
): { itens: ItemTarefa[]; semData: number } {
  const itens: ItemTarefa[] = [];
  let semData = 0;
  for (const pai of tarefas) {
    for (const t of [pai, ...pai.subtarefas]) {
      const executores = [t.responsavel_id, ...(t.executores_extra ?? [])].filter((i): i is string => !!i);
      if (executor && !executores.includes(executor)) continue;
      const datas = [t.data_inicio, t.prazo].filter((d): d is string => !!d).sort();
      if (!datas.length) {
        if (t.status !== "concluida") semData++;
        continue;
      }
      const [primeiro, ultimo] = [datas[0], datas.at(-1)!];
      if (ultimo < de || primeiro > ate) continue;
      // Subtarefas usam o projeto da tarefa original.
      const contexto = [pai.projeto?.nome, t === pai ? null : pai.titulo].filter(Boolean).join(" · ");
      itens.push({
        tipo: "tarefa",
        id: t.id,
        numero: t.numero,
        titulo: t.titulo,
        de: primeiro,
        ate: ultimo,
        dataInicio: t.data_inicio,
        prazo: t.prazo,
        status: t.status,
        atrasada: t.status !== "concluida" && !!t.prazo && t.prazo < hoje,
        contexto,
        executores,
      });
    }
  }
  return { itens, semData };
}
