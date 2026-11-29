"use client";

import { useOptimistic, useState, useTransition } from "react";
import { TbCheck, TbX } from "react-icons/tb";
import { cancelarReuniaoAction, responderReuniaoAction } from "@/app/org/reunioes/acoes";
import { campo, rotulo } from "@/components/tarefas/estilos";
import { Botao } from "@/components/ui/Botao";
import { LIMITE_REUNIAO, type Resposta } from "@/lib/reunioes/tipos";

const opcao = "flex min-h-12 flex-1 items-center justify-center gap-2 border-2 px-4 text-sm font-bold disabled:opacity-60 md:flex-none md:min-w-40";

/** Os botões "Vou" e "Não vou" de quem foi convidado. */
export function Presenca({ id, resposta }: { id: string; resposta: Resposta }) {
  const [atual, setAtual] = useOptimistic(resposta);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const responder = (nova: "vou" | "nao_vou") => {
    setErro(null);
    iniciar(async () => {
      setAtual(nova);
      const r = await responderReuniaoAction(id, nova);
      if (r.erro) setErro(r.erro);
    });
  };
  return (
    <section aria-labelledby="titulo-presenca" className="border-2 border-inverso bg-superficie p-4">
      <h2 id="titulo-presenca" className="font-titulo text-lg font-extrabold uppercase tracking-tight">
        Você vai?
      </h2>
      <p className="mb-3 text-sm text-suave">
        {atual === "pendente" ? "Você ainda não respondeu." : atual === "vou" ? "Presença confirmada. Pode mudar até a reunião acabar." : "Você avisou que não vai. Pode mudar até a reunião acabar."}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pendente}
          aria-pressed={atual === "vou"}
          onClick={() => responder("vou")}
          className={`${opcao} ${atual === "vou" ? "border-verde bg-verde text-sobre-verde" : "border-borda-forte hover:border-verde"}`}
        >
          <TbCheck size={18} aria-hidden="true" />
          Vou
        </button>
        <button
          type="button"
          disabled={pendente}
          aria-pressed={atual === "nao_vou"}
          onClick={() => responder("nao_vou")}
          className={`${opcao} ${atual === "nao_vou" ? "border-absurdo bg-absurdo text-sobre-absurdo" : "border-borda-forte hover:border-absurdo"}`}
        >
          <TbX size={18} aria-hidden="true" />
          Não vou
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
    </section>
  );
}

/** Cancelamento com motivo opcional, em dois passos. */
export function CancelarReuniao({ id }: { id: string }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-bold text-marca-texto hover:bg-marca-suave">
        <TbX size={16} aria-hidden="true" />
        Cancelar reunião
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-col gap-3 border-2 border-absurdo bg-superficie p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        iniciar(async () => {
          const r = await cancelarReuniaoAction(id, motivo);
          if (r.erro) setErro(r.erro);
        });
      }}
    >
      <p className="text-sm font-bold">Cancelar esta reunião? Os convidados recebem o aviso e não dá para desfazer.</p>
      <div>
        <label htmlFor="motivo" className={rotulo}>
          Motivo <span className="font-normal normal-case">(opcional, vai no aviso)</span>
        </label>
        <input id="motivo" autoFocus maxLength={LIMITE_REUNIAO.motivo} value={motivo} onChange={(e) => setMotivo(e.target.value)} className={campo} />
      </div>
      {erro && (
        <p role="alert" className="text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pendente} className="min-h-11 border-2 border-absurdo bg-absurdo px-5 text-sm font-bold text-sobre-absurdo disabled:opacity-60">
          {pendente ? "Cancelando…" : "Confirmar cancelamento"}
        </button>
        <Botao variante="secundario" onClick={() => setAberto(false)}>
          Manter a reunião
        </Botao>
      </div>
    </form>
  );
}
