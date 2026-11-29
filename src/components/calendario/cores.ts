import type { ItemCalendario } from "@/lib/calendario";

/**
 * Cor de cada item: a do status da tarefa; vermelho se atrasada; roxo para debate. Como o
 * vermelho é parecido com o laranja de "em revisão", a atrasada também muda de forma: marcador
 * redondo e "!" na barra.
 */
export function corDoItem(item: ItemCalendario): string {
  if (item.tipo === "debate") return "bg-roxo text-sobre-roxo";
  if (item.tipo === "reuniao") return item.cancelada ? "border border-dashed border-borda-forte bg-menu text-suave" : "bg-azul text-sobre-azul";
  if (item.atrasada) return "bg-absurdo text-sobre-absurdo";
  return {
    a_fazer: "bg-inverso text-sobre-inverso",
    em_andamento: "bg-ouro text-sobre-ouro",
    em_revisao: "bg-marca text-sobre-marca",
    concluida: "bg-verde text-sobre-verde",
  }[item.status];
}

export const ehAtrasada = (item: ItemCalendario) => item.tipo === "tarefa" && item.atrasada;

export const LEGENDA = [
  { rotulo: "A fazer", cor: "bg-inverso" },
  { rotulo: "Em andamento", cor: "bg-ouro" },
  { rotulo: "Em revisão", cor: "bg-marca" },
  { rotulo: "Concluída", cor: "bg-verde" },
  { rotulo: "Atrasada", cor: "bg-absurdo rounded-full" },
  { rotulo: "Debate", cor: "bg-roxo" },
  { rotulo: "Reunião", cor: "bg-azul" },
];
