"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Etiqueta que mostra um cartão ao passar o mouse, focar ou tocar. O cartão usa popover nativo
 * (fica por cima de tudo, inclusive da janela da tarefa).
 */
export function CartaoFlutuante({ etiqueta, className, aoAbrir, children }: { etiqueta: ReactNode; className: string; aoAbrir?: () => void; children: ReactNode }) {
  const id = useId();
  const botao = useRef<HTMLButtonElement>(null);
  const cartao = useRef<HTMLSpanElement>(null);
  const fechar = useRef(0);
  useEffect(() => () => window.clearTimeout(fechar.current), []);

  const abrir = () => {
    window.clearTimeout(fechar.current);
    const c = cartao.current;
    const r = botao.current?.getBoundingClientRect();
    if (!c || !r || c.matches(":popover-open")) return;
    aoAbrir?.();
    c.showPopover();
    c.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - c.offsetWidth - 8))}px`;
    c.style.top = `${r.bottom + 6 + c.offsetHeight > window.innerHeight ? Math.max(8, r.top - c.offsetHeight - 6) : r.bottom + 6}px`;
  };
  const agendarFechar = () => {
    window.clearTimeout(fechar.current);
    fechar.current = window.setTimeout(() => cartao.current?.matches(":popover-open") && cartao.current.hidePopover(), 180);
  };

  return (
    <>
      <button
        ref={botao}
        type="button"
        aria-describedby={id}
        onPointerEnter={(e) => e.pointerType === "mouse" && abrir()}
        onPointerLeave={(e) => e.pointerType === "mouse" && agendarFechar()}
        onFocus={abrir}
        onBlur={agendarFechar}
        onClick={abrir}
        className={className}
      >
        {etiqueta}
      </button>
      <span
        ref={cartao}
        id={id}
        popover="manual"
        onPointerEnter={() => window.clearTimeout(fechar.current)}
        onPointerLeave={agendarFechar}
        onFocus={() => window.clearTimeout(fechar.current)}
        onBlur={agendarFechar}
        className="fixed m-0 w-80 max-w-[calc(100vw-1rem)] border border-texto bg-menu p-4 text-left text-sm font-normal normal-case text-texto"
      >
        {children}
      </span>
    </>
  );
}
