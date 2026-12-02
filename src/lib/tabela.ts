// Contas da aba Tabela: colunas, filtros, ordem e exportação. Funções puras.
import { progressoDe } from "./progresso";
import { PRIORIDADE_OPCOES, STATUS_OPCOES } from "./tarefas-campos";

export type ChaveColuna = "codigo" | "titulo" | "grupo" | "solicitante" | "executor" | "prioridade" | "status" | "inicio" | "entrega" | "pct";

export const COLUNAS: { chave: ChaveColuna; rotulo: string; /** Não pode ser escondida. */ fixa?: boolean }[] = [
  { chave: "codigo", rotulo: "Código" },
  { chave: "titulo", rotulo: "Título", fixa: true },
  { chave: "grupo", rotulo: "Grupo" },
  { chave: "solicitante", rotulo: "Solicitante" },
  { chave: "executor", rotulo: "Executor" },
  { chave: "prioridade", rotulo: "Prioridade" },
  { chave: "status", rotulo: "Status" },
  { chave: "inicio", rotulo: "Início" },
  { chave: "entrega", rotulo: "Entrega" },
  { chave: "pct", rotulo: "%" },
];
export const TODAS_AS_COLUNAS = COLUNAS.map((c) => c.chave);

/** Só as chaves conhecidas, e o título sempre presente. Qualquer outra coisa volta ao padrão. */
export function colunasValidas(bruto: unknown): ChaveColuna[] {
  if (!Array.isArray(bruto)) return TODAS_AS_COLUNAS;
  const pedidas = new Set(bruto.filter((c): c is string => typeof c === "string"));
  pedidas.add("titulo");
  return TODAS_AS_COLUNAS.filter((c) => pedidas.has(c));
}

export type Ordem = { coluna: ChaveColuna; direcao: "asc" | "desc" } | null;
export type Agrupar = "nenhum" | "grupo" | "status";

export type FiltrosDaTabela = { busca: string; grupo: string; executor: string; status: string; prioridade: string; atrasadas: boolean };
export const SEM_FILTROS: FiltrosDaTabela = { busca: "", grupo: "", executor: "", status: "", prioridade: "", atrasadas: false };
export const filtrandoTabela = (f: FiltrosDaTabela) => JSON.stringify(f) !== JSON.stringify(SEM_FILTROS);

export type Linha = {
  id: string;
  numero: number;
  titulo: string;
  status: string;
  prioridade: string | null;
  data_inicio: string | null;
  prazo: string | null;
  grupo_id: string | null;
  solicitante_id: string | null;
  responsavel_id: string | null;
  executores_extra: string[];
  solicitante: { nome: string | null } | null;
  responsavel: { nome: string | null } | null;
  subtarefas: Linha[];
};

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function passaNosFiltros(t: Linha, f: FiltrosDaTabela, hoje: string): boolean {
  if (f.grupo && t.grupo_id !== f.grupo) return false;
  if (f.status && t.status !== f.status) return false;
  if (f.prioridade && (t.prioridade ?? "") !== f.prioridade) return false;
  if (f.executor) {
    const executores = [t.responsavel_id, ...(t.executores_extra ?? [])].filter(Boolean);
    if (f.executor === "ninguem" ? executores.length > 0 : !executores.includes(f.executor)) return false;
  }
  if (f.atrasadas && !(t.status !== "concluida" && !!t.prazo && t.prazo < hoje)) return false;
  const busca = semAcento(f.busca.trim());
  if (busca && !semAcento(`T-${t.numero} ${t.titulo}`).includes(busca)) return false;
  return true;
}

export type TarefaFiltrada<T extends Linha = Linha> = { tarefa: T; subtarefas: T[]; /** Aparece só por causa de uma subtarefa. */ porSubtarefa: boolean };

/** Tarefa que passa, ou que tem subtarefa que passa (a tarefa aparece com só essas). */
export function filtrar<T extends Linha>(tarefas: T[], f: FiltrosDaTabela, hoje: string): TarefaFiltrada<T>[] {
  if (!filtrandoTabela(f)) return tarefas.map((tarefa) => ({ tarefa, subtarefas: tarefa.subtarefas as T[], porSubtarefa: false }));
  return tarefas.flatMap((tarefa): TarefaFiltrada<T>[] => {
    if (passaNosFiltros(tarefa, f, hoje)) return [{ tarefa, subtarefas: tarefa.subtarefas as T[], porSubtarefa: false }];
    const subtarefas = (tarefa.subtarefas as T[]).filter((s) => passaNosFiltros(s, f, hoje));
    // Grupo é da tarefa: filtrar por grupo não pode trazer a subtarefa de outro.
    return subtarefas.length && !f.grupo ? [{ tarefa, subtarefas, porSubtarefa: true }] : [];
  });
}

const comparar = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" });
/** Datas vazias vão sempre para o fim. */
const vazioNoFim = (a: string | null, b: string | null, direcao: 1 | -1) => (a === b ? 0 : !a ? 1 : !b ? -1 : direcao * comparar(a, b));

type Contexto = { ordemDoGrupo: Map<string, number> };

export function ordenar<T extends { tarefa: Linha }>(itens: T[], ordem: Ordem, { ordemDoGrupo }: Contexto): T[] {
  if (!ordem) return itens;
  const d = ordem.direcao === "asc" ? 1 : -1;
  const peso = (lista: { valor: string }[], v: string | null) => {
    const i = lista.findIndex((o) => o.valor === (v ?? ""));
    return i < 0 ? lista.length : i;
  };
  const chave = (t: Linha): number | string | null => {
    switch (ordem.coluna) {
      case "codigo":
        return t.numero;
      case "titulo":
        return t.titulo;
      case "grupo":
        return t.grupo_id ? (ordemDoGrupo.get(t.grupo_id) ?? 9999) : 9999;
      case "solicitante":
        return t.solicitante?.nome?.trim() || null;
      case "executor":
        return t.responsavel?.nome?.trim() || null;
      case "prioridade":
        return peso(PRIORIDADE_OPCOES, t.prioridade);
      case "status":
        return peso(STATUS_OPCOES, t.status);
      case "inicio":
        return t.data_inicio;
      case "entrega":
        return t.prazo;
      case "pct":
        return progressoDe([t]).pct;
    }
  };
  return [...itens].sort((a, b) => {
    const [x, y] = [chave(a.tarefa), chave(b.tarefa)];
    if (typeof x === "number" && typeof y === "number") return (x - y) * d || a.tarefa.numero - b.tarefa.numero;
    // Texto e datas: vazios no fim em qualquer direção.
    return vazioNoFim(x as string | null, y as string | null, d) || a.tarefa.numero - b.tarefa.numero;
  });
}

export type Bloco<T> = { chave: string; rotulo: string; cor?: string; itens: T[] };

/** Agrupa mantendo a ordem de dentro. Blocos na ordem dos grupos do quadro ou dos status. */
export function agruparPor<T extends { tarefa: Linha }>(
  itens: T[],
  como: Agrupar,
  grupos: { id: string; nome: string; cor: string }[],
): Bloco<T>[] {
  if (como === "nenhum") return [{ chave: "todas", rotulo: "", itens }];
  if (como === "status") {
    return STATUS_OPCOES.map((o) => ({ chave: o.valor, rotulo: o.rotulo, itens: itens.filter((i) => i.tarefa.status === o.valor) })).filter((b) => b.itens.length);
  }
  const blocos: Bloco<T>[] = grupos.map((g) => ({ chave: g.id, rotulo: g.nome, cor: g.cor, itens: itens.filter((i) => i.tarefa.grupo_id === g.id) }));
  const sem = itens.filter((i) => !i.tarefa.grupo_id || !grupos.some((g) => g.id === i.tarefa.grupo_id));
  if (sem.length) blocos.push({ chave: "sem-grupo", rotulo: "Sem grupo", itens: sem });
  return blocos.filter((b) => b.itens.length);
}

/** Texto de célula de CSV: aspas dobradas e proteção contra fórmula (=, +, -, @) ao abrir no Excel. */
export function celulaCsv(valor: string | number | null | undefined): string {
  let t = valor == null ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n\r,]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

/** CSV (separador ";", como o Excel em português espera) das linhas que a pessoa está vendo. */
export function montarCsv(
  linhas: { tarefa: Linha; sub: boolean; paiNumero?: number }[],
  colunas: ChaveColuna[],
  rotulos: { grupo: (id: string | null) => string; pessoa: (id: string | null) => string },
): string {
  const cabecalho = ["Tipo", ...colunas.map((c) => COLUNAS.find((x) => x.chave === c)!.rotulo)];
  const valor = (t: Linha, c: ChaveColuna, sub: boolean): string | number => {
    switch (c) {
      case "codigo":
        return `T-${t.numero}`;
      case "titulo":
        return t.titulo;
      case "grupo":
        return sub ? "" : rotulos.grupo(t.grupo_id);
      case "solicitante":
        return rotulos.pessoa(t.solicitante_id);
      case "executor":
        return [t.responsavel_id, ...(t.executores_extra ?? [])].filter((i): i is string => !!i).map((i) => rotulos.pessoa(i)).join(", ");
      case "prioridade":
        return PRIORIDADE_OPCOES.find((o) => o.valor === (t.prioridade ?? ""))?.rotulo.replace("—", "") ?? "";
      case "status":
        return STATUS_OPCOES.find((o) => o.valor === t.status)?.rotulo ?? t.status;
      case "inicio":
        return dataBr(t.data_inicio);
      case "entrega":
        return dataBr(t.prazo);
      case "pct":
        return `${sub ? (t.status === "concluida" ? 100 : 0) : progressoDe([t]).pct}%`;
    }
  };
  const corpo = linhas.map(({ tarefa, sub }) => [sub ? "Subtarefa" : "Tarefa", ...colunas.map((c) => valor(tarefa, c, sub))]);
  // BOM para o Excel reconhecer os acentos (UTF-8).
  return "﻿" + [cabecalho, ...corpo].map((l) => l.map(celulaCsv).join(";")).join("\r\n");
}
