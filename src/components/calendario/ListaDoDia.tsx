"use client";

import Link from "next/link";
import { LinkLocal } from "@/components/LinkLocal";
import { Avatar } from "@/components/ui/Avatar";
import { EtiquetaStatus } from "@/components/ui/EtiquetaStatus";
import { diaCurto, nomeDoDia, ordenarDoDia, type ItemCalendario, type ItemReuniao, type ItemTarefa } from "@/lib/calendario";
import type { Pessoa } from "@/lib/tarefas";
import { codigo } from "@/lib/vinculos/tipos";
import { corDoItem } from "./cores";
import { EstadoVazio } from "@/components/ui/EstadoVazio";

/** O que a data escolhida significa para a tarefa. */
function situacao(t: ItemTarefa, dia: string) {
  const periodo = t.dataInicio && t.prazo && t.dataInicio !== t.prazo ? ` · ${diaCurto(t.de)} → ${diaCurto(t.ate)}` : "";
  if (t.prazo === dia) return `Conclusão neste dia${periodo}`;
  if (!t.prazo) return "Começa neste dia · sem data de conclusão";
  if (t.dataInicio === dia) return `Começa neste dia${periodo}`;
  return `Em andamento${periodo}`;
}

const MINHA = { pendente: "Responda se vai", vou: "Você vai", nao_vou: "Você não vai" };

function Reuniao({ r }: { r: ItemReuniao }) {
  const pedir = r.minha === "pendente" && !r.cancelada && !r.encerrada;
  return (
    <div className="min-w-0 flex-1">
      <p className="rotulo flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-suave">
        <span className="bg-azul px-1.5 py-0.5 font-bold text-sobre-azul">Reunião</span>
        <span className="font-bold text-texto">
          {r.hora} às {r.fim}
        </span>
        {r.cancelada && <span className="bg-absurdo px-1.5 py-0.5 font-bold text-sobre-absurdo">Cancelada</span>}
      </p>
      <Link href={`/org/reunioes/${r.id}`} className={`flex min-h-11 md:min-h-9 items-center text-sm font-bold hover:text-marca-texto hover:underline ${r.cancelada ? "line-through opacity-70" : ""}`}>
        {r.titulo}
      </Link>
      <p className="text-xs text-suave">
        {r.local && `${r.local} · `}
        {r.confirmados} de {r.convidados} {r.confirmados === 1 ? "confirmado" : "confirmados"}
        {r.minha && !r.cancelada && (
          <span className={pedir ? "font-bold text-marca-texto" : ""}> · {pedir || r.minha !== "pendente" ? MINHA[r.minha] : "Você não respondeu"}</span>
        )}
      </p>
    </div>
  );
}

/** Tudo o que acontece no dia escolhido. */
export function ListaDoDia({
  dia,
  hoje,
  itens,
  membros,
  linkDaTarefa,
}: {
  dia: string;
  hoje: string;
  itens: ItemCalendario[];
  membros: Pessoa[];
  linkDaTarefa: (id: string) => string;
}) {
  const doDia = ordenarDoDia(itens, dia);
  const porId = new Map(membros.map((m) => [m.id, m]));
  return (
    <section aria-labelledby="titulo-do-dia" aria-live="polite" className="border-2 border-borda bg-superficie">
      <h2 id="titulo-do-dia" className="border-b-2 border-borda px-3 py-2.5 font-titulo text-base font-extrabold uppercase tracking-tight md:px-4 md:text-lg">
        {nomeDoDia(dia)}
      </h2>
      {doDia.length === 0 ? (
        <div className="p-3 md:p-4">
          <EstadoVazio titulo="Nada marcado neste dia." compacto acao={dia >= hoje ? { href: `/org/reunioes/nova?dia=${dia}`, rotulo: "Marcar reunião" } : undefined}>
            Tarefas com data e reuniões aparecem aqui. Defina o prazo de uma tarefa para vê-la no calendário.
          </EstadoVazio>
        </div>
      ) : (
        <ul>
          {doDia.map((item) => (
            <li key={`${item.tipo}-${item.id}`} className="flex gap-3 border-b border-borda p-3 last:border-b-0 md:px-4">
              <span aria-hidden="true" className={`w-1.5 shrink-0 self-stretch ${corDoItem(item)}`} />
              {item.tipo === "reuniao" ? (
                <Reuniao r={item} />
              ) : item.tipo === "debate" ? (
                <div className="min-w-0 flex-1">
                  <p className="rotulo flex flex-wrap items-center gap-x-2 text-[10px] text-suave">
                    <span className="bg-roxo px-1.5 py-0.5 font-bold text-sobre-roxo">Debate</span>
                    <span className="font-bold text-texto">{item.hora}</span>
                    {!item.publicado && <span>Ainda não publicado no grupo</span>}
                  </p>
                  <p className="mt-1 text-sm font-bold">{item.titulo}</p>
                  {item.descricao && <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[13px] text-suave">{item.descricao}</p>}
                </div>
              ) : (
                <div className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="rotulo text-[10px] text-suave">
                      {codigo(item.numero)}
                      {item.contexto && ` · ${item.contexto}`}
                    </p>
                    <LinkLocal
                      href={linkDaTarefa(item.id)}
                      className={`flex min-h-11 md:min-h-9 items-center text-sm font-bold hover:text-marca-texto hover:underline ${item.status === "concluida" ? "line-through opacity-70" : ""}`}
                    >
                      {item.titulo}
                    </LinkLocal>
                    <p className={`text-xs ${item.atrasada ? "font-bold text-marca-texto" : "text-suave"}`}>
                      {item.atrasada && "Atrasada · "}
                      {situacao(item, dia)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3">
                    <span className="flex -space-x-1.5" title={item.executores.map((i) => porId.get(i)?.nome ?? "Membro").join(", ")}>
                      {item.executores.slice(0, 3).map((i) => (
                        <Avatar key={i} pessoa={porId.get(i) ?? { id: i, nome: null }} tamanho="sm" />
                      ))}
                      {item.executores.length > 3 && <span className="pl-2.5 font-mono text-[11px] text-suave">+{item.executores.length - 3}</span>}
                    </span>
                    <EtiquetaStatus status={item.status} />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
