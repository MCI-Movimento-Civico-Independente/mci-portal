"use client";

import type { MouseEvent, PointerEvent } from "react";
import { LinkLocal } from "@/components/LinkLocal";
import { formaDe, type Modo, type Periodo } from "@/lib/cronograma";
import type { StatusTarefa } from "@/lib/tarefas-campos";

/** Cor da barra por status. Atrasada troca o preenchimento por contorno, para o texto se ler. */
export const COR_DO_STATUS: Record<StatusTarefa, string> = {
  a_fazer: "border border-borda-forte bg-sutil text-texto",
  em_andamento: "border border-ouro bg-ouro text-sobre-ouro",
  em_revisao: "border border-marca bg-marca text-sobre-marca",
  concluida: "border-2 border-suave bg-transparent text-suave",
};
export const ATRASADA = "border-2 border-marca-texto bg-superficie text-marca-texto";
/** Na barra atrasada, a cor do status fica numa faixa à esquerda. */
export const FAIXA: Record<StatusTarefa, string> = { a_fazer: "bg-sutil", em_andamento: "bg-ouro", em_revisao: "bg-marca", concluida: "" };

const ALCA = 8;
/** A partir desta largura as alças cabem dentro da barra, e o número também. */
const CABE = 34;

/** Uma tarefa na linha do tempo: barra (início → entrega) ou losango (só entrega). */
export function Marca({
  periodo,
  esquerda,
  largura,
  altura,
  sub,
  status,
  atrasada,
  pct,
  href,
  descricao,
  arrastavel,
  pegar,
  aoClicar,
}: {
  periodo: Periodo;
  /** Posição do primeiro dia e largura até o fim do último, em px. */
  esquerda: number;
  largura: number;
  /** Altura da linha. */
  altura: number;
  sub: boolean;
  status: StatusTarefa;
  atrasada: boolean;
  pct: number;
  href: string;
  descricao: string;
  arrastavel: boolean;
  pegar: (e: PointerEvent, modo: Modo) => void;
  aoClicar: (e: MouseEvent) => void;
}) {
  const forma = formaDe(periodo)!;
  const marco = forma === "marco";
  const lado = sub ? 11 : 15;
  // O losango fica no meio do dia da entrega; a área de clique é um pouco maior que ele.
  const area = marco ? { left: esquerda + largura / 2 - 12, width: 24 } : { left: esquerda, width: largura };
  const alturaDaBarra = sub ? 14 : 24;
  const topo = (altura - alturaDaBarra) / 2;
  const dentro = !marco && largura >= CABE;
  const cor = atrasada ? ATRASADA : COR_DO_STATUS[status];

  const alca = (modo: "inicio" | "fim") => {
    const left =
      modo === "inicio" ? (largura >= CABE ? esquerda : esquerda - ALCA) : largura >= CABE ? esquerda + largura - ALCA : esquerda + largura;
    return (
      <span
        aria-hidden="true"
        data-alca={modo}
        onPointerDown={(e) => pegar(e, modo)}
        title={modo === "inicio" ? "Arraste para mudar o início" : "Arraste para mudar a entrega"}
        className="group/alca pointer-events-auto absolute z-[6] flex cursor-ew-resize touch-none justify-center py-0.5"
        style={{ left, width: ALCA, top: topo, height: alturaDaBarra }}
      >
        <span className="h-full w-0.5 bg-texto opacity-0 group-hover/marca:opacity-40 group-hover/alca:opacity-100" />
      </span>
    );
  };

  return (
    <div className="group/marca pointer-events-none absolute inset-0">
      <LinkLocal
        href={href}
        aria-label={descricao}
        title={descricao}
        draggable={false}
        onClick={aoClicar}
        onPointerDown={arrastavel ? (e) => pegar(e, "mover") : undefined}
        className={`pointer-events-auto absolute top-0 flex h-full items-center ${arrastavel ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
        style={area}
      >
        {marco ? (
          <span
            data-forma="marco"
            className={`mx-auto block shrink-0 rotate-45 ${atrasada ? "border-2 border-marca-texto" : status === "concluida" ? "border-2 border-suave" : "border border-texto"} ${
              status === "concluida" ? "bg-superficie" : status === "a_fazer" ? "bg-sutil" : status === "em_andamento" ? "bg-ouro" : "bg-marca"
            }`}
            style={{ width: lado, height: lado }}
          />
        ) : (
          <span
            data-forma={forma}
            className={`relative flex w-full items-center justify-center overflow-hidden ${cor} ${forma === "aberta" ? "border-r-[3px]! border-r-texto! [border-right-style:dashed]!" : ""}`}
            style={{ height: alturaDaBarra }}
          >
            {atrasada && FAIXA[status] && <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${FAIXA[status]}`} />}
            {dentro && <span className={`relative font-mono font-bold leading-none ${sub ? "text-[9px]" : "text-[11px]"}`}>{pct}%</span>}
          </span>
        )}
      </LinkLocal>
      {!dentro && (
        // Sem espaço dentro, o número vai ao lado, por cima das setas.
        <span
          aria-hidden="true"
          className={`absolute z-[7] bg-superficie px-0.5 font-mono text-[10px] leading-4 ${atrasada ? "font-bold text-marca-texto" : "text-suave"}`}
          style={{ top: (altura - 16) / 2, left: marco ? esquerda + largura / 2 + 11 : esquerda + largura + (arrastavel ? ALCA + 2 : 3) }}
        >
          {pct}%
        </span>
      )}
      {arrastavel && forma === "barra" && alca("inicio")}
      {arrastavel && !marco && alca("fim")}
    </div>
  );
}
