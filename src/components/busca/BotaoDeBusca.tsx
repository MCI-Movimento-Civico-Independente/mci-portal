"use client";

import { useSyncExternalStore } from "react";
import { TbSearch } from "react-icons/tb";
import { EVENTO_ABRIR_BUSCA } from "./BuscaGlobal";

const abrir = () => window.dispatchEvent(new Event(EVENTO_ABRIR_BUSCA));
const semAssinatura = () => () => {};
const teclaDoSistema = () => (/mac|iphone|ipad/i.test(navigator.platform) ? "⌘K" : "Ctrl K");

/** Botão da barra superior que abre a busca global. `compacto`: só o ícone (celular). */
export function BotaoDeBusca({ compacto = false, className = "" }: { compacto?: boolean; className?: string }) {
  const tecla = useSyncExternalStore(semAssinatura, teclaDoSistema, () => "Ctrl K");
  if (compacto) {
    return (
      <button type="button" onClick={abrir} aria-label="Buscar" className={className}>
        <TbSearch size={20} aria-hidden="true" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={abrir}
      aria-keyshortcuts="Control+K Meta+K"
      className={`relative flex min-h-11 w-full max-w-[520px] flex-1 items-center border-2 border-borda-forte bg-superficie pl-10 pr-3 text-left text-sm text-suave hover:border-texto focus-visible:border-marca-texto ${className}`}
    >
      <TbSearch size={17} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
      <span className="min-w-0 flex-1 truncate">Buscar tarefas, projetos, documentos, pessoas</span>
      <kbd className="rotulo shrink-0 border border-borda px-1.5 py-0.5 text-[10px]">{tecla}</kbd>
    </button>
  );
}
