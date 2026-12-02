"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { ptBR } from "react-day-picker/locale";
import { TbCalendar, TbChevronLeft, TbChevronRight } from "react-icons/tb";
import { atualizarEmMassaAction, atualizarPeriodoAction } from "@/app/org/tarefas/acoes";

const paraData = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
};
const paraIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const curta = (iso: string, comAno: boolean) => {
  const [a, m, d] = iso.split("-");
  return comAno ? `${d}/${m}/${a.slice(2)}` : `${d}/${m}`;
};
const completa = (iso?: string) => (iso ? iso.split("-").reverse().join("/") : "");

const rotuloTemDatas = (p: { inicio: string; fim: string }) => !!p.inicio || !!p.fim;

const LARGURA = 252;
const ALTURA = 330;

/**
 * Período da tarefa (início → entrega) escolhido num calendário só, como na Monday:
 * o primeiro clique marca o início, o segundo a entrega, e o período é salvo.
 */
export function CelulaPeriodo({
  id,
  inicio,
  fim,
  hoje,
  status,
  massa,
}: {
  id: string;
  inicio: string;
  fim: string;
  hoje: string;
  /** Status da tarefa: define a cor do período (cinza, vermelho se atrasada, verde se concluída). */
  status: string;
  /** Ações em massa: ids das subtarefas que recebem o período escolhido. */
  massa?: string[];
}) {
  const [atual, setOtimista] = useOptimistic({ inicio, fim });
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [intervalo, setIntervalo] = useState<DateRange | undefined>();
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  // O calendário só é montado com o painel aberto: ele lê a data de hoje, e isso não pode
  // acontecer durante a pré-renderização da página.
  const [aberto, setAberto] = useState(false);
  const [sobre, setSobre] = useState<Date | undefined>();
  const [posicao, setPosicao] = useState({ top: 0, left: 0 });

  function abrir() {
    const r = botao.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - LARGURA - 8));
    const cabeAbaixo = r.bottom + ALTURA + 8 <= window.innerHeight;
    setPosicao({ left, top: cabeAbaixo ? r.bottom + 4 : Math.max(8, r.top - ALTURA - 4) });
    if (!massa) setIntervalo({ from: atual.inicio ? paraData(atual.inicio) : undefined, to: atual.fim ? paraData(atual.fim) : undefined });
    setErro(null);
    setSobre(undefined);
    setAberto(true);
    painel.current?.showPopover();
  }

  function salvar(novoInicio: string, novoFim: string, fechar = false) {
    if (fechar) painel.current?.hidePopover();
    if (!massa && novoInicio === atual.inicio && novoFim === atual.fim) return;
    setErro(null);
    iniciar(async () => {
      if (!massa) setOtimista({ inicio: novoInicio, fim: novoFim });
      const r = massa
        ? await atualizarEmMassaAction(massa, { tipo: "periodo", inicio: novoInicio, fim: novoFim })
        : await atualizarPeriodoAction(id, novoInicio, novoFim);
      if (r.erro) setErro(r.erro);
    });
  }

  // Sem período fechado: clique marca o início; o segundo clique marca a entrega.
  function aoClicar(dia: Date) {
    const { from, to } = intervalo ?? {};
    if (!from || to) {
      setIntervalo({ from: dia, to: undefined });
      return;
    }
    const [a, b] = dia < from ? [dia, from] : [from, dia];
    setIntervalo({ from: a, to: b });
    // O calendário continua aberto: fecha ao clicar fora, como na Monday.
    salvar(paraIso(a), paraIso(b));
  }

  // Com só o início marcado, o intervalo acompanha o mouse até o dia sobre o qual ele passa.
  const previa: DateRange | undefined =
    intervalo?.from && !intervalo.to && sobre
      ? sobre < intervalo.from
        ? { from: sobre, to: intervalo.from }
        : { from: intervalo.from, to: sobre }
      : intervalo;

  // Cinza por padrão; vermelho se passou da entrega sem concluir; verde quando concluída.
  const atrasada = status !== "concluida" && !!atual.fim && atual.fim < hoje;
  const cor = !rotuloTemDatas(atual)
    ? "border-transparent bg-transparent text-suave hover:bg-sutil"
    : status === "concluida"
      ? "border-verde bg-verde font-bold text-sobre-verde"
      : atrasada
        ? "border-absurdo bg-absurdo font-bold text-sobre-absurdo"
        : "border-borda bg-borda font-medium text-texto";

  const anoAtual = hoje.slice(0, 4);
  const comAno = [atual.inicio, atual.fim].some((d) => d && d.slice(0, 4) !== anoAtual);
  const rotulo =
    !atual.inicio && !atual.fim
      ? null
      : `${atual.inicio ? curta(atual.inicio, comAno) : "…"} → ${atual.fim ? curta(atual.fim, comAno) : "…"}`;

  return (
    <div className="min-w-0">
      <button
        ref={botao}
        type="button"
        aria-label={massa ? "Definir o período das selecionadas" : rotulo ? `Período: ${rotulo}${atrasada ? ", atrasada" : status === "concluida" ? ", concluída" : ""}. Alterar` : "Definir período"}
        aria-haspopup="dialog"
        disabled={pendente}
        onClick={abrir}
        className={
          massa
            ? "rotulo flex min-h-11 items-center gap-1.5 border-2 border-sobre-bloco/40 px-2.5 text-[11px] font-bold hover:bg-sobre-bloco hover:text-bloco disabled:opacity-60 md:min-h-8"
            : `flex min-h-11 w-full items-center gap-1.5 border px-1.5 text-[11px] hover:brightness-95 disabled:opacity-60 md:min-h-8 md:text-[11px] dark:hover:brightness-125 ${cor}`
        }
      >
        <TbCalendar size={14} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{massa ? "Período" : (rotulo ?? "Definir datas")}</span>
      </button>
      {erro && (
        <p role="alert" className="mt-0.5 text-xs font-bold text-marca-texto">
          {erro}
        </p>
      )}

      {/* popover nativo: fica na camada de cima, acima de rolagens e da janela da tarefa */}
      <div
        ref={painel}
        popover="auto"
        onToggle={(e) => !e.nativeEvent.newState.startsWith("open") && setAberto(false)}
        role="dialog"
        aria-label="Definir período"
        style={{ top: posicao.top, left: posicao.left, width: LARGURA }}
        className="fixed m-0 border-2 border-inverso bg-superficie p-2.5 text-texto"
      >
        <p className="mb-1 flex items-center justify-between text-xs">
          <span className="rotulo text-[10px] text-suave">
            {intervalo?.from && !intervalo.to ? "Escolha a entrega" : "Escolha o início"}
          </span>
          <span className="font-mono text-[11px]">
            {previa?.from ? completa(paraIso(previa.from)).slice(0, 5) : "—"} → {previa?.to ? completa(paraIso(previa.to)).slice(0, 5) : "—"}
          </span>
        </p>

        {aberto && (
        <DayPicker
          today={paraData(hoje)}
          mode="range"
          locale={ptBR}
          weekStartsOn={1}
          showOutsideDays
          fixedWeeks
          startMonth={new Date(2000, 0)}
          endMonth={new Date(2100, 11)}
          defaultMonth={intervalo?.from ?? (atual.inicio ? paraData(atual.inicio) : paraData(hoje))}
          selected={previa}
          onDayClick={aoClicar}
          onDayMouseEnter={(dia) => setSobre(dia)}
          onDayMouseLeave={() => setSobre(undefined)}
          components={{
            Chevron: ({ orientation }) =>
              orientation === "left" ? <TbChevronLeft size={16} aria-hidden="true" /> : <TbChevronRight size={16} aria-hidden="true" />,
          }}
          classNames={{
            root: "w-full",
            months: "relative",
            month_caption: "flex h-11 md:h-8 items-center justify-center",
            caption_label: "font-titulo text-xs font-extrabold uppercase tracking-tight",
            nav: "absolute inset-x-0 top-0 flex h-11 md:h-8 items-center justify-between",
            button_previous: "flex size-11 md:size-8 items-center justify-center text-suave hover:text-texto",
            button_next: "flex size-11 md:size-8 items-center justify-center text-suave hover:text-texto",
            month_grid: "w-full border-collapse",
            weekday: "rotulo h-7 text-[9px] font-normal text-suave",
            day: "p-0 text-center text-xs transition-colors duration-150",
            day_button: "flex size-11 md:size-8 w-full items-center justify-center transition-colors duration-150 hover:bg-sutil",
            today: "font-extrabold text-marca-texto",
            outside: "text-suave opacity-40",
            selected: "bg-marca text-sobre-marca transition-colors duration-150 [&>button]:hover:bg-transparent",
          }}
        />
        )}

        <div className="mt-1 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setIntervalo(undefined);
              salvar("", "");
            }}
            className="rotulo inline-flex min-h-11 items-center px-1 text-[10px] text-suave hover:text-marca-texto md:min-h-7"
          >
            Limpar
          </button>
          {intervalo?.from && !intervalo.to && (
            <button
              type="button"
              onClick={() => salvar(paraIso(intervalo.from!), "", true)}
              className="rotulo inline-flex min-h-11 items-center px-1 text-[10px] font-bold hover:text-marca-texto md:min-h-7"
            >
              Só início
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
