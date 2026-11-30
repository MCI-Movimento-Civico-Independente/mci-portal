"use client";

import { useEffect, useRef } from "react";

/** Caixa que seleciona várias linhas de uma vez; fica no meio-termo quando só parte está marcada. */
export function CaixaDeSelecao({
  marcadas,
  total,
  aoMudar,
  rotulo,
}: {
  marcadas: number;
  total: number;
  aoMudar: (marcar: boolean) => void;
  rotulo: string;
}) {
  const caixa = useRef<HTMLInputElement>(null);
  // O navegador desfaz o meio-termo a cada clique, por isso é reaplicado sempre.
  useEffect(() => {
    if (caixa.current) caixa.current.indeterminate = marcadas > 0 && marcadas < total;
  });
  return (
    <input
      ref={caixa}
      type="checkbox"
      aria-label={rotulo}
      checked={total > 0 && marcadas === total}
      disabled={total === 0}
      onChange={(e) => aoMudar(e.target.checked)}
      className="size-4 shrink-0 accent-marca"
    />
  );
}

/** Caixa de uma linha: avisa se o clique veio com Shift (seleção de intervalo). */
export function CaixaDaLinha({ marcada, alternar, rotulo }: { marcada: boolean; alternar: (intervalo: boolean) => void; rotulo: string }) {
  return (
    <input
      type="checkbox"
      checked={marcada}
      aria-label={rotulo}
      // Com Shift, o clique não deve selecionar o texto da página.
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
      onChange={(e) => alternar((e.nativeEvent as MouseEvent).shiftKey === true)}
      className="size-4 shrink-0 accent-marca"
    />
  );
}
