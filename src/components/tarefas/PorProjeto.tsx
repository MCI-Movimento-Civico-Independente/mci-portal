"use client";

import Link from "next/link";
import { useState } from "react";
import { LinkLocal } from "@/components/LinkLocal";
import { Avatar } from "@/components/ui/Avatar";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { formatarPrazo } from "@/lib/datas";
import type { ComiteBasico, ProjetoResumo } from "@/lib/organizacao";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { PRIORIDADE_OPCOES, STATUS_OPCOES } from "@/lib/tarefas-campos";
import { codigo } from "@/lib/vinculos/tipos";
import { CelulaOpcao } from "./Celulas";

type Filtro = "abertas" | "atrasadas" | "a_fazer" | "em_andamento" | "em_revisao" | "concluida";

/** Chave do grupo das tarefas sem projeto (os demais grupos usam o slug do comitê). */
const AVULSAS = "avulsas";

const BLOCOS: { id: Filtro; rotulo: string; cor: string }[] = [
  { id: "abertas", rotulo: "Em aberto", cor: "text-texto" },
  { id: "atrasadas", rotulo: "Atrasadas", cor: "text-marca-texto" },
  { id: "a_fazer", rotulo: "A fazer", cor: "text-texto" },
  { id: "em_andamento", rotulo: "Em andamento", cor: "text-texto" },
  { id: "em_revisao", rotulo: "Em revisão", cor: "text-texto" },
  { id: "concluida", rotulo: "Concluídas", cor: "text-verde-texto" },
];

const atrasada = (t: TarefaDb, hoje: string) => t.status !== "concluida" && !!t.prazo && t.prazo < hoje;

function passa(t: TarefaDb, filtro: Filtro, hoje: string) {
  if (filtro === "abertas") return t.status !== "concluida";
  if (filtro === "atrasadas") return atrasada(t, hoje);
  return t.status === filtro;
}

/** "03/12" em Brasília. */
const diaMes = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

const nomeCurto = (nome: string) => nome.replace(/^Comitê de /, "");

type Contexto = { hoje: string; qs: string; pessoas: Map<string, Pessoa>; nomesDeComite: Map<string, string> };

/** Fotos de quem executa a tarefa (até três); com uma pessoa só, o nome aparece junto em tela larga. */
function Executores({ t, pessoas }: { t: TarefaDb; pessoas: Map<string, Pessoa> }) {
  const lista = [t.responsavel_id, ...t.executores_extra]
    .map((id) => (id ? pessoas.get(id) : undefined))
    .filter((p): p is Pessoa => !!p);
  if (!lista.length) return <span className="text-xs text-suave">Sem executor</span>;
  const nomes = lista.map((p) => p.nome?.trim() || "Membro").join(", ");
  return (
    <span className="flex min-w-0 items-center gap-2" title={nomes}>
      <span className="flex shrink-0 -space-x-2">
        {lista.slice(0, 3).map((p) => (
          <Avatar key={p.id} pessoa={p} />
        ))}
      </span>
      {lista.length > 3 && <span aria-hidden="true" className="rotulo text-suave">+{lista.length - 3}</span>}
      {lista.length === 1 && (
        <span aria-hidden="true" className="hidden truncate text-[13px] xl:inline">
          {nomes}
        </span>
      )}
      <span className="sr-only">Executor: {nomes}</span>
    </span>
  );
}

function Linha({ t, ctx }: { t: TarefaDb; ctx: Contexto }) {
  const feita = t.status === "concluida";
  const feitas = t.subtarefas.filter((s) => s.status === "concluida").length;
  const prazo = feita
    ? t.concluida_em
      ? `Feita em ${diaMes(t.concluida_em)}`
      : "Concluída"
    : formatarPrazo(t.prazo, ctx.hoje);
  const prioridade = t.prioridade ? PRIORIDADE_OPCOES.find((o) => o.valor === t.prioridade)?.rotulo : null;

  const detalhes = [
    !feita && t.bloqueios.length ? `Depende de ${t.bloqueios.map(codigo).join(", ")}` : null,
    t.subtarefas.length ? `${feitas}/${t.subtarefas.length} subtarefas` : null,
    !t.projeto_id && t.comite_slug ? ctx.nomesDeComite.get(t.comite_slug) : null,
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-borda px-4 py-3 lg:grid lg:grid-cols-[3.5rem_minmax(0,1fr)_4.5rem_5rem_8.5rem_9rem] lg:gap-x-4 xl:grid-cols-[3.5rem_minmax(0,1fr)_4.5rem_11rem_8.5rem_9rem]">
      <span className="rotulo order-3 text-suave lg:order-none">{codigo(t.numero)}</span>
      <div className="order-first min-w-0 basis-full lg:order-none">
        <LinkLocal
          href={`/org/tarefas?${ctx.qs ? `${ctx.qs}&` : ""}tarefa=${t.id}`}
          className={`text-[15px] font-semibold leading-snug hover:text-marca-texto hover:underline ${feita ? "line-through" : ""}`}
        >
          {t.titulo}
        </LinkLocal>
        {detalhes.length > 0 && <p className="mt-0.5 text-xs text-suave">{detalhes.join(" · ")}</p>}
      </div>
      <span className="rotulo hidden text-suave lg:block">{prioridade}</span>
      <div className="order-2 min-w-0 lg:order-none">
        <Executores t={t} pessoas={ctx.pessoas} />
      </div>
      <span className={`order-2 text-[13px] lg:order-none ${atrasada(t, ctx.hoje) ? "font-bold text-marca-texto" : "text-suave"}`}>{prazo}</span>
      <div className="order-1 w-36 lg:order-none lg:w-auto">
        <CelulaOpcao id={t.id} chave="status" valor={t.status} opcoes={STATUS_OPCOES} rotulo={`Status de ${t.titulo}`} />
      </div>
    </li>
  );
}

function CartaoProjeto({
  projeto,
  visiveis,
  concluidas,
  ctx,
}: {
  /** Sem projeto: o cartão das tarefas avulsas. */
  projeto: ProjetoResumo | null;
  visiveis: TarefaDb[];
  concluidas: TarefaDb[];
  ctx: Contexto;
}) {
  const [aberto, setAberto] = useState(false);
  const progresso = projeto?.progresso;

  return (
    <article className="border-2 border-borda bg-superficie">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="text-[17px] font-bold leading-snug">{projeto?.nome ?? "Tarefas avulsas"}</h3>
          {progresso && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span aria-hidden="true" className="h-1.5 w-44 max-w-full bg-sutil">
                <span className="block h-full bg-ouro" style={{ width: `${progresso.pct}%` }} />
              </span>
              <span className="rotulo font-bold">{progresso.pct}%</span>
              <span className="rotulo text-suave">
                {progresso.feitas} de {progresso.tarefas} {progresso.tarefas === 1 ? "tarefa" : "tarefas"} do projeto
              </span>
            </div>
          )}
        </div>
        {projeto && (
          <Link
            href={`/org/projetos/${projeto.id}`}
            className="inline-flex min-h-11 shrink-0 items-center border-2 border-borda-forte px-4 text-sm font-bold hover:border-inverso hover:bg-inverso hover:text-sobre-inverso"
          >
            Abrir projeto →
          </Link>
        )}
      </div>

      <ul>
        {visiveis.map((t) => (
          <Linha key={t.id} t={t} ctx={ctx} />
        ))}
      </ul>

      {concluidas.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={aberto}
            onClick={() => setAberto(!aberto)}
            className="min-h-11 w-full border-t border-borda px-4 text-left text-[13px] font-bold text-verde-texto hover:bg-sutil"
          >
            <span aria-hidden="true">{aberto ? "▾" : "▸"}</span> Concluídas ({concluidas.length})
          </button>
          {aberto && (
            <ul className="opacity-75">
              {concluidas.map((t) => (
                <Linha key={t.id} t={t} ctx={ctx} />
              ))}
            </ul>
          )}
        </>
      )}
    </article>
  );
}

/**
 * Visão "Por projeto" das tarefas: resumo clicável por situação, filtro rápido por comitê
 * e as tarefas agrupadas por comitê e projeto. O filtro é só da tela (não vai à URL).
 */
export function PorProjeto({
  tarefas,
  projetos,
  comites,
  membros,
  hoje,
  qs,
  novaTarefaHref,
}: {
  tarefas: TarefaDb[];
  projetos: ProjetoResumo[];
  comites: ComiteBasico[];
  membros: Pessoa[];
  hoje: string;
  qs: string;
  novaTarefaHref: string;
}) {
  const [filtro, setFiltro] = useState<Filtro>("abertas");
  const [chipEscolhido, setChip] = useState<string | null>(null);

  if (!tarefas.length) {
    return (
      <EstadoVazio titulo="Nenhuma tarefa por aqui." acao={{ href: novaTarefaHref, rotulo: "Criar tarefa" }} compacto>
        Tarefas novas e as que passarem para você aparecem aqui.
      </EstadoVazio>
    );
  }

  const porId = new Map(projetos.map((p) => [p.id, p]));
  const ctx: Contexto = { hoje, qs, pessoas: new Map(membros.map((m) => [m.id, m])), nomesDeComite: new Map(comites.map((c) => [c.slug, nomeCurto(c.nome)])) };
  const grupoDe = (t: TarefaDb) => (t.projeto_id ? (porId.get(t.projeto_id)?.comite_slug ?? AVULSAS) : AVULSAS);

  // Um filtro rápido para cada grupo que tem alguma tarefa, na ordem dos comitês.
  const presentes = new Set(tarefas.map(grupoDe));
  const grupos = [
    ...comites.filter((c) => presentes.has(c.slug)).map((c) => ({ id: c.slug, nome: c.nome, chip: nomeCurto(c.nome) })),
    ...(presentes.has(AVULSAS) ? [{ id: AVULSAS, nome: "Fora de projeto", chip: "Fora de projeto" }] : []),
  ];
  // Se o grupo escolhido deixou de ter tarefas (ex.: trocou de "Minhas" para "Todas"), volta a mostrar tudo.
  const chip = grupos.some((g) => g.id === chipEscolhido) ? chipEscolhido : null;
  const doChip = chip ? tarefas.filter((t) => grupoDe(t) === chip) : tarefas;

  const secoes = grupos
    .filter((g) => !chip || g.id === chip)
    .map((g) => {
      // Cada projeto do grupo vira um cartão; as avulsas ficam num cartão só.
      const porProjeto = new Map<string, TarefaDb[]>();
      for (const t of doChip) {
        if (grupoDe(t) !== g.id) continue;
        const chave = g.id === AVULSAS ? AVULSAS : t.projeto_id!;
        porProjeto.set(chave, [...(porProjeto.get(chave) ?? []), t]);
      }
      const cartoes = [...porProjeto]
        .map(([chave, itens]) => ({
          chave,
          projeto: porId.get(chave) ?? null,
          visiveis: itens.filter((t) => passa(t, filtro, hoje)),
          concluidas: filtro === "abertas" ? itens.filter((t) => t.status === "concluida") : [],
        }))
        .filter((c) => c.visiveis.length > 0)
        .sort((a, b) => (a.projeto?.nome ?? "").localeCompare(b.projeto?.nome ?? "", "pt-BR"));
      return { ...g, cartoes, total: cartoes.reduce((n, c) => n + c.visiveis.length, 0) };
    })
    .filter((g) => g.cartoes.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label="Resumo por situação" className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3">
        {BLOCOS.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={filtro === b.id}
            // Clicar de novo no número escolhido volta ao padrão.
            onClick={() => setFiltro(filtro === b.id ? "abertas" : b.id)}
            className={`flex flex-col gap-1.5 border-2 p-3 text-left md:px-4 ${filtro === b.id ? "border-inverso bg-sutil" : "border-borda bg-superficie hover:border-borda-forte"}`}
          >
            <span className={`font-impacto text-4xl leading-none ${b.cor}`}>{doChip.filter((t) => passa(t, b.id, hoje)).length}</span>
            <span className="rotulo">{b.rotulo}</span>
          </button>
        ))}
      </div>

      <div role="group" aria-label="Comitê" className="flex flex-wrap gap-2">
        {[{ id: null, chip: "Todos os comitês" }, ...grupos].map((g) => (
          <button
            key={g.id ?? "todos"}
            type="button"
            aria-pressed={chip === g.id}
            onClick={() => setChip(g.id)}
            className={`min-h-11 border px-3.5 text-[13px] font-bold ${
              chip === g.id ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:border-inverso"
            }`}
          >
            {g.chip}
          </button>
        ))}
      </div>

      {secoes.length === 0 && (
        <p className="border-2 border-dashed border-borda-forte p-6 text-sm text-suave">
          {filtro === "abertas"
            ? "Nada em aberto. Clique no número de Concluídas para ver o que já foi feito."
            : "Nada com esse filtro. Clique em Em aberto para voltar."}
        </p>
      )}

      {secoes.map((g) => (
        <section key={g.id} aria-label={g.nome} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 border-b-2 border-borda pb-2">
            <h2 className="font-titulo text-lg font-black tracking-tight">{g.nome}</h2>
            <span className="rotulo text-suave">
              {g.total} {g.total === 1 ? "tarefa" : "tarefas"}
            </span>
          </div>
          {g.cartoes.map((c) => (
            <CartaoProjeto key={c.chave} projeto={c.projeto} visiveis={c.visiveis} concluidas={c.concluidas} ctx={ctx} />
          ))}
        </section>
      ))}
    </div>
  );
}
