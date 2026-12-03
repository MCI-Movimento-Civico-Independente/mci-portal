"use client";

import { useState, useTransition } from "react";
import { atualizarFotoAction, usarFotoAction } from "@/app/comunidade/acoes";

/** Perfil: usar a foto do Telegram nos avatares e buscá-la de novo quando mudar lá. */
export function FotoDoTelegram({ usando }: { usando: boolean }) {
  const [ligada, setLigada] = useState(usando);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const [pendente, iniciar] = useTransition();

  const agir = (fazer: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void) => {
    setErro(null);
    setFeito(false);
    iniciar(async () => {
      const r = await fazer();
      if (!r.ok) setErro(r.erro ?? "Algo deu errado. Tente de novo.");
      else {
        depois?.();
        setFeito(true);
      }
    });
  };

  return (
    <section className="flex flex-col gap-3 border-2 border-borda bg-cartao p-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
        <span>
          <span className="font-bold">Usar minha foto do Telegram</span>
          <span className="block text-xs text-suave">Desligado, a foto é apagada e aparecem só as iniciais.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={ligada}
          disabled={pendente}
          onChange={(e) => {
            const novo = e.target.checked;
            agir(() => usarFotoAction(novo), () => setLigada(novo));
          }}
          className="size-6 shrink-0 accent-[var(--marca)]"
        />
      </label>
      <button
        type="button"
        disabled={pendente || !ligada}
        onClick={() => agir(atualizarFotoAction)}
        className="rotulo min-h-11 self-start border-2 border-borda-forte px-3 text-[11px] font-bold hover:border-inverso disabled:opacity-50"
      >
        {pendente ? "Aguarde…" : "Atualizar foto"}
      </button>
      <p role={erro ? "alert" : "status"} className={`text-xs font-bold empty:hidden ${erro ? "text-marca-texto" : "text-verde-texto"}`}>
        {erro ?? (feito ? "Pronto." : "")}
      </p>
    </section>
  );
}
