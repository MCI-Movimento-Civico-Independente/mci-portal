"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Seleção de várias linhas: Shift+clique pega o intervalo desde o último clique e Esc limpa.
 * `existentes` são as linhas que há, na ordem da tela; `visiveis`, as que aparecem agora
 * (o intervalo só passa por elas).
 */
export function useSelecao(existentes: string[], visiveis: string[] = existentes) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const ancora = useRef<string | null>(null);
  // Quem deixou de existir sai da conta.
  const ids = existentes.filter((id) => marcadas.has(id));
  const temSelecao = ids.length > 0;

  function definir(alvos: string[], marcar: boolean) {
    setMarcadas((atual) => {
      const novo = new Set(atual);
      for (const id of alvos) {
        if (marcar) novo.add(id);
        else novo.delete(id);
      }
      return novo;
    });
  }

  function alternar(id: string, intervalo = false) {
    const marcar = !marcadas.has(id);
    let alvos = [id];
    if (intervalo && ancora.current) {
      const de = visiveis.indexOf(ancora.current);
      const ate = visiveis.indexOf(id);
      if (de >= 0 && ate >= 0) alvos = visiveis.slice(Math.min(de, ate), Math.max(de, ate) + 1);
    }
    ancora.current = id;
    definir(alvos, marcar);
  }

  const limpar = () => setMarcadas(new Set());

  useEffect(() => {
    if (!temSelecao) return;
    function tecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // Digitando, o Esc cancela a edição; com janela, menu ou calendário abertos, ele os fecha.
      if ((e.target as HTMLElement).closest?.("input:not([type=checkbox]), textarea, [contenteditable=true]")) return;
      if (document.querySelector("dialog[open], [popover]:not([popover=manual]):popover-open")) return;
      setMarcadas(new Set());
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [temSelecao]);

  return { ids, marcada: (id: string) => marcadas.has(id), alternar, definir, limpar };
}
