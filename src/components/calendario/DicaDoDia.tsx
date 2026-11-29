"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { detalheDoItem, nomeDoDia, ordenarDoDia, type ItemCalendario } from "@/lib/calendario";
import { corDoItem, ehAtrasada } from "./cores";

/** Quantos itens cabem na dica; o resto é contado. */
const MAXIMO = 8;
/** Distância entre o cursor e a dica, e margem até a borda da janela. */
const FOLGA = 16;
const MARGEM = 8;

/**
 * Com o mouse sobre um dia (ou sobre uma barra, na coluna dele), mostra tudo o que há naquele
 * dia numa caixa que acompanha o cursor. No toque não aparece: lá a lista fica embaixo.
 * As semanas se identificam por `data-semana` com os sete dias separados por vírgula.
 */
export function ComDicaDoDia({ itens, children }: { itens: ItemCalendario[]; children: ReactNode }) {
  const [dia, setDia] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const cursor = useRef({ x: 0, y: 0 });

  /** Ao lado e abaixo do cursor; vira para o outro lado quando não cabe. */
  function posicionar() {
    const el = caixa.current;
    if (!el) return;
    const { x, y } = cursor.current;
    const { offsetWidth: largura, offsetHeight: altura } = el;
    const janela = document.documentElement.clientWidth;
    const esquerda = x + FOLGA + largura > janela - MARGEM ? x - FOLGA - largura : x + FOLGA;
    const topo = y + FOLGA + altura > window.innerHeight - MARGEM ? y - FOLGA - altura : y + FOLGA;
    el.style.transform = `translate(${Math.max(MARGEM, esquerda)}px, ${Math.max(MARGEM, topo)}px)`;
  }
  // Conteúdo novo muda o tamanho: reposiciona antes de aparecer na tela.
  useLayoutEffect(posicionar, [dia]);

  // Rolando a página o cursor muda de lugar sem se mexer: a dica some.
  useEffect(() => {
    if (!dia) return;
    const esconder = () => setDia(null);
    window.addEventListener("scroll", esconder, { passive: true });
    return () => window.removeEventListener("scroll", esconder);
  }, [dia]);

  function aoMover(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const semana = (e.target as Element).closest<HTMLElement>("[data-semana]");
    if (!semana) return setDia(null);
    const { left, width } = semana.getBoundingClientRect();
    // A coluna sob o cursor, também quando ele está sobre uma barra de vários dias.
    const coluna = Math.min(6, Math.max(0, Math.floor((e.clientX - left) / (width / 7))));
    cursor.current = { x: e.clientX, y: e.clientY };
    setDia(semana.dataset.semana!.split(",")[coluna]);
    posicionar();
  }

  const doDia = dia ? ordenarDoDia(itens, dia) : [];
  return (
    <div onPointerMove={aoMover} onPointerLeave={() => setDia(null)} onPointerDown={() => setDia(null)}>
      {children}
      {dia && doDia.length > 0 && (
        // Só para quem usa o mouse: o mesmo conteúdo está na lista do dia, embaixo da grade.
        <div ref={caixa} aria-hidden="true" data-dica className="pointer-events-none fixed left-0 top-0 z-50 w-72 border-2 border-inverso bg-menu p-3 text-texto">
          <p className="font-titulo text-sm font-extrabold uppercase tracking-tight">{nomeDoDia(dia)}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {doDia.slice(0, MAXIMO).map((item) => (
              <li key={`${item.tipo}-${item.id}`} className="flex gap-2">
                <span className={`mt-1 size-2.5 shrink-0 ${ehAtrasada(item) ? "rounded-full" : ""} ${corDoItem(item)}`} />
                <span className="min-w-0">
                  <span
                    className={`line-clamp-2 text-[13px] font-bold leading-snug ${
                      (item.tipo === "tarefa" && item.status === "concluida") || (item.tipo === "reuniao" && item.cancelada) ? "line-through" : ""
                    }`}
                  >
                    {item.titulo}
                  </span>
                  <span className={`block text-xs ${ehAtrasada(item) ? "font-bold text-marca-texto" : "text-suave"}`}>{detalheDoItem(item, dia)}</span>
                </span>
              </li>
            ))}
          </ul>
          {doDia.length > MAXIMO && <p className="rotulo mt-2 text-[10px] text-suave">Mais {doDia.length - MAXIMO}: clique no dia para ver todos</p>}
        </div>
      )}
    </div>
  );
}
