"use client";

import { useState, useTransition } from "react";
import { presencaAction } from "@/app/comunidade/acoes";
import type { Debate } from "@/lib/comunidade/dados";
import type { AvisoDoXp, Resultado } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

const FUSO = "America/Sao_Paulo";
const partes = (iso: string) => {
  const d = new Date(iso);
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("pt-BR", { timeZone: FUSO, ...o });
  return {
    dia: f({ day: "2-digit" }),
    mes: f({ month: "short" }).replace(".", "").toUpperCase(),
    quando: `${f({ weekday: "short" }).replace(".", "")} ${f({ hour: "2-digit", minute: "2-digit" }).replace(":00", "H").replace(":", "H")}`.toUpperCase(),
  };
};

type Falha = Extract<Resultado, { ok: false }>;

/** Debate da agenda: bloco da data, tema e, nos próximos, a barra "Quero participar". */
export function CartaoDebate({ debate, passado = false, xp: valorDoXp = 0 }: { debate: Debate; passado?: boolean; xp?: number }) {
  const [vou, setVou] = useState(debate.vou);
  const [confirmados, setConfirmados] = useState(debate.confirmados);
  const [xp, setXp] = useState<AvisoDoXp | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();
  const p = partes(debate.data_hora);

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
    <article className="flex flex-col border-2 border-borda bg-cartao">
      <div className="flex">
        <div className="relative isolate flex w-20 shrink-0 flex-col justify-end overflow-hidden bg-marca p-2.5 text-sobre-marca md:w-24">
          <div aria-hidden="true" className="meio-tom absolute inset-0 -z-10 opacity-30" />
          <span className="font-impacto text-4xl leading-none md:text-5xl">{p.dia}</span>
          <span className="font-impacto text-base leading-tight">{p.mes}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-4">
          <p className={`rotulo text-[10px] font-bold ${passado ? "text-suave" : "text-marca-texto"}`}>{passado ? `Debate · ${p.quando}` : `Próximo debate · ${p.quando}`}</p>
          <h3 className="break-words font-impacto text-2xl uppercase leading-tight">{debate.titulo}</h3>
          {debate.descricao && <p className="line-clamp-3 text-sm text-suave">{debate.descricao}</p>}
          {confirmados > 0 && <p className="text-sm text-suave">{confirmados === 1 ? "1 pessoa confirmada" : `${confirmados} pessoas confirmadas`}</p>}
        </div>
      </div>
      {!passado && (
        <button
          type="button"
          onClick={participar}
          disabled={pendente || vou}
          className={`min-h-12 px-4 font-impacto text-lg uppercase tracking-wide disabled:opacity-100 ${vou ? "bg-verde text-sobre-verde" : "bg-inverso text-sobre-inverso hover:bg-marca hover:text-sobre-marca disabled:opacity-60"}`}
        >
          {vou ? "Presença confirmada ✓" : pendente ? "Confirmando…" : `Quero participar${valorDoXp > 0 ? ` · +${valorDoXp} XP` : ""}`}
        </button>
      )}
      {(xp || falha) && (
        <div className="flex flex-col gap-2 p-3">
          <AvisoDeXp xp={xp} />
          {falha && <MensagemDeFalha {...falha} />}
        </div>
      )}
    </article>
  );
}
