// Contas do Cronograma (Gantt). Funções puras: as datas são sempre "AAAA-MM-DD".
import { diasEntre, somarDias } from "./calendario";

export type Periodo = { inicio: string | null; fim: string | null };

export type Escala = "semana" | "mes" | "trimestre";
export const ESCALAS: { valor: Escala; rotulo: string; /** Largura de um dia, em px. */ dia: number; /** Dias desenhados no mínimo. */ minimo: number }[] = [
  { valor: "semana", rotulo: "Semana", dia: 44, minimo: 42 },
  { valor: "mes", rotulo: "Mês", dia: 24, minimo: 84 },
  { valor: "trimestre", rotulo: "Trimestre", dia: 8, minimo: 210 },
];

export type ComDatas = { data_inicio: string | null; prazo: string | null };
export const periodoDe = (t: ComDatas): Periodo => ({ inicio: t.data_inicio, fim: t.prazo });
export const temDatas = (p: Periodo) => !!(p.inicio || p.fim);

/** "barra": início e entrega. "marco": só entrega. "aberta": só início, sem entrega. */
export type Forma = "barra" | "marco" | "aberta";
export const formaDe = (p: Periodo): Forma | null => (p.inicio ? (p.fim ? "barra" : "aberta") : p.fim ? "marco" : null);

/** Primeiro e último dia desenhados. */
export function extremos(p: Periodo): { de: string; ate: string } | null {
  const de = p.inicio ?? p.fim;
  const ate = p.fim ?? p.inicio;
  if (!de || !ate) return null;
  // Datas trocadas no banco não podem virar uma barra de largura negativa.
  return de <= ate ? { de, ate } : { de: ate, ate: de };
}

export type Modo = "mover" | "inicio" | "fim";

const MENOR = "2000-01-01";
const MAIOR = "2100-12-31";
const somar = (dia: string, quantos: number) => {
  const r = somarDias(dia, quantos);
  return r < MENOR ? MENOR : r > MAIOR ? MAIOR : r;
};

/** O período depois de arrastar a barra (as duas datas) ou uma ponta (só uma). */
export function arrastar(p: Periodo, modo: Modo, dias: number): Periodo {
  if (!dias || !temDatas(p)) return p;
  if (modo === "mover") {
    // Sem sair dos limites e sem mudar a duração.
    const { de, ate } = extremos(p)!;
    const passo = Math.max(diasEntre(de, MENOR), Math.min(dias, diasEntre(ate, MAIOR)));
    return { inicio: p.inicio && somar(p.inicio, passo), fim: p.fim && somar(p.fim, passo) };
  }
  if (modo === "inicio") {
    if (!p.inicio) return p;
    const novo = somar(p.inicio, dias);
    return { inicio: p.fim && novo > p.fim ? p.fim : novo, fim: p.fim };
  }
  // Ponta da entrega: numa tarefa sem entrega, parte do início.
  const base = p.fim ?? p.inicio!;
  const novo = somar(base, dias);
  return { inicio: p.inicio, fim: p.inicio && novo < p.inicio ? p.inicio : novo };
}

/** A segunda-feira da semana do dia. */
export function segundaDe(dia: string): string {
  const semana = new Date(`${dia}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return somarDias(dia, -((semana + 6) % 7));
}

/**
 * Os dias que a linha do tempo cobre: todas as datas e hoje, com folga dos lados, começando numa
 * segunda. Datas muito distantes (erro de digitação no ano) não esticam a tela sem fim.
 */
export function intervalo(datas: string[], hoje: string, escala: Escala): { inicio: string; dias: number } {
  const [limiteAntes, limiteDepois] = [somarDias(hoje, -730), somarDias(hoje, 1095)];
  const validas = [hoje, ...datas.filter((d) => d >= limiteAntes && d <= limiteDepois)].sort();
  const inicio = segundaDe(somarDias(validas[0], -14));
  const minimo = ESCALAS.find((e) => e.valor === escala)!.minimo;
  const ultimo = somarDias(validas[validas.length - 1], 45);
  return { inicio, dias: Math.max(minimo, diasEntre(inicio, ultimo) + 1) };
}

export const atrasada = (t: { status: string; prazo: string | null }, hoje: string) => t.status !== "concluida" && !!t.prazo && t.prazo < hoje;

/** `executor`: "" para todos, "ninguem" para sem executor, ou o id da pessoa. */
export type Filtros = { executor: string; status: string; atrasadas: boolean };
export const SEM_FILTRO: Filtros = { executor: "", status: "", atrasadas: false };
export const filtrando = (f: Filtros) => !!(f.executor || f.status || f.atrasadas);

type Filtravel = ComDatas & { status: string; responsavel_id: string | null; executores_extra: string[] };

export function passa(t: Filtravel, f: Filtros, hoje: string): boolean {
  const executores = [t.responsavel_id, ...(t.executores_extra ?? [])].filter(Boolean);
  if (f.executor === "ninguem" ? executores.length > 0 : f.executor && !executores.includes(f.executor)) return false;
  if (f.status && t.status !== f.status) return false;
  return !f.atrasadas || atrasada(t, hoje);
}

type TarefaDaLinha<T> = Filtravel & { id: string; grupo_id: string | null; ordem: number; criado_em: string; titulo: string; subtarefas: T[] };

export type Linha<T, G> =
  | { tipo: "grupo"; grupo: G; aberto: boolean; tarefas: T[] }
  | { tipo: "tarefa"; tarefa: T; sub: boolean; temSubtarefas: boolean; expandida: boolean };

/**
 * As linhas da tela, de cima para baixo: cada grupo, as tarefas dele (na ordem do quadro) e, nas
 * expandidas, as subtarefas. Entra na linha do tempo quem tem datas, ou alguma subtarefa com
 * datas; os outros ficam em "Sem datas".
 */
export function montarLinhas<T extends TarefaDaLinha<T>, G extends { id: string }>(
  grupos: G[],
  tarefas: T[],
  { recolhidos, expandidas, filtros, hoje }: { recolhidos: Set<string>; expandidas: Set<string>; filtros: Filtros; hoje: string },
): Linha<T, G>[] {
  const ativo = filtrando(filtros);
  const ordenadas = [...tarefas].sort((a, b) => a.ordem - b.ordem || (a.criado_em < b.criado_em ? -1 : 1));
  return grupos.flatMap((grupo): Linha<T, G>[] => {
    const doGrupo = ordenadas.filter((t) => t.grupo_id === grupo.id);
    const visiveis = doGrupo.flatMap((t) => {
      const ela = passa(t, filtros, hoje);
      const subs = ativo ? t.subtarefas.filter((s) => passa(s, filtros, hoje)) : t.subtarefas;
      const entra = (ela || subs.length > 0) && (temDatas(periodoDe(t)) || subs.some((s) => temDatas(periodoDe(s))));
      // Quem aparece só por causa de uma subtarefa já vem aberto.
      return entra ? [{ tarefa: t, subs, forcada: ativo && !ela }] : [];
    });
    if (ativo && !visiveis.length) return [];
    const aberto = !recolhidos.has(grupo.id);
    const linhas: Linha<T, G>[] = [{ tipo: "grupo", grupo, aberto, tarefas: doGrupo }];
    if (!aberto) return linhas;
    for (const { tarefa, subs, forcada } of visiveis) {
      const expandida = forcada || expandidas.has(tarefa.id);
      linhas.push({ tipo: "tarefa", tarefa, sub: false, temSubtarefas: subs.length > 0, expandida });
      if (expandida) linhas.push(...subs.map((s): Linha<T, G> => ({ tipo: "tarefa", tarefa: s, sub: true, temSubtarefas: false, expandida: false })));
    }
    return linhas;
  });
}

/** Tarefas e subtarefas sem nenhuma data, respeitando os filtros. */
export function semDatas<T extends TarefaDaLinha<T>>(tarefas: T[], filtros: Filtros, hoje: string): { tarefa: T; pai: T | null }[] {
  const ordenadas = [...tarefas].sort((a, b) => a.ordem - b.ordem || (a.criado_em < b.criado_em ? -1 : 1));
  return ordenadas
    .flatMap((t) => [{ tarefa: t, pai: null as T | null }, ...t.subtarefas.map((s) => ({ tarefa: s, pai: t as T | null }))])
    .filter(({ tarefa }) => !temDatas(periodoDe(tarefa)) && passa(tarefa, filtros, hoje));
}

/** A dependente começa antes de a outra terminar. Sem as duas datas, não há o que comparar. */
export function conflita(dependente: Periodo, base: Periodo): boolean {
  const comeco = dependente.inicio ?? dependente.fim;
  return !!comeco && !!base.fim && comeco < base.fim;
}

export type Ponto = { x: number; y: number };

/** Linha em ângulos retos da entrega de uma até o começo da outra. */
export function caminhoDaSeta(de: Ponto, para: Ponto, alturaDaLinha: number): string {
  const folga = 8;
  if (para.x - de.x >= folga * 2) return `M${de.x} ${de.y}H${de.x + folga}V${para.y}H${para.x}`;
  // A outra começa antes: dá a volta pela divisa entre as linhas.
  const meio = de.y + (para.y >= de.y ? alturaDaLinha / 2 : -alturaDaLinha / 2);
  return `M${de.x} ${de.y}H${de.x + folga}V${meio}H${para.x - folga}V${para.y}H${para.x}`;
}
