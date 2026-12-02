// Contas da Visão geral do projeto. Funções puras: as datas são sempre "AAAA-MM-DD".
import { somarDias } from "./calendario";
import { progressoDe, type Progresso } from "./progresso";
import { STATUS_OPCOES } from "./tarefas-campos";

type TarefaVista = {
  id: string;
  status: string;
  prazo: string | null;
  data_inicio: string | null;
  grupo_id: string | null;
  responsavel_id: string | null;
  executores_extra: string[];
  subtarefas: { status: string; prazo: string | null; data_inicio: string | null }[];
};

export const executoresDe = (t: { responsavel_id: string | null; executores_extra: string[] }) =>
  [t.responsavel_id, ...(t.executores_extra ?? [])].filter((i): i is string => !!i);

/** "": todos; "ninguem": sem executor; ou o id da pessoa. */
export function doExecutor<T extends { responsavel_id: string | null; executores_extra: string[] }>(tarefas: T[], executor: string): T[] {
  if (!executor) return tarefas;
  return tarefas.filter((t) => (executor === "ninguem" ? executoresDe(t).length === 0 : executoresDe(t).includes(executor)));
}

export type Fatia = { status: string; rotulo: string; quantidade: number };
export type Bateria = { progresso: Progresso; fatias: Fatia[]; total: number };

/** A bateria de um conjunto de tarefas: quantas em cada status e a porcentagem concluída. */
export function bateriaDe(tarefas: TarefaVista[]): Bateria {
  const fatias = STATUS_OPCOES.map((o) => ({ status: o.valor, rotulo: o.rotulo, quantidade: tarefas.filter((t) => t.status === o.valor).length }));
  return { progresso: progressoDe(tarefas), fatias, total: tarefas.length };
}

export const emAberto = (t: { status: string }) => t.status !== "concluida";

/** Abertas com entrega antes de hoje, a mais antiga primeiro. */
export function atrasadas<T extends { status: string; prazo: string | null }>(tarefas: T[], hoje: string): T[] {
  return tarefas.filter((t) => emAberto(t) && !!t.prazo && t.prazo < hoje).sort((a, b) => a.prazo!.localeCompare(b.prazo!));
}

/** Abertas com entrega de hoje até daqui a `dias` dias (inclusive), a mais próxima primeiro. */
export function proximasEntregas<T extends { status: string; prazo: string | null }>(tarefas: T[], hoje: string, dias = 7): T[] {
  const limite = somarDias(hoje, dias);
  return tarefas.filter((t) => emAberto(t) && !!t.prazo && t.prazo >= hoje && t.prazo <= limite).sort((a, b) => a.prazo!.localeCompare(b.prazo!));
}

export type Carga = { id: string | null; abertas: number };

/** Tarefas abertas por executor (quem tem vários executores conta em cada um), da maior carga para a menor. */
export function cargaPorPessoa(tarefas: { status: string; responsavel_id: string | null; executores_extra: string[] }[]): Carga[] {
  const contas = new Map<string | null, number>();
  for (const t of tarefas) {
    if (!emAberto(t)) continue;
    const quem = executoresDe(t);
    for (const id of quem.length ? quem : [null]) contas.set(id, (contas.get(id) ?? 0) + 1);
  }
  return [...contas].map(([id, abertas]) => ({ id, abertas })).sort((a, b) => b.abertas - a.abertas);
}

/** Primeira e última data das tarefas e subtarefas (início e entrega). */
export function periodoDoProjeto(tarefas: TarefaVista[]): { inicio: string | null; fim: string | null } {
  const datas = tarefas.flatMap((t) => [t, ...t.subtarefas].flatMap((x) => [x.data_inicio, x.prazo])).filter((d): d is string => !!d).sort();
  return { inicio: datas[0] ?? null, fim: datas.at(-1) ?? null };
}

/** Período de um grupo no Cronograma: do menor início à maior entrega das tarefas dele. */
export function periodoDoGrupo(tarefas: { data_inicio: string | null; prazo: string | null }[]): { inicio: string; fim: string } | null {
  const datas = tarefas.flatMap((t) => [t.data_inicio, t.prazo]).filter((d): d is string => !!d).sort();
  return datas.length ? { inicio: datas[0], fim: datas.at(-1)! } : null;
}
