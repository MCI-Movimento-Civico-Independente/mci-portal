"use client";

import { useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { TbChevronLeft, TbChevronRight } from "react-icons/tb";
import { atualizarPeriodoAction } from "@/app/org/tarefas/acoes";
import { LEGENDA } from "@/components/calendario/cores";
import { GradeDoMes } from "@/components/calendario/GradeDoMes";
import { ListaDoDia } from "@/components/calendario/ListaDoDia";
import { diaCurto, nomeDoMes, semanasDoMes, somarDias, somarMeses } from "@/lib/calendario";
import { itensDeTarefas } from "@/lib/calendario-tarefas";
import { arrastar, segundaDe, type Periodo } from "@/lib/cronograma";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { codigo } from "@/lib/vinculos/tipos";

const consulta = "(max-width: 767px)";
const ouvirTela = (avisar: () => void) => {
  const m = window.matchMedia(consulta);
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
};

const seta = "flex size-11 items-center justify-center border-2 border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso";
const botao = (ativo: boolean) =>
  `rotulo inline-flex min-h-11 items-center justify-center border-2 px-4 font-bold ${
    ativo ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso"
  }`;
const emPalavras = (p: Periodo) => (p.inicio && p.fim && p.inicio !== p.fim ? `${diaCurto(p.inicio)} a ${diaCurto(p.fim)}` : diaCurto(p.fim ?? p.inicio!));

type Movida = { id: string; titulo: string; numero: number; antes: Periodo; depois: Periodo };

/**
 * Calendário do projeto: as tarefas na data de entrega e, quando há início, no período. Arrastar
 * uma barra para outro dia muda as datas (o período anda junto); clicar abre a tarefa.
 */
export function CalendarioProjeto({ tarefas, membros, hoje, caminho }: { tarefas: TarefaDb[]; membros: Pessoa[]; hoje: string; caminho: string }) {
  const celular = useSyncExternalStore(ouvirTela, () => window.matchMedia(consulta).matches, () => false);
  const [escolhida, setVisao] = useState<"mes" | "semana">("mes");
  // No celular só há o mês (com marcadores e a lista do dia embaixo).
  const visao = celular ? "mes" : escolhida;
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [semana, setSemana] = useState(segundaDe(hoje));
  const [dia, setDia] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const [movida, setMovida] = useState<Movida | null>(null);
  const [, iniciar] = useTransition();
  const [otimistas, aplicar] = useOptimistic<Record<string, Periodo>, [string, Periodo]>({}, (atual, [id, p]) => ({ ...atual, [id]: p }));

  // As datas recém-salvas aparecem na hora, antes de a resposta chegar.
  const comDatas = (t: TarefaDb): TarefaDb => {
    const p = otimistas[t.id];
    return p ? { ...t, data_inicio: p.inicio, prazo: p.fim } : t;
  };
  const atuais = tarefas.map((t) => ({ ...comDatas(t), subtarefas: t.subtarefas.map(comDatas) }));
  const porId = new Map(atuais.flatMap((t) => [t, ...t.subtarefas]).map((t) => [t.id, t]));

  const semanas = visao === "mes" ? semanasDoMes(mes) : [Array.from({ length: 7 }, (_, i) => somarDias(semana, i))];
  const dias = semanas.flat();
  const { itens, semData } = itensDeTarefas(atuais, { de: dias[0], ate: dias.at(-1)!, hoje });

  const titulo = visao === "mes" ? nomeDoMes(mes) : `${diaCurto(semana)} a ${diaCurto(somarDias(semana, 6))} de ${somarDias(semana, 6).slice(0, 4)}`;
  const anterior = () => (visao === "mes" ? setMes(somarMeses(mes, -1)) : setSemana(somarDias(semana, -7)));
  const proximo = () => (visao === "mes" ? setMes(somarMeses(mes, 1)) : setSemana(somarDias(semana, 7)));
  function irParaHoje() {
    setMes(hoje.slice(0, 7));
    setSemana(segundaDe(hoje));
    setDia(hoje);
  }
  // Trocar de visão leva junto o dia escolhido.
  function trocarVisao(nova: "mes" | "semana") {
    setVisao(nova);
    setMes(dia.slice(0, 7));
    setSemana(segundaDe(dia));
  }

  function gravar(id: string, depois: Periodo, antes: Periodo, mensagem: Omit<Movida, "depois" | "antes"> | null) {
    setErro(null);
    iniciar(async () => {
      aplicar([id, depois]);
      const r = await atualizarPeriodoAction(id, depois.inicio ?? "", depois.fim ?? "");
      if (r.erro) {
        setErro(r.erro);
        setMovida(null);
      } else if (mensagem) setMovida({ ...mensagem, antes, depois });
      else setMovida(null);
    });
  }
  function mover(id: string, dias: number) {
    const t = porId.get(id);
    if (!t) return;
    const antes: Periodo = { inicio: t.data_inicio, fim: t.prazo };
    const depois = arrastar(antes, "mover", dias);
    if (depois.inicio === antes.inicio && depois.fim === antes.fim) return;
    gravar(id, depois, antes, { id, titulo: t.titulo, numero: t.numero });
  }
  const desfazer = () => movida && gravar(movida.id, movida.antes, movida.depois, null);

  const linkDaTarefa = (id: string) => `${caminho}?tarefa=${id}`;
  const emSemana = visao === "semana";

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-titulo text-xl font-black uppercase tracking-tight md:text-2xl">Calendário</h2>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <button type="button" onClick={anterior} aria-label={emSemana ? "Semana anterior" : "Mês anterior"} className={seta}>
            <TbChevronLeft size={18} aria-hidden="true" />
          </button>
          <h3 aria-live="polite" className="min-w-0 flex-1 text-center font-titulo text-base font-extrabold md:w-56 md:flex-none md:text-lg">
            {titulo}
          </h3>
          <button type="button" onClick={proximo} aria-label={emSemana ? "Próxima semana" : "Próximo mês"} className={seta}>
            <TbChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={irParaHoje} className={`${botao(false)} px-3`}>
            Hoje
          </button>
          <div role="group" aria-label="Visão" className="flex max-md:hidden">
            <button type="button" aria-pressed={!emSemana} onClick={() => trocarVisao("mes")} className={botao(!emSemana)}>
              Mês
            </button>
            <button type="button" aria-pressed={emSemana} onClick={() => trocarVisao("semana")} className={botao(emSemana)}>
              Semana
            </button>
          </div>
        </div>
      </div>

      <GradeDoMes
        mes={emSemana ? "" : mes}
        semanas={semanas}
        itens={itens}
        hoje={hoje}
        escolhido={dia}
        aoEscolher={setDia}
        linkDaTarefa={linkDaTarefa}
        maxLinhas={emSemana ? 12 : 3}
        minLinhas={emSemana ? 8 : 2}
        aoMover={celular ? undefined : mover}
      />

      <ul aria-label="Legenda" className="rotulo flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-suave">
        {LEGENDA.filter((l) => l.rotulo !== "Debate" && l.rotulo !== "Reunião").map((l) => (
          <li key={l.rotulo} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 ${l.cor}`} />
            {l.rotulo}
          </li>
        ))}
      </ul>

      <div aria-live="polite" className="min-h-5 text-sm">
        {erro && (
          <p role="alert" className="font-bold text-marca-texto">
            {erro}
          </p>
        )}
        {!erro && movida && (
          <p>
            <strong>{codigo(movida.numero)}</strong> agora é {emPalavras(movida.depois)}.{" "}
            <button type="button" onClick={desfazer} className="font-bold text-marca-texto underline">
              Desfazer
            </button>
          </p>
        )}
        {!erro && !movida && !celular && <p className="text-suave">Arraste uma barra para outro dia para mudar a entrega; o início anda junto.</p>}
      </div>

      <ListaDoDia dia={dia} hoje={hoje} itens={itens} membros={membros} linkDaTarefa={linkDaTarefa} />

      {semData > 0 && (
        <p className="text-sm text-suave">
          {semData === 1 ? "1 tarefa em aberto não tem data e não aparece aqui." : `${semData} tarefas em aberto não têm data e não aparecem aqui.`} Defina as datas na Tabela ou no Cronograma.
        </p>
      )}
    </div>
  );
}
