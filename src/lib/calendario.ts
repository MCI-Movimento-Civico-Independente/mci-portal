// Datas e montagem do calendário. Funções puras, usadas na tela e no servidor: as datas são
// sempre "AAAA-MM-DD" (dia em Brasília) e as contas são feitas em UTC, sem fuso no meio.
import { STATUS_OPCOES, type StatusTarefa } from "./tarefas-campos";

export type ItemTarefa = {
  tipo: "tarefa";
  id: string;
  numero: number;
  titulo: string;
  /** Primeiro e último dia em que aparece. */
  de: string;
  ate: string;
  dataInicio: string | null;
  prazo: string | null;
  status: StatusTarefa;
  atrasada: boolean;
  /** Projeto e, nas subtarefas, o título da tarefa original. */
  contexto: string;
  executores: string[];
};

export type ItemDebate = {
  tipo: "debate";
  id: string;
  titulo: string;
  de: string;
  ate: string;
  /** "19:00" em Brasília. */
  hora: string;
  descricao: string | null;
  /** Falso enquanto o bot ainda não publicou no grupo. */
  publicado: boolean;
};

export type ItemReuniao = {
  tipo: "reuniao";
  id: string;
  titulo: string;
  de: string;
  ate: string;
  /** Início e fim, "19:00", em Brasília. */
  hora: string;
  fim: string;
  local: string | null;
  cancelada: boolean;
  encerrada: boolean;
  /** Resposta de quem está vendo; null se não foi convidado. */
  minha: "pendente" | "vou" | "nao_vou" | null;
  confirmados: number;
  convidados: number;
};

export type ItemCalendario = ItemTarefa | ItemDebate | ItemReuniao;

const DIA_MS = 24 * 60 * 60 * 1000;
const emUtc = (dia: string) => Date.parse(`${dia}T12:00:00Z`);
const deUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const somarDias = (dia: string, quantos: number) => deUtc(emUtc(dia) + quantos * DIA_MS);
export const diasEntre = (a: string, b: string) => Math.round((emUtc(b) - emUtc(a)) / DIA_MS);

export const mesValido = (mes: unknown): mes is string => typeof mes === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(mes);

export function somarMeses(mes: string, quantos: number): string {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, m - 1 + quantos, 1)).toISOString().slice(0, 7);
}

/** Semanas (de segunda a domingo) que cobrem o mês. */
export function semanasDoMes(mes: string): string[][] {
  const primeiro = `${mes}-01`;
  const diaDaSemana = (new Date(emUtc(primeiro)).getUTCDay() + 6) % 7; // 0 = segunda
  const semanas: string[][] = [];
  for (let inicio = somarDias(primeiro, -diaDaSemana); inicio.slice(0, 7) <= mes; inicio = somarDias(inicio, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(inicio, i)));
  }
  return semanas;
}

const formatar = (dia: string, opcoes: Intl.DateTimeFormatOptions) =>
  new Date(emUtc(dia)).toLocaleDateString("pt-BR", { ...opcoes, timeZone: "UTC" });
const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Novembro de 2026". */
export const nomeDoMes = (mes: string) => comMaiuscula(formatar(`${mes}-01`, { month: "long", year: "numeric" }));
/** "Domingo, 29 de novembro". */
export const nomeDoDia = (dia: string) => comMaiuscula(formatar(dia, { weekday: "long", day: "numeric", month: "long" }));
/** "29/11". */
export const diaCurto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * Quando é o item, em uma linha: o período da tarefa (do início à conclusão), o horário da
 * reunião ou o do debate. O ano só aparece quando não é o do dia que se está olhando.
 */
export function detalheDoItem(item: ItemCalendario, dia: string): string {
  if (item.tipo === "debate") return `Debate · às ${item.hora}${item.publicado ? "" : " · ainda não publicado"}`;
  if (item.tipo === "reuniao") {
    return ["Reunião", `das ${item.hora} às ${item.fim}`, item.local, item.cancelada ? "cancelada" : null].filter(Boolean).join(" · ");
  }
  const data = (d: string) => (d.slice(0, 4) === dia.slice(0, 4) ? diaCurto(d) : `${diaCurto(d)}/${d.slice(0, 4)}`);
  const quando =
    item.de !== item.ate ? `De ${data(item.de)} até ${data(item.ate)}` : item.prazo ? `Conclusão em ${data(item.ate)}` : `Começa em ${data(item.de)}, sem data de conclusão`;
  const status = STATUS_OPCOES.find((o) => o.valor === item.status)?.rotulo;
  return [quando, status, item.atrasada ? "atrasada" : null].filter(Boolean).join(" · ");
}

export const noDia = (item: ItemCalendario, dia: string) => item.de <= dia && dia <= item.ate;

/** No dia: reuniões e debates por horário; depois o que vence no dia, o atrasado e o resto. */
export function ordenarDoDia(itens: ItemCalendario[], dia: string): ItemCalendario[] {
  const peso = (i: ItemCalendario) => (i.tipo !== "tarefa" ? 0 : i.prazo === dia ? 1 : i.atrasada ? 2 : i.status === "concluida" ? 4 : 3);
  const horario = (i: ItemCalendario) => (i.tipo === "tarefa" ? "" : i.hora);
  return itens
    .filter((i) => noDia(i, dia))
    .sort((a, b) => peso(a) - peso(b) || horario(a).localeCompare(horario(b)) || a.titulo.localeCompare(b.titulo, "pt-BR"));
}

export type Faixa = {
  item: ItemCalendario;
  /** Coluna de 0 (segunda) a 6 e quantos dias ocupa nesta semana. */
  coluna: number;
  dias: number;
  linha: number;
  continuaAntes: boolean;
  continuaDepois: boolean;
};

/**
 * Barras de uma semana, cada uma na primeira linha livre. O que passa de `maxLinhas` fica
 * contado em `escondidos`, por dia.
 */
export function faixasDaSemana(itens: ItemCalendario[], semana: string[], maxLinhas: number): { faixas: Faixa[]; escondidos: number[] } {
  const [segunda, domingo] = [semana[0], semana[6]];
  const naSemana = itens
    .filter((i) => i.de <= domingo && i.ate >= segunda)
    .map((item) => {
      const de = item.de < segunda ? segunda : item.de;
      const ate = item.ate > domingo ? domingo : item.ate;
      return { item, coluna: diasEntre(segunda, de), dias: diasEntre(de, ate) + 1 };
    })
    // Quem começa antes e dura mais ocupa as primeiras linhas.
    .sort((a, b) => a.coluna - b.coluna || b.dias - a.dias || a.item.titulo.localeCompare(b.item.titulo, "pt-BR"));

  const faixas: Faixa[] = [];
  const escondidos = [0, 0, 0, 0, 0, 0, 0];
  const livreEm: number[] = []; // primeira coluna livre de cada linha
  for (const f of naSemana) {
    let linha = livreEm.findIndex((coluna) => coluna <= f.coluna);
    if (linha < 0) linha = livreEm.length;
    if (linha >= maxLinhas) {
      for (let c = f.coluna; c < f.coluna + f.dias; c++) escondidos[c]++;
      continue;
    }
    livreEm[linha] = f.coluna + f.dias;
    faixas.push({ ...f, linha, continuaAntes: f.item.de < segunda, continuaDepois: f.item.ate > domingo });
  }
  return { faixas, escondidos };
}
