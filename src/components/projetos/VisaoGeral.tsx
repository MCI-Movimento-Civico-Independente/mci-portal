"use client";

import Link from "next/link";
import { useState } from "react";
import { LinkLocal } from "@/components/LinkLocal";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { diaCurto } from "@/lib/calendario";
import { corDoGrupo, type GrupoBasico } from "@/lib/grupos-tipos";
import { fraseDoProgresso } from "@/lib/progresso";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { atrasadas, bateriaDe, cargaPorPessoa, doExecutor, periodoDoProjeto, proximasEntregas, type Bateria as DadosBateria } from "@/lib/visao-geral";
import { codigo } from "@/lib/vinculos/tipos";

const COR_DA_FATIA: Record<string, string> = {
  a_fazer: "bg-inverso text-sobre-inverso",
  em_andamento: "bg-ouro text-sobre-ouro",
  em_revisao: "bg-marca text-sobre-marca",
  concluida: "bg-verde text-sobre-verde",
};
const COR_DA_LEGENDA: Record<string, string> = { a_fazer: "bg-inverso", em_andamento: "bg-ouro", em_revisao: "bg-marca", concluida: "bg-verde" };
const CURTAS = 5;

/** Barra dividida pela quantidade de tarefas em cada status; cada pedaço abre o quadro filtrado. */
function Bateria({ titulo, cor, dados, href }: { titulo: string; cor?: string; dados: DadosBateria; href: (status: string) => string }) {
  const { progresso: p, fatias, total } = dados;
  const frase = fraseDoProgresso(p);
  return (
    <section aria-label={`Bateria: ${titulo}`} className="min-w-0">
      <div className="flex items-end justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 font-titulo text-sm font-extrabold uppercase tracking-tight md:text-base">
          {cor && <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: cor }} />}
          <span className="truncate">{titulo}</span>
        </h3>
        <p title={frase} className="shrink-0 font-impacto text-2xl leading-none md:text-3xl">
          {p.pct}%
        </p>
      </div>
      {total === 0 ? (
        <div className="mt-2 flex h-7 items-center border border-dashed border-borda-forte px-2 text-xs text-suave">Nenhuma tarefa</div>
      ) : (
        <div role="list" aria-label={`Tarefas de ${titulo} por status`} className="mt-2 flex h-7 gap-px bg-borda">
          {fatias
            .filter((f) => f.quantidade > 0)
            .map((f) => (
              <Link
                key={f.status}
                role="listitem"
                href={href(f.status)}
                scroll={false}
                style={{ flexGrow: f.quantidade, flexBasis: 0 }}
                title={`${f.rotulo}: ${f.quantidade} ${f.quantidade === 1 ? "tarefa" : "tarefas"} — abrir no quadro`}
                aria-label={`${titulo}, ${f.rotulo}: ${f.quantidade} ${f.quantidade === 1 ? "tarefa" : "tarefas"}. Abrir no quadro`}
                className={`flex min-w-5 items-center justify-center font-mono text-[11px] font-bold hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-texto ${COR_DA_FATIA[f.status]}`}
              >
                {f.quantidade}
              </Link>
            ))}
        </div>
      )}
      <ul className="rotulo mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-suave">
        {fatias.map((f) => (
          <li key={f.status} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 ${COR_DA_LEGENDA[f.status]}`} />
            {f.rotulo} · {f.quantidade}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Cartao({ titulo, children, id }: { titulo: string; children: React.ReactNode; id: string }) {
  return (
    <Card className="p-3 md:p-4" role="region" aria-labelledby={id}>
      <h3 id={id} className="rotulo-barras text-suave">
        {titulo}
      </h3>
      <div className="mt-2">{children}</div>
    </Card>
  );
}

const dataComAno = (d: string) => `${diaCurto(d)}/${d.slice(2, 4)}`;

export function VisaoGeral({
  grupos,
  tarefas,
  membros,
  hoje,
  caminho,
  caminhoDoQuadro,
}: {
  grupos: GrupoBasico[];
  tarefas: TarefaDb[];
  membros: Pessoa[];
  hoje: string;
  /** Endereço desta aba: a janela da tarefa abre por cima dela. */
  caminho: string;
  caminhoDoQuadro: string;
}) {
  const [executor, setExecutor] = useState("");
  const porId = new Map(membros.map((m) => [m.id, m]));
  const nome = (id: string) => porId.get(id)?.nome?.trim() || "Membro";
  const doFiltro = doExecutor(tarefas, executor);

  const hrefDoQuadro = (status: string, grupoId?: string) => {
    const q = new URLSearchParams({ status, ...(grupoId ? { grupo: grupoId } : {}), ...(executor ? { executor } : {}) });
    return `${caminhoDoQuadro}?${q}`;
  };

  const atrasadasAgora = atrasadas(doFiltro, hoje);
  const proximas = proximasEntregas(doFiltro, hoje, 7);
  const carga = cargaPorPessoa(doFiltro);
  const maior = Math.max(1, ...carga.map((c) => c.abertas));
  const periodo = periodoDoProjeto(doFiltro);
  const doProjeto = bateriaDe(doFiltro);
  // Tarefas sem grupo (raro) não têm bateria própria, mas contam na do projeto.
  const quantosGrupos = grupos.length;

  const lista = (itens: TarefaDb[], vazio: string, sufixo: (t: TarefaDb) => string) =>
    itens.length === 0 ? (
      <p className="text-sm text-suave">{vazio}</p>
    ) : (
      <ul className="divide-y divide-borda">
        {itens.slice(0, CURTAS).map((t) => (
          <li key={t.id}>
            <LinkLocal href={`${caminho}?tarefa=${t.id}`} className="flex min-h-11 items-center gap-2 text-sm hover:text-marca-texto md:min-h-9">
              <span className="shrink-0 font-mono text-[11px] font-bold">{codigo(t.numero)}</span>
              <span className="min-w-0 flex-1 truncate">{t.titulo}</span>
              <span className="shrink-0 font-mono text-[11px] text-suave">{sufixo(t)}</span>
            </LinkLocal>
          </li>
        ))}
        {itens.length > CURTAS && <li className="py-1.5 text-xs text-suave">e mais {itens.length - CURTAS}</li>}
      </ul>
    );

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-titulo text-xl font-black uppercase tracking-tight md:text-2xl">Visão geral</h2>
        <label className="flex items-center gap-2 text-sm">
          <span className="rotulo text-suave">Executor</span>
          <select
            value={executor}
            onChange={(e) => setExecutor(e.target.value)}
            className="min-h-11 border-2 border-borda-forte bg-superficie px-2 text-sm font-medium hover:border-texto md:min-h-9"
          >
            <option value="">Todas as pessoas</option>
            <option value="ninguem">Sem executor</option>
            {membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome?.trim() || "Membro"}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="p-3 md:p-5">
        <Bateria titulo="Projeto" dados={doProjeto} href={(status) => hrefDoQuadro(status)} />
        {quantosGrupos > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-5 border-t border-borda pt-4 md:grid-cols-2">
            {grupos.map((g) => (
              <Bateria
                key={g.id}
                titulo={g.nome}
                cor={corDoGrupo(g.cor)}
                dados={bateriaDe(doFiltro.filter((t) => t.grupo_id === g.id))}
                href={(status) => hrefDoQuadro(status, g.id)}
              />
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
        <Cartao id="vg-atrasadas" titulo={`Atrasadas · ${atrasadasAgora.length}`}>
          {lista(atrasadasAgora, "Nenhuma tarefa atrasada.", (t) => `venceu ${dataComAno(t.prazo!)}`)}
        </Cartao>
        <Cartao id="vg-proximas" titulo={`Próximas entregas (7 dias) · ${proximas.length}`}>
          {lista(proximas, "Nada vence nos próximos 7 dias.", (t) => (t.prazo === hoje ? "hoje" : dataComAno(t.prazo!)))}
        </Cartao>
        <Cartao id="vg-carga" titulo="Carga por pessoa · tarefas abertas">
          {carga.length === 0 ? (
            <p className="text-sm text-suave">Nenhuma tarefa aberta.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {carga.map((c) => (
                <li key={c.id ?? "ninguem"} className="flex items-center gap-2 text-sm">
                  <span className="flex w-36 shrink-0 items-center gap-1.5 md:w-44">
                    {c.id ? <Avatar pessoa={porId.get(c.id) ?? { id: c.id, nome: null }} tamanho="sm" /> : <span aria-hidden="true" className="size-6 shrink-0 rounded-full border-2 border-dashed border-borda-forte" />}
                    <span className="truncate">{c.id ? nome(c.id) : "Sem executor"}</span>
                  </span>
                  <span aria-hidden="true" className="h-3 flex-1 bg-sutil">
                    <span className="block h-full bg-marca" style={{ width: `${(c.abertas / maior) * 100}%` }} />
                  </span>
                  <span className="w-6 shrink-0 text-right font-mono text-xs font-bold">{c.abertas}</span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao id="vg-periodo" titulo="Período do projeto">
          {periodo.inicio ? (
            <p className="font-mono text-sm">
              <span className="font-bold">{periodo.inicio.split("-").reverse().join("/")}</span> a <span className="font-bold">{periodo.fim!.split("-").reverse().join("/")}</span>
            </p>
          ) : (
            <p className="text-sm text-suave">Nenhuma tarefa tem data ainda.</p>
          )}
          <p className="mt-1 text-xs text-suave">Da primeira data de início à última entrega, contando as subtarefas.</p>
        </Cartao>
      </div>
    </div>
  );
}
