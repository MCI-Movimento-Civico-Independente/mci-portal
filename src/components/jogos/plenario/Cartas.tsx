"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Carcara, Estrela } from "../Carcara";

// As cartas do Plenário do Absurdo. Cores fixas (não mudam com o tema), como cartas de verdade:
// identidade do MCI, minimalista: pauta grafite, resposta branca, verso branco com o carcará.
// Tamanhos: "mao" (na mão de cartas, acompanha a tela) e "mesa" (no palco da mesa, em px do palco).

const LACUNA = "____";

/**
 * Encolhe a fonte do texto até ele caber na carta (cartas muito longas).
 * Parte do tamanho da classe CSS e desce de meio em meio pixel até o mínimo.
 */
function useCaberNaCarta<T extends HTMLElement>(chave: string, minimo = 10) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ajustar = () => {
      el.style.fontSize = "";
      let tamanho = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollHeight > el.clientHeight + 1 && tamanho > minimo) {
        tamanho -= 0.5;
        el.style.fontSize = `${tamanho}px`;
      }
    };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(el.parentElement ?? el);
    return () => observador.disconnect();
  }, [chave, minimo]);
  return ref;
}

/** Texto da pauta com as lacunas; se houver respostas, entram no lugar das lacunas, destacadas. */
export function TextoDaPauta({ texto, respostas }: { texto: string; respostas?: (string | null)[] | null }) {
  const partes = texto.split(LACUNA);
  const saida: ReactNode[] = [];
  partes.forEach((parte, i) => {
    saida.push(<span key={`t${i}`}>{parte}</span>);
    if (i < partes.length - 1) {
      const r = respostas?.[i];
      saida.push(
        r ? (
          <span key={`r${i}`} className="bg-[#C7AC00] px-1 text-[#2A2A22] [box-decoration-break:clone]">
            {r.replace(/\.$/, "")}
          </span>
        ) : (
          <span key={`l${i}`} className="inline-block w-[3.2em] border-b-2 border-current align-baseline" aria-label="lacuna" />
        ),
      );
    }
  });
  return <>{saida}</>;
}

/** Rodapé das cartas: o carcará pequeno e o nome do jogo. */
function Assinatura({ escura }: { escura?: boolean }) {
  return (
    <span className={`flex items-center gap-1.5 ${escura ? "text-[#ECEEF3]/70" : "text-[#2A2A22]/60"}`}>
      <Carcara estrela={false} className="size-5 shrink-0" />
      <span className="rotulo text-[8px] leading-tight">Plenário do Absurdo</span>
    </span>
  );
}

/** A pauta, sempre no palco da mesa. */
export function CartaPauta({ texto, respostas, alvo, rotulo }: { texto: string; respostas?: (string | null)[] | null; alvo?: boolean; rotulo?: string }) {
  const longo = texto.length + (respostas?.join("").length ?? 0) > 110;
  const ref = useCaberNaCarta<HTMLParagraphElement>(`${texto}|${respostas?.join("|") ?? ""}`);
  return (
    <div
      className={`relative flex h-[280px] w-[200px] shrink-0 flex-col justify-between bg-[#2A2A22] p-4 text-[#ECEEF3] transition-[outline-color] ${
        alvo ? "outline-[6px] outline-offset-4 outline-[#EB3C11]" : "outline-0 outline-transparent"
      }`}
    >
      <Estrela className="absolute right-3 top-3 size-3.5" />
      <p ref={ref} className={`min-h-0 flex-1 overflow-hidden whitespace-pre-line pr-3 font-bold leading-snug ${longo ? "text-[17px]" : "text-[21px]"}`}>
        <TextoDaPauta texto={texto} respostas={respostas} />
      </p>
      {rotulo ? <span className="rotulo text-[10px] text-[#C7AC00]">{rotulo}</span> : <Assinatura escura />}
    </div>
  );
}

const TAMANHO_RESPOSTA = {
  mao: "h-32 w-[5.5rem] p-2.5 text-[12px] @min-[768px]:h-40 @min-[768px]:w-[6.5rem] @min-[768px]:text-[13px]",
  mesa: "h-[150px] w-[108px] p-2.5 text-[13.5px]",
  pauta: "h-[280px] w-[200px] p-4 text-[19px] leading-snug",
};

export function CartaResposta({ texto, destaque, tamanho = "mao" }: { texto: string; destaque?: boolean; tamanho?: keyof typeof TAMANHO_RESPOSTA }) {
  const ref = useCaberNaCarta<HTMLSpanElement>(texto, 8);
  return (
    <div
      className={`flex shrink-0 flex-col justify-between border-2 bg-white text-left font-bold leading-tight text-[#2A2A22] ${TAMANHO_RESPOSTA[tamanho]} ${
        destaque ? "border-[#EB3C11] outline-4 outline-[#C7AC00]" : "border-[#2A2A22]/15"
      }`}
    >
      <span ref={ref} className="mb-1 min-h-0 flex-1 overflow-hidden whitespace-pre-line">
        {texto}
      </span>
      <Assinatura />
    </div>
  );
}

/** Verso da pauta: grafite com o carcará, para quando a pauta ainda não pode ser vista. */
export function VersoDaPauta({ texto }: { texto?: string }) {
  return (
    <div className="flex h-[280px] w-[200px] shrink-0 flex-col items-center justify-center gap-3 bg-[#2A2A22] p-4 text-center text-[#ECEEF3]">
      <Carcara className="w-24" />
      <span className="font-impacto text-2xl uppercase leading-none">Plenário do Absurdo</span>
      {texto && <span className="animate-pulse text-[14px] text-[#C7AC00]">{texto}</span>}
    </div>
  );
}

/** Verso das cartas de resposta: branco, com o carcará e o nome do jogo. */
export function VersoDaCarta({ quantidade, tamanho = "mesa" }: { quantidade?: number; tamanho?: keyof typeof TAMANHO_RESPOSTA }) {
  return (
    <div className={`relative flex shrink-0 flex-col items-center justify-center gap-2 border-2 border-[#2A2A22]/15 bg-white text-[#2A2A22] ${TAMANHO_RESPOSTA[tamanho]}`}>
      <Carcara className="w-3/5" />
      <span className="font-impacto text-center text-[13px] uppercase leading-none tracking-wide">Plenário do Absurdo</span>
      {quantidade && quantidade > 1 ? <span className="rotulo absolute bottom-2 bg-[#2A2A22] px-1 text-[9px] font-bold text-white">{quantidade} cartas</span> : null}
    </div>
  );
}
