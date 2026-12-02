"use client";

import { useState, useTransition } from "react";
import { presencaAction } from "@/app/comunidade/acoes";
import type { Debate } from "@/lib/comunidade/dados";
import type { AvisoDoXp, Resultado } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });

type Falha = Extract<Resultado, { ok: false }>;

/** Debate da agenda. Os próximos têm "Quero participar"; os anteriores só mostram o que foi. */
export function CartaoDebate({ debate, passado = false, destaque = false }: { debate: Debate; passado?: boolean; destaque?: boolean }) {
  const [vou, setVou] = useState(debate.vou);
  const [confirmados, setConfirmados] = useState(debate.confirmados);
  const [xp, setXp] = useState<AvisoDoXp | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  function participar() {
    if (pendente || vou) return;
    setFalha(null);
    iniciar(async () => {
      const r = await presencaAction(debate.id).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      if (!r.jaConfirmado) setConfirmados((n) => n + 1);
      setVou(true);
      setXp(r.xp);
    });
  }

  return (
    <article className={`flex flex-col gap-3 border-2 p-4 md:p-5 ${destaque ? "border-inverso bg-bloco text-sobre-bloco" : "border-borda bg-superficie"}`}>
      <p className={`rotulo ${destaque ? "text-ouro" : "text-suave"}`}>{quando(debate.data_hora)}</p>
      <h3 className="font-impacto text-2xl uppercase leading-tight">{debate.titulo}</h3>
      {debate.descricao && <p className={`text-sm ${destaque ? "text-sobre-bloco/80" : "text-suave"}`}>{debate.descricao}</p>}
      {!passado && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={participar}
            disabled={pendente || vou}
            className={`rotulo min-h-11 border-2 px-4 font-bold disabled:opacity-100 ${
              vou ? "border-verde bg-verde text-sobre-verde" : "border-marca bg-marca text-sobre-marca hover:border-ouro hover:bg-ouro hover:text-sobre-ouro disabled:opacity-60"
            }`}
          >
            {vou ? "Presença confirmada ✓" : pendente ? "Confirmando…" : "Quero participar"}
          </button>
          {confirmados > 0 && <span className={`rotulo ${destaque ? "text-sobre-bloco/70" : "text-suave"}`}>{confirmados === 1 ? "1 confirmado" : `${confirmados} confirmados`}</span>}
        </div>
      )}
      {passado && confirmados > 0 && <p className="rotulo text-suave">{confirmados === 1 ? "1 participante" : `${confirmados} participantes`}</p>}
      <AvisoDeXp xp={xp} />
      {falha && <MensagemDeFalha {...falha} />}
    </article>
  );
}
