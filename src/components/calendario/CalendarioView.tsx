"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useState, type ComponentProps } from "react";
import { TbChevronLeft, TbChevronRight, TbPlus } from "react-icons/tb";
import { JanelasTarefa } from "@/components/tarefas/JanelasTarefa";
import { Botao } from "@/components/ui/Botao";
import { nomeDoMes, semanasDoMes, somarMeses, type ItemCalendario } from "@/lib/calendario";
import type { ComiteBasico, ProjetoBasico } from "@/lib/organizacao";
import { LEGENDA } from "./cores";
import { GradeDoMes } from "./GradeDoMes";
import { ListaDoDia } from "./ListaDoDia";

const CAMINHO = "/org/calendario";

export type FiltrosDoCalendario = { minhas: boolean; comite?: string; projeto?: string };

function endereco(mes: string, f: FiltrosDoCalendario, dia?: string) {
  return new URLSearchParams({
    mes,
    ...(dia ? { dia } : {}),
    ...(f.minhas ? { quem: "minhas" } : {}),
    ...(f.comite ? { comite: f.comite } : {}),
    ...(f.projeto ? { projeto: f.projeto } : {}),
  }).toString();
}

const seta = "flex size-11 items-center justify-center border-2 border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso";
const escolha = "min-h-11 w-full min-w-0 border-2 border-borda-forte bg-superficie px-2 text-sm font-medium hover:border-texto md:w-60";
const aba = (ativa: boolean) =>
  `rotulo inline-flex min-h-11 flex-1 items-center justify-center border-2 px-4 font-bold md:flex-none ${
    ativa ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso"
  }`;

type Props = {
  mes: string;
  hoje: string;
  diaInicial: string;
  itens: ItemCalendario[];
  filtros: FiltrosDoCalendario;
  comites: ComiteBasico[];
  projetos: ProjetoBasico[];
  /** Tarefas em aberto (dentro dos filtros) sem data nenhuma. */
  semData: number;
  janela: Omit<ComponentProps<typeof JanelasTarefa>, "caminho" | "base" | "qs" | "hoje" | "comites" | "projetos">;
};

export function CalendarioView({ mes, hoje, diaInicial, itens, filtros, comites, projetos, semData, janela }: Props) {
  const router = useRouter();
  const [dia, setDia] = useState(diaInicial);
  const qs = endereco(mes, filtros, dia);
  const linkDaTarefa = (id: string) => `${CAMINHO}?${qs}&tarefa=${id}`;
  const ir = (novoMes: string, f: FiltrosDoCalendario) => `${CAMINHO}?${endereco(novoMes, f)}`;

  // Escolher o dia não vai ao servidor: só guarda no endereço, para voltar nele depois.
  function escolher(novo: string) {
    setDia(novo);
    window.history.replaceState(null, "", `${CAMINHO}?${endereco(mes, filtros, novo)}`);
  }
  function irParaHoje() {
    const atual = hoje.slice(0, 7);
    if (atual === mes) escolher(hoje);
    else router.push(`${CAMINHO}?${endereco(atual, filtros, hoje)}`, { scroll: false });
  }
  const filtrar = (f: FiltrosDoCalendario) => router.push(ir(mes, f), { scroll: false });

  const doComite = projetos.filter((p) => (p.status === "ativo" || p.id === filtros.projeto) && (!filtros.comite || p.comite_slug === filtros.comite));

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-titulo text-2xl font-black uppercase leading-none tracking-tight md:text-4xl">Calendário</h1>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <Link href={ir(somarMeses(mes, -1), filtros)} scroll={false} aria-label="Mês anterior" className={seta}>
            <TbChevronLeft size={18} aria-hidden="true" />
          </Link>
          <h2 aria-live="polite" className="min-w-0 flex-1 text-center font-titulo text-base font-extrabold md:w-52 md:flex-none md:text-lg">
            {nomeDoMes(mes)}
          </h2>
          <Link href={ir(somarMeses(mes, 1), filtros)} scroll={false} aria-label="Próximo mês" className={seta}>
            <TbChevronRight size={18} aria-hidden="true" />
          </Link>
          <button type="button" onClick={irParaHoje} className={`${aba(false)} flex-none! px-3`}>
            Hoje
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3">
        {/* A reunião nova já vem com o dia escolhido. */}
        <Botao href={`/org/reunioes/nova?dia=${dia}`} className="md:order-last md:ml-auto">
          <TbPlus size={17} aria-hidden="true" />
          Nova reunião
        </Botao>
        <nav aria-label="Quem" className="flex gap-2">
          <Link href={ir(mes, { ...filtros, minhas: false })} scroll={false} aria-current={filtros.minhas ? undefined : "page"} className={aba(!filtros.minhas)}>
            Todas
          </Link>
          <Link href={ir(mes, { ...filtros, minhas: true })} scroll={false} aria-current={filtros.minhas ? "page" : undefined} className={aba(filtros.minhas)}>
            Minhas
          </Link>
        </nav>
        <div className="grid grid-cols-2 gap-2 md:flex">
          <select
            aria-label="Comitê"
            value={filtros.comite ?? ""}
            // Trocar o comitê solta o projeto, que pode ser de outro.
            onChange={(e) => filtrar({ ...filtros, comite: e.target.value || undefined, projeto: undefined })}
            className={escolha}
          >
            <option value="">Todos os comitês</option>
            {comites.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.nome}
              </option>
            ))}
          </select>
          <select aria-label="Projeto" value={filtros.projeto ?? ""} onChange={(e) => filtrar({ ...filtros, projeto: e.target.value || undefined })} className={escolha}>
            <option value="">Todos os projetos</option>
            {doComite.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      <GradeDoMes mes={mes} semanas={semanasDoMes(mes)} itens={itens} hoje={hoje} escolhido={dia} aoEscolher={escolher} linkDaTarefa={linkDaTarefa} />

      <ul aria-label="Legenda" className="rotulo flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-suave">
        {LEGENDA.map((l) => (
          <li key={l.rotulo} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 ${l.cor}`} />
            {l.rotulo}
          </li>
        ))}
      </ul>
      {(filtros.comite || filtros.projeto) && (
        <p className="text-xs text-suave">
          {filtros.projeto
            ? "Com filtro de projeto, reuniões e debates não aparecem."
            : "Com filtro de comitê, aparecem só as reuniões em que ele foi convidado, sem os debates."}
        </p>
      )}

      <ListaDoDia dia={dia} hoje={hoje} itens={itens} membros={janela.membros} linkDaTarefa={linkDaTarefa} />

      {semData > 0 && (
        <p className="text-sm text-suave">
          {semData === 1 ? "1 tarefa em aberto não tem data e não aparece aqui." : `${semData} tarefas em aberto não têm data e não aparecem aqui.`}{" "}
          <Link href={`/org/tarefas${filtros.minhas ? "" : "?quem=todas"}`} className="font-bold text-marca-texto underline">
            Ver tarefas
          </Link>
        </p>
      )}

      <Suspense fallback={null}>
        <JanelasTarefa {...janela} comites={comites} projetos={projetos} hoje={hoje} caminho={CAMINHO} base={`${CAMINHO}?${qs}`} qs={qs} />
      </Suspense>
    </div>
  );
}
