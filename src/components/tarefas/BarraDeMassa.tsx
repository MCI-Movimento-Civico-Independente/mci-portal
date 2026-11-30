"use client";

import { useState, useTransition } from "react";
import { TbX } from "react-icons/tb";
import { atualizarEmMassaAction } from "@/app/org/tarefas/acoes";
import { comConfirmacao } from "@/components/org/confirmacao";
import { anunciarXp } from "@/components/org/avisos-xp";
import type { Pessoa } from "@/lib/tarefas";
import { LIMITE_EM_MASSA, STATUS_OPCOES } from "@/lib/tarefas-campos";
import { CelulaPeriodo } from "./CelulaPeriodo";
import { CelulaPessoa } from "./CelulaPessoa";

/** Ações para as linhas selecionadas (tarefas ou subtarefas): status, pessoas e período. */
export function BarraDeMassa({
  ids,
  membros,
  hoje,
  rotulo,
  aoLimpar,
  nota,
  className = "",
}: {
  ids: string[];
  membros: Pessoa[];
  hoje: string;
  /** Nome da barra para leitores de tela. */
  rotulo: string;
  aoLimpar: () => void;
  /** Complemento da contagem, como "2 em grupos recolhidos". */
  nota?: string;
  className?: string;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const demais = ids.length > LIMITE_EM_MASSA;

  function aplicarStatus(valor: string) {
    if (!valor) return;
    setErro(null);
    iniciar(async () => {
      const r = await comConfirmacao((forcar) => atualizarEmMassaAction(ids, { tipo: "status", valor }, forcar));
      if (!r) return;
      if (r.erro) setErro(r.erro);
      anunciarXp(r.xp);
    });
  }

  const chave = ids.join(",");
  return (
    <div className={className}>
      <div role="toolbar" aria-label={rotulo} className="flex flex-wrap items-center gap-2 bg-bloco px-3 py-2 text-sobre-bloco">
        <span role="status" className="rotulo mr-1 text-[11px] font-bold">
          {ids.length} {ids.length === 1 ? "selecionada" : "selecionadas"}
          {nota && ` · ${nota}`}
          {pendente && " · salvando…"}
        </span>
        {demais ? (
          <span className="text-xs font-bold">Dá para alterar até {LIMITE_EM_MASSA} de uma vez.</span>
        ) : (
          <>
            <select
              aria-label="Mudar o status das selecionadas"
              value=""
              disabled={pendente}
              onChange={(e) => aplicarStatus(e.target.value)}
              className="rotulo min-h-11 border-2 border-sobre-bloco/40 bg-bloco px-2 text-[11px] font-bold text-sobre-bloco hover:bg-sobre-bloco hover:text-bloco md:min-h-8"
            >
              <option value="">Status…</option>
              {STATUS_OPCOES.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
            <CelulaPessoa key={`e-${chave}`} id="" chave="responsavel_id" valor="" membros={membros} rotulo="Executor" massa={ids} />
            <CelulaPessoa key={`s-${chave}`} id="" chave="solicitante_id" valor="" membros={membros} rotulo="Solicitante" massa={ids} />
            <CelulaPeriodo key={`p-${chave}`} id="" inicio="" fim="" hoje={hoje} status="a_fazer" massa={ids} />
          </>
        )}
        <button type="button" onClick={aoLimpar} className="rotulo ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-[11px] hover:underline md:min-h-8">
          <TbX size={13} aria-hidden="true" />
          Limpar seleção
        </button>
      </div>
      {erro && (
        <p role="alert" className="border-b border-borda bg-superficie px-3 py-1.5 text-xs font-bold text-marca-texto">
          {erro}
        </p>
      )}
    </div>
  );
}
