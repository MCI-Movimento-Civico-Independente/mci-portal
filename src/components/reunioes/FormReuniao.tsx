"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { salvarReuniaoAction } from "@/app/org/reunioes/acoes";
import { campo, rotulo } from "@/components/tarefas/estilos";
import { Botao } from "@/components/ui/Botao";
import type { ComiteBasico } from "@/lib/organizacao";
import { LIMITE_REUNIAO as L, ORIGEM_AVULSA, type Convidavel, type DadosReuniao } from "@/lib/reunioes/tipos";
import { SeletorDeConvidados, type Selecao } from "./SeletorDeConvidados";

const DURACOES = [30, 60, 90, 120];

export function FormReuniao({
  id,
  inicial,
  hoje,
  pessoas,
  comites,
  voltar,
  organizador,
}: {
  /** Quem criou a reunião (ou está criando). Null se a conta foi removida. */
  organizador: string | null;
  /** null numa reunião nova. */
  id: string | null;
  inicial: DadosReuniao;
  hoje: string;
  pessoas: Convidavel[];
  comites: ComiteBasico[];
  /** Para onde "Cancelar" leva. */
  voltar: string;
}) {
  const router = useRouter();
  const [dados, setDados] = useState(inicial);
  const [selecao, setSelecao] = useState<Selecao>(() => ({
    ...(organizador && { [organizador]: ORIGEM_AVULSA }),
    ...Object.fromEntries(inicial.convidados.map((c) => [c.contaId, c.origem])),
  }));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const mudar = (parte: Partial<DadosReuniao>) => setDados((d) => ({ ...d, ...parte }));
  const remarcando = id !== null && (dados.data !== inicial.data || dados.hora !== inicial.hora);
  const opcional = <span className="font-normal normal-case text-suave">(opcional)</span>;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await salvarReuniaoAction(id, { ...dados, convidados: Object.entries(selecao).map(([contaId, origem]) => ({ contaId, origem })) });
      if (r.erro) setErro(r.erro);
      else router.push(`/org/reunioes/${r.id}`);
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <div>
        <label htmlFor="titulo" className={rotulo}>
          Título
        </label>
        <input id="titulo" required maxLength={L.titulo} value={dados.titulo} onChange={(e) => mudar({ titulo: e.target.value })} className={campo} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="col-span-2 md:col-span-1">
          <label htmlFor="data" className={rotulo}>
            Data
          </label>
          <input id="data" type="date" required min={id ? undefined : hoje} max="2100-12-31" value={dados.data} onChange={(e) => mudar({ data: e.target.value })} className={campo} />
        </div>
        <div>
          <label htmlFor="hora" className={rotulo}>
            Hora <span className="font-normal normal-case">(Brasília)</span>
          </label>
          <input id="hora" type="time" required value={dados.hora} onChange={(e) => mudar({ hora: e.target.value })} className={campo} />
        </div>
        <div>
          <label htmlFor="duracao" className={rotulo}>
            Duração (min)
          </label>
          <input
            id="duracao"
            type="number"
            required
            min={L.duracaoMin}
            max={L.duracaoMax}
            value={Number.isNaN(dados.duracao) ? "" : dados.duracao}
            onChange={(e) => mudar({ duracao: e.target.valueAsNumber })}
            className={campo}
          />
        </div>
        <div role="group" aria-label="Durações comuns" className="col-span-2 flex flex-wrap gap-2 md:col-span-3">
          {DURACOES.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={dados.duracao === d}
              onClick={() => mudar({ duracao: d })}
              className="rotulo min-h-11 md:min-h-9 border-2 border-borda-forte px-3 font-bold hover:border-inverso aria-pressed:border-inverso aria-pressed:bg-inverso aria-pressed:text-sobre-inverso"
            >
              {d} min
            </button>
          ))}
        </div>
      </div>
      {remarcando && (
        <p role="status" className="border-2 border-ouro bg-superficie p-3 text-sm font-bold">
          Mudar a data ou a hora remarca a reunião: as respostas voltam para pendente (a de quem organiza volta para Vou) e os convidados recebem o aviso para responder de novo.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="local" className={rotulo}>
            Local {opcional}
          </label>
          <input id="local" maxLength={L.local} value={dados.local} onChange={(e) => mudar({ local: e.target.value })} className={campo} />
        </div>
        <div>
          <label htmlFor="link" className={rotulo}>
            Link {opcional}
          </label>
          <input id="link" inputMode="url" maxLength={L.link} placeholder="https://…" value={dados.link} onChange={(e) => mudar({ link: e.target.value })} className={campo} />
        </div>
      </div>

      <div>
        <label htmlFor="pauta" className={rotulo}>
          Pauta {opcional}
        </label>
        <textarea id="pauta" rows={5} maxLength={L.pauta} value={dados.pauta} onChange={(e) => mudar({ pauta: e.target.value })} className={`${campo} py-2`} />
      </div>

      <SeletorDeConvidados pessoas={pessoas} comites={comites} selecao={selecao} aoMudar={setSelecao} organizador={organizador} />

      {erro && (
        <p role="alert" className="border-2 border-absurdo bg-superficie p-3 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Botao type="submit" disabled={pendente}>
          {pendente ? "Salvando…" : id ? "Salvar mudanças" : "Agendar e convidar"}
        </Botao>
        <Botao href={voltar} variante="secundario">
          Voltar
        </Botao>
      </div>
    </form>
  );
}
