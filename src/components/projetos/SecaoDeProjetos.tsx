"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ANCORA_PROJETOS } from "./ancora";

/**
 * Lista de projetos abaixo dos comitês. Quem chega clicando num comitê (endereço terminado em
 * "#projetos") é levado até ela. O "#projetos" sai do endereço em seguida, para voltar a esta
 * tela depois não rolar de novo.
 */
export function SecaoDeProjetos({ comite, rotuladaPor, children }: { comite: string | undefined; rotuladaPor: string; children: ReactNode }) {
  const secao = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash !== `#${ANCORA_PROJETOS}`) return;
    // Um quadro de espera: a tela pode ter acabado de aparecer.
    const quadro = requestAnimationFrame(() => {
      const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      secao.current?.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    });
    return () => cancelAnimationFrame(quadro);
  }, [comite]);

  return (
    <section ref={secao} aria-labelledby={rotuladaPor} className="flex scroll-mt-24 flex-col gap-4">
      {children}
    </section>
  );
}
