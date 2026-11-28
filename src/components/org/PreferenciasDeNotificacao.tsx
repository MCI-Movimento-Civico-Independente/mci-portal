"use client";

import { useState, useTransition } from "react";
import { salvarPreferenciaAction } from "@/app/org/notificacoes/acoes";
import { TIPOS, type Preferencias, type TipoNotificacao } from "@/lib/notificacoes/tipos";

function Interruptor({ rotulo, ligado, aoMudar }: { rotulo: string; ligado: boolean; aoMudar: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} onClick={aoMudar} className="group flex min-h-11 w-16 items-center justify-center">
      <span className="flex h-6 w-11 items-center border-2 border-inverso bg-menu p-0.5 group-aria-checked:justify-end group-aria-checked:bg-verde">
        <span className="block size-4 bg-inverso group-aria-checked:bg-sobre-verde" />
      </span>
    </button>
  );
}

/** Interruptores de portal e Telegram para cada tipo. Salva na hora. */
export function PreferenciasDeNotificacao({ iniciais }: { iniciais: Preferencias }) {
  const [prefs, setPrefs] = useState(iniciais);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function mudar(tipo: TipoNotificacao, canal: "portal" | "telegram") {
    const antes = prefs[tipo];
    const novo = { ...antes, [canal]: !antes[canal] };
    setPrefs((p) => ({ ...p, [tipo]: novo }));
    setErro(null);
    iniciar(async () => {
      const r = await salvarPreferenciaAction(tipo, novo.portal, novo.telegram).catch(() => ({ erro: "Não deu para salvar. Tente de novo." }));
      if (r.erro) {
        setErro(r.erro);
        setPrefs((p) => ({ ...p, [tipo]: antes }));
      }
    });
  }

  return (
    <div className="max-w-2xl">
      <div className="rotulo flex items-center justify-end gap-2 border-b border-texto pb-2 text-suave">
        <span className="w-16 text-center">Portal</span>
        <span className="w-16 text-center">Telegram</span>
      </div>
      {TIPOS.map((t) => (
        <div key={t.tipo} className="flex items-center gap-2 border-b border-borda py-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{t.rotulo}</p>
            <p className="text-[13px] text-suave">{t.descricao}</p>
          </div>
          <Interruptor rotulo={`${t.rotulo} no portal`} ligado={prefs[t.tipo].portal} aoMudar={() => mudar(t.tipo, "portal")} />
          <Interruptor rotulo={`${t.rotulo} no Telegram`} ligado={prefs[t.tipo].telegram} aoMudar={() => mudar(t.tipo, "telegram")} />
        </div>
      ))}
      {erro && (
        <p role="alert" className="mt-3 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
      <p className="mt-3 text-xs text-suave">O aviso no Telegram chega pelo bot Carcará, para quem tem o Telegram vinculado à conta.</p>
    </div>
  );
}
