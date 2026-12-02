"use client";

import { useState, useTransition } from "react";
import { TbChevronDown, TbChevronRight, TbColumns3, TbDownload, TbSearch, TbX } from "react-icons/tb";
import { salvarColunasAction } from "@/app/org/projetos/acoes-abas";
import { MenuSuspenso } from "@/components/paginas/MenuSuspenso";
import { BarraDeMassa } from "@/components/tarefas/BarraDeMassa";
import { CaixaDaLinha, CaixaDeSelecao } from "@/components/tarefas/CaixaDeSelecao";
import { Cadeado } from "@/components/tarefas/Cadeado";
import { CelulaData, CelulaGrupo, CelulaOpcao, CelulaTitulo } from "@/components/tarefas/Celulas";
import { CelulaPessoa } from "@/components/tarefas/CelulaPessoa";
import { useSelecao } from "@/components/tarefas/useSelecao";
import { corDoGrupo, type GrupoBasico } from "@/lib/grupos-tipos";
import { progressoDe } from "@/lib/progresso";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { PRIORIDADE_OPCOES, STATUS_OPCOES } from "@/lib/tarefas-campos";
import {
  agruparPor,
  COLUNAS,
  filtrandoTabela,
  filtrar,
  montarCsv,
  ordenar,
  SEM_FILTROS,
  type Agrupar,
  type ChaveColuna,
  type FiltrosDaTabela,
  type Ordem,
} from "@/lib/tabela";
import { codigo } from "@/lib/vinculos/tipos";
import { EstadoVazio } from "@/components/ui/EstadoVazio";

/** Largura de cada coluna em px; o título é a que estica (e nunca fica abaixo do mínimo). */
const LARGURA: Record<ChaveColuna, number> = {
  codigo: 60,
  titulo: 220,
  grupo: 140,
  solicitante: 96,
  executor: 92,
  prioridade: 100,
  status: 124,
  inicio: 116,
  entrega: 116,
  pct: 76,
};
const campo = "min-h-11 w-full min-w-0 border-2 border-borda-forte bg-superficie px-2 text-sm hover:border-texto md:min-h-9 md:w-auto";

type Linha = { tarefa: TarefaDb; sub: boolean; porSubtarefa?: boolean };

export function TabelaProjeto({
  projetoId,
  grupos,
  tarefas,
  membros,
  hoje,
  caminho,
  colunasIniciais,
}: {
  projetoId: string;
  grupos: GrupoBasico[];
  tarefas: TarefaDb[];
  membros: Pessoa[];
  hoje: string;
  /** Endereço desta aba: a janela da tarefa abre por cima dela. */
  caminho: string;
  colunasIniciais: ChaveColuna[];
}) {
  const [colunas, setColunas] = useState<ChaveColuna[]>(colunasIniciais);
  const [filtros, setFiltros] = useState<FiltrosDaTabela>(SEM_FILTROS);
  const [ordem, setOrdem] = useState<Ordem>(null);
  const [agrupar, setAgrupar] = useState<Agrupar>("nenhum");
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set());
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const ordemDoGrupo = new Map(grupos.map((g, i) => [g.id, i]));
  const grupoPorId = new Map(grupos.map((g) => [g.id, g]));
  const pessoaPorId = new Map(membros.map((m) => [m.id, m]));
  const nomeDe = (id: string | null) => (id ? pessoaPorId.get(id)?.nome?.trim() || "Membro" : "");

  // Ordem do quadro: grupo e, dentro dele, a ordem manual.
  const base = [...tarefas].sort(
    (a, b) =>
      (ordemDoGrupo.get(a.grupo_id ?? "") ?? 9999) - (ordemDoGrupo.get(b.grupo_id ?? "") ?? 9999) ||
      a.ordem - b.ordem ||
      (a.criado_em < b.criado_em ? -1 : 1),
  );
  const filtradas = filtrar(base, filtros, hoje);
  const ordenadas = ordenar(filtradas, ordem, { ordemDoGrupo });
  const blocos = agruparPor(ordenadas, agrupar, grupos);

  const abertaAgora = (i: { tarefa: TarefaDb; porSubtarefa: boolean }) => i.porSubtarefa || expandidas.has(i.tarefa.id);
  const linhasDoBloco = (itens: typeof ordenadas): Linha[] =>
    itens.flatMap((i) => [
      { tarefa: i.tarefa, sub: false, porSubtarefa: i.porSubtarefa },
      ...(abertaAgora(i) ? i.subtarefas.map((s): Linha => ({ tarefa: s, sub: true })) : []),
    ]);
  const todasAsLinhas = blocos.flatMap((b) => linhasDoBloco(b.itens));
  const naTela = blocos.filter((b) => !recolhidos.has(b.chave)).flatMap((b) => linhasDoBloco(b.itens));
  const existentes = ordenadas.flatMap((i) => [i.tarefa.id, ...i.subtarefas.map((s) => s.id)]);
  const selecao = useSelecao(existentes, naTela.map((l) => l.tarefa.id));

  const alternar = (conjunto: Set<string>, definir: (s: Set<string>) => void, id: string) => {
    const novo = new Set(conjunto);
    if (!novo.delete(id)) novo.add(id);
    definir(novo);
  };

  const mostra = (c: ChaveColuna) => colunas.includes(c);
  const visiveis = COLUNAS.filter((c) => mostra(c.chave));
  const modelo = `28px 28px ${visiveis.map((c) => (c.chave === "titulo" ? `minmax(${LARGURA.titulo}px,1fr)` : `${LARGURA[c.chave]}px`)).join(" ")}`;
  // 56 das duas primeiras colunas, 8 de folga das bordas e 6 de espaço entre cada coluna.
  const larguraMinima = 64 + visiveis.reduce((soma, c) => soma + LARGURA[c.chave] + 6, 0) + 12;

  function escolherColunas(novas: ChaveColuna[]) {
    setColunas(novas);
    setErro(null);
    iniciar(async () => {
      const r = await salvarColunasAction(projetoId, novas);
      if (r.erro) setErro(r.erro);
    });
  }
  function ordenarPor(coluna: ChaveColuna) {
    // Primeiro clique: crescente; segundo: decrescente; terceiro: volta à ordem do quadro.
    setOrdem((o) => (o?.coluna !== coluna ? { coluna, direcao: "asc" } : o.direcao === "asc" ? { coluna, direcao: "desc" } : null));
  }
  function exportar() {
    const linhas = ordenadas.flatMap((i) => [
      { tarefa: i.tarefa, sub: false },
      ...i.subtarefas.map((s) => ({ tarefa: s, sub: true })),
    ]);
    const csv = montarCsv(linhas, visiveis.map((c) => c.chave), {
      grupo: (id) => (id ? (grupoPorId.get(id)?.nome ?? "") : ""),
      pessoa: nomeDe,
    });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tarefas-${hoje}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const total = tarefas.length;
  const mostradas = ordenadas.length;
  const nTarefas = selecao.ids.filter((id) => tarefas.some((t) => t.id === id)).length;
  const nSubs = selecao.ids.length - nTarefas;
  const detalhe = nTarefas && nSubs ? `${nTarefas} ${nTarefas === 1 ? "tarefa" : "tarefas"} · ${nSubs} ${nSubs === 1 ? "subtarefa" : "subtarefas"}` : undefined;
  const idsDaTela = naTela.map((l) => l.tarefa.id);

  function celula(l: Linha, c: ChaveColuna) {
    const t = l.tarefa;
    switch (c) {
      case "codigo":
        return <span className={`font-mono text-[11px] ${l.sub ? "text-suave" : "font-bold"}`}>{codigo(t.numero)}</span>;
      case "titulo":
        return (
          <div className={`flex min-w-0 items-center gap-2 ${l.sub ? "pl-3" : ""}`}>
            <Cadeado bloqueios={t.bloqueios} status={t.status} />
            <CelulaTitulo id={t.id} valor={t.titulo} href={`${caminho}?tarefa=${t.id}`} riscado={t.status === "concluida"} compacto />
            {l.porSubtarefa && <span className="rotulo shrink-0 text-[9px] text-suave">por subtarefa</span>}
          </div>
        );
      case "grupo":
        return l.sub ? <span aria-hidden="true" /> : <CelulaGrupo id={t.id} valor={t.grupo_id ?? ""} grupos={grupos} />;
      case "solicitante":
        return <CelulaPessoa id={t.id} chave="solicitante_id" valor={t.solicitante_id ?? ""} membros={membros} rotulo="Solicitante" />;
      case "executor":
        return <CelulaPessoa id={t.id} chave="responsavel_id" valor={t.responsavel_id ?? ""} extras={t.executores_extra} membros={membros} rotulo="Executor" />;
      case "prioridade":
        return <CelulaOpcao id={t.id} chave="prioridade" valor={t.prioridade ?? ""} opcoes={PRIORIDADE_OPCOES} rotulo="Prioridade" />;
      case "status":
        return <CelulaOpcao id={t.id} chave="status" valor={t.status} opcoes={STATUS_OPCOES} rotulo="Status" />;
      case "inicio":
        return <CelulaData id={t.id} chave="data_inicio" valor={t.data_inicio ?? ""} rotulo="Início" />;
      case "entrega":
        return <CelulaData id={t.id} chave="prazo" valor={t.prazo ?? ""} rotulo="Entrega" alerta={t.status !== "concluida" && !!t.prazo && t.prazo < hoje} />;
      case "pct": {
        const feita = t.status === "concluida";
        const pct = l.sub ? (feita ? 100 : 0) : progressoDe([t]).pct;
        const subs = t.subtarefas.length;
        const feitas = t.subtarefas.filter((s) => s.status === "concluida").length;
        const frase = l.sub || !subs ? (feita ? "Concluída" : "Não concluída") : feita ? "Concluída" : `${feitas} de ${subs} subtarefas concluídas`;
        return (
          <span title={frase} className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
            <span aria-hidden="true" className="h-1.5 w-6 shrink-0 bg-sutil">
              <span className="block h-full bg-ouro" style={{ width: `${pct}%` }} />
            </span>
            {pct}%
          </span>
        );
      }
    }
  }

  function renderLinha(l: Linha) {
    const t = l.tarefa;
    const marcada = selecao.marcada(t.id);
    const abertas = expandidas.has(t.id) || !!l.porSubtarefa;
    return (
      <div
        key={t.id}
        role="row"
        data-tarefa={t.id}
        style={{ gridTemplateColumns: modelo }}
        className={`grid items-center gap-x-1.5 border-b border-borda px-1 hover:bg-sutil ${marcada ? "bg-sutil" : l.sub ? "bg-sutil/60" : ""}`}
      >
        <span role="cell" className="flex size-7 items-center justify-center">
          <CaixaDaLinha marcada={marcada} alternar={(intervalo) => selecao.alternar(t.id, intervalo)} rotulo={`Selecionar ${l.sub ? "a subtarefa" : "a tarefa"} ${t.titulo}`} />
        </span>
        <span role="cell" className="flex size-7 items-center justify-center">
          {!l.sub && t.subtarefas.length > 0 && (
            <button
              type="button"
              aria-expanded={abertas}
              disabled={!!l.porSubtarefa}
              aria-label={`${abertas ? "Recolher" : "Mostrar"} as subtarefas de ${t.titulo}`}
              onClick={() => alternar(expandidas, setExpandidas, t.id)}
              className="relative flex size-7 items-center justify-center after:absolute after:-inset-2 after:content-[''] hover:bg-inverso hover:text-sobre-inverso disabled:opacity-40"
            >
              <TbChevronRight size={15} aria-hidden="true" className={`transition-transform ${abertas ? "rotate-90" : ""}`} />
            </button>
          )}
        </span>
        {visiveis.map((c) => (
          <div key={c.chave} role="cell" className="min-w-0">
            {celula(l, c.chave)}
          </div>
        ))}
      </div>
    );
  }

  const selecionarTudo = (
    <CaixaDeSelecao
      marcadas={idsDaTela.filter(selecao.marcada).length}
      total={idsDaTela.length}
      aoMudar={(marcar) => selecao.definir(idsDaTela, marcar)}
      rotulo="Selecionar tudo o que está na tela"
    />
  );

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-titulo text-xl font-black uppercase tracking-tight md:text-2xl">Tabela</h2>
        <p className="rotulo text-suave" aria-live="polite">
          {filtrandoTabela(filtros) ? `${mostradas} de ${total} tarefas` : `${total} ${total === 1 ? "tarefa" : "tarefas"}`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
        <label className="relative col-span-2 flex min-w-0 flex-1 basis-48 items-center md:max-w-72">
          <TbSearch size={16} aria-hidden="true" className="pointer-events-none absolute left-2 text-suave" />
          <input
            type="search"
            aria-label="Buscar por título ou código"
            placeholder="Buscar título ou T-12"
            value={filtros.busca}
            onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })}
            className={`${campo} w-full pl-8`}
          />
        </label>
        <select aria-label="Filtrar por grupo" value={filtros.grupo} onChange={(e) => setFiltros({ ...filtros, grupo: e.target.value })} className={campo}>
          <option value="">Todos os grupos</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por executor" value={filtros.executor} onChange={(e) => setFiltros({ ...filtros, executor: e.target.value })} className={campo}>
          <option value="">Todos os executores</option>
          <option value="ninguem">Sem executor</option>
          {membros.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome?.trim() || "Membro"}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por status" value={filtros.status} onChange={(e) => setFiltros({ ...filtros, status: e.target.value })} className={campo}>
          <option value="">Todos os status</option>
          {STATUS_OPCOES.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por prioridade" value={filtros.prioridade} onChange={(e) => setFiltros({ ...filtros, prioridade: e.target.value })} className={campo}>
          <option value="">Todas as prioridades</option>
          {PRIORIDADE_OPCOES.filter((o) => o.valor).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
          <input type="checkbox" checked={filtros.atrasadas} onChange={(e) => setFiltros({ ...filtros, atrasadas: e.target.checked })} className="size-4 accent-marca" />
          Só atrasadas
        </label>
        {filtrandoTabela(filtros) && (
          <button type="button" onClick={() => setFiltros(SEM_FILTROS)} className="rotulo inline-flex min-h-11 items-center gap-1 text-marca-texto underline md:min-h-9">
            <TbX size={14} aria-hidden="true" />
            Limpar filtros
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="rotulo text-suave">Agrupar</span>
          <select value={agrupar} onChange={(e) => setAgrupar(e.target.value as Agrupar)} className={campo}>
            <option value="nenhum">Sem agrupar</option>
            <option value="grupo">Por grupo</option>
            <option value="status">Por status</option>
          </select>
        </label>
        <MenuSuspenso
          rotulo="Mostrar ou esconder colunas"
          botao={
            <>
              <TbColumns3 size={16} aria-hidden="true" />
              <span className="rotulo">Colunas</span>
            </>
          }
          className="flex min-h-11 items-center gap-2 border-2 border-borda-forte px-3 hover:border-texto md:min-h-9"
        >
          {() => (
            <fieldset className="w-56">
              <legend className="rotulo px-3 py-2 text-suave">Colunas visíveis</legend>
              {COLUNAS.map((c) => (
                <label key={c.chave} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm hover:bg-superficie md:min-h-9">
                  <input
                    type="checkbox"
                    checked={mostra(c.chave)}
                    disabled={c.fixa}
                    onChange={(e) => escolherColunas(COLUNAS.map((x) => x.chave).filter((k) => (k === c.chave ? e.target.checked : colunas.includes(k))))}
                    className="size-4 accent-marca"
                  />
                  {c.rotulo}
                </label>
              ))}
              <p className="px-3 py-2 text-xs text-suave">A escolha fica salva para você, neste projeto.</p>
            </fieldset>
          )}
        </MenuSuspenso>
        <button type="button" onClick={exportar} disabled={mostradas === 0} className="flex min-h-11 items-center gap-2 border-2 border-borda-forte px-3 hover:border-texto disabled:opacity-50 md:min-h-9">
          <TbDownload size={16} aria-hidden="true" />
          <span className="rotulo">Exportar CSV</span>
        </button>
      </div>

      {erro && (
        <p role="alert" className="text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}

      {total === 0 ? (
        <EstadoVazio titulo="Este projeto ainda não tem tarefas." acao={{ href: `/org/projetos/${projetoId}`, rotulo: "Ir para o quadro" }}>
          Crie a primeira no quadro principal; ela aparece aqui na tabela.
        </EstadoVazio>
      ) : mostradas === 0 ? (
        <p className="border-2 border-borda bg-superficie p-4 text-[15px] text-suave">Nenhuma tarefa combina com os filtros.</p>
      ) : (
        <div className="overflow-x-auto border-2 border-borda bg-superficie [scrollbar-width:thin]">
          <div role="table" aria-label="Tarefas do projeto" aria-rowcount={todasAsLinhas.length + 1} style={{ minWidth: larguraMinima }}>
            <div role="row" style={{ gridTemplateColumns: modelo }} className="grid items-center gap-x-1.5 border-b-2 border-borda-forte bg-sutil px-1">
              <span role="columnheader" className="flex size-7 items-center justify-center">
                {selecionarTudo}
              </span>
              <span role="columnheader" aria-label="Subtarefas" />
              {visiveis.map((c) => {
                const ativa = ordem?.coluna === c.chave ? ordem.direcao : null;
                return (
                  <span key={c.chave} role="columnheader" aria-sort={ativa ? (ativa === "asc" ? "ascending" : "descending") : "none"}>
                    <button
                      type="button"
                      onClick={() => ordenarPor(c.chave)}
                      title={`Ordenar por ${c.rotulo}`}
                      className="rotulo flex min-h-11 w-full items-center gap-1 text-left text-[10px] text-suave hover:text-texto md:min-h-8"
                    >
                      {c.rotulo}
                      {ativa && (ativa === "asc" ? <TbChevronDown size={12} aria-hidden="true" className="rotate-180" /> : <TbChevronDown size={12} aria-hidden="true" />)}
                    </button>
                  </span>
                );
              })}
            </div>
            {blocos.map((b) => {
              const mostrar = !recolhidos.has(b.chave);
              return (
                <div key={b.chave} role="rowgroup">
                  {agrupar !== "nenhum" && (
                    <div role="row" className="flex items-center border-b border-borda bg-sutil">
                      <button
                        type="button"
                        aria-expanded={mostrar}
                        onClick={() => alternar(recolhidos, setRecolhidos, b.chave)}
                        className="flex min-h-11 w-full items-center gap-2 px-2 text-left hover:text-marca-texto md:min-h-9"
                      >
                        <TbChevronRight size={16} aria-hidden="true" className={`shrink-0 transition-transform ${mostrar ? "rotate-90" : ""}`} />
                        {b.cor && <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: corDoGrupo(b.cor) }} />}
                        <span className="font-titulo text-[13px] font-extrabold uppercase tracking-tight">{b.rotulo}</span>
                        <span className="rotulo text-suave">
                          {b.itens.length} {b.itens.length === 1 ? "tarefa" : "tarefas"} · {progressoDe(b.itens.map((i) => i.tarefa)).pct}%
                        </span>
                      </button>
                    </div>
                  )}
                  {mostrar && linhasDoBloco(b.itens).map(renderLinha)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selecao.ids.length > 0 && (
        <BarraDeMassa
          ids={selecao.ids}
          membros={membros}
          hoje={hoje}
          rotulo="Ações para os itens selecionados"
          aoLimpar={selecao.limpar}
          nota={detalhe}
          className="sticky bottom-[4.75rem] z-30 border-2 border-inverso md:bottom-4"
        />
      )}
    </div>
  );
}
