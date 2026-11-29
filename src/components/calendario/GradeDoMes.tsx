"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { LinkLocal } from "@/components/LinkLocal";
import { diaCurto, faixasDaSemana, noDia, nomeDoDia, ordenarDoDia, type ItemCalendario } from "@/lib/calendario";
import { corDoItem, ehAtrasada } from "./cores";
import { ComDicaDoDia } from "./DicaDoDia";

/** Máximo de barras por dia na tela grande; o resto aparece como "+N". */
const LINHAS = 3;
/** Semanas quase vazias mantêm esta altura, para a grade não ficar irregular. */
const LINHAS_MINIMAS = 2;
const PONTOS = 4;
const SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const periodoDe = (i: ItemCalendario) =>
  i.tipo === "debate"
    ? `debate às ${i.hora}`
    : i.tipo === "reuniao"
      ? `reunião às ${i.hora}${i.cancelada ? ", cancelada" : ""}`
      : i.de === i.ate
        ? diaCurto(i.ate)
        : `${diaCurto(i.de)} a ${diaCurto(i.ate)}`;
const riscado = (i: ItemCalendario) => (i.tipo === "tarefa" && i.status === "concluida") || (i.tipo === "reuniao" && i.cancelada);

/**
 * Mês em grade. Na tela grande cada item é uma barra do início à conclusão; no celular, cada
 * dia mostra marcadores. Tocar num dia o escolhe (a lista dele fica embaixo).
 */
export function GradeDoMes({
  mes,
  semanas,
  itens,
  hoje,
  escolhido,
  aoEscolher,
  linkDaTarefa,
}: {
  mes: string;
  semanas: string[][];
  itens: ItemCalendario[];
  hoje: string;
  escolhido: string;
  aoEscolher: (dia: string) => void;
  linkDaTarefa: (id: string) => string;
}) {
  return (
    <ComDicaDoDia itens={itens}>
      <div className="border-l border-t border-borda bg-superficie">
        <div aria-hidden="true" className="grid grid-cols-7">
          {SEMANA.map((d) => (
            <span key={d} className="rotulo border-b border-r border-borda py-1.5 text-center text-[10px] text-suave">
              {d}
            </span>
          ))}
        </div>
        {semanas.map((semana) => {
          const { faixas, escondidos } = faixasDaSemana(itens, semana, LINHAS);
          // A semana só tem a altura das barras que usa.
          const linhas = Math.max(LINHAS_MINIMAS, ...faixas.map((f) => f.linha + 1));
          return (
            <div
              key={semana[0]}
              data-semana={semana.join(",")}
              style={{ "--linhas": linhas } as CSSProperties}
              className="grid grid-cols-7 grid-rows-[56px] md:grid-rows-[30px_repeat(var(--linhas),24px)_20px]"
            >
              {semana.map((dia, i) => {
                const doDia = ordenarDoDia(itens, dia);
                const total = doDia.length;
                return (
                  <button
                    key={dia}
                    type="button"
                    aria-pressed={dia === escolhido}
                    aria-label={`${nomeDoDia(dia)}: ${total === 0 ? "nada marcado" : total === 1 ? "1 item" : `${total} itens`}`}
                    onClick={() => aoEscolher(dia)}
                    style={{ gridColumn: i + 1, gridRow: "1 / -1" }}
                    className={`flex min-w-0 flex-col items-center gap-1 border-b border-r border-borda pt-1 hover:bg-sutil aria-pressed:bg-sutil aria-pressed:outline aria-pressed:outline-2 aria-pressed:-outline-offset-2 aria-pressed:outline-inverso md:items-start md:px-1 ${
                      dia.startsWith(mes) ? "" : "text-suave"
                    }`}
                  >
                    <span
                      className={`flex size-6 items-center justify-center font-mono text-xs font-bold ${
                        dia === hoje ? "bg-ouro text-sobre-ouro" : dia.startsWith(mes) ? "" : "opacity-60"
                      }`}
                    >
                      {Number(dia.slice(8))}
                    </span>
                    {total > 0 && (
                      <span aria-hidden="true" className="flex flex-wrap items-center justify-center gap-0.5 px-0.5 md:hidden">
                        {doDia.slice(0, PONTOS).map((item) => (
                          <span key={`${item.tipo}-${item.id}`} className={`size-1.5 ${ehAtrasada(item) ? "rounded-full" : ""} ${corDoItem(item)}`} />
                        ))}
                        {total > PONTOS && <span className="font-mono text-[9px] leading-none">+</span>}
                      </span>
                    )}
                    {escondidos[i] > 0 && (
                      <span aria-hidden="true" className="rotulo mt-auto pb-0.5 text-[10px] text-suave max-md:hidden">
                        +{escondidos[i]}
                      </span>
                    )}
                  </button>
                );
              })}
              {faixas.map((f) => {
                const classes = `z-10 mb-0.5 flex h-[22px] min-w-0 items-center gap-1 self-center px-1.5 text-left text-[11px] font-bold hover:brightness-95 max-md:hidden dark:hover:brightness-125 ${corDoItem(f.item)} ${
                  f.continuaAntes ? "" : "ml-1"
                } ${f.continuaDepois ? "" : "mr-1"}`;
                const estilo = { gridColumn: `${f.coluna + 1} / span ${f.dias}`, gridRow: f.linha + 2 };
                const titulo = `${f.item.titulo} (${periodoDe(f.item)})`;
                const texto = (
                  <>
                    {f.continuaAntes && <span aria-hidden="true">‹</span>}
                    {ehAtrasada(f.item) && (
                      <span role="img" aria-label="Atrasada" className="font-mono font-black">
                        !
                      </span>
                    )}
                    <span className={`min-w-0 flex-1 truncate ${riscado(f.item) ? "line-through" : ""}`}>
                      {f.item.tipo === "tarefa" ? f.item.titulo : `${f.item.hora} ${f.item.titulo}`}
                    </span>
                    {f.continuaDepois && <span aria-hidden="true">›</span>}
                  </>
                );
                if (f.item.tipo === "reuniao") {
                  return (
                    <Link key={`reuniao-${f.item.id}`} href={`/org/reunioes/${f.item.id}`} aria-label={titulo} style={estilo} className={classes}>
                      {texto}
                    </Link>
                  );
                }
                return f.item.tipo === "tarefa" ? (
                  <LinkLocal key={f.item.id} href={linkDaTarefa(f.item.id)} aria-label={titulo} style={estilo} className={classes}>
                    {texto}
                  </LinkLocal>
                ) : (
                  <button
                    key={`debate-${f.item.id}`}
                    type="button"
                    aria-label={titulo}
                    style={estilo}
                    className={classes}
                    // O debate é só para consulta: os detalhes aparecem na lista do dia.
                    onClick={() => aoEscolher(semana.find((d) => noDia(f.item, d)) ?? semana[0])}
                  >
                    {texto}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </ComDicaDoDia>
  );
}
