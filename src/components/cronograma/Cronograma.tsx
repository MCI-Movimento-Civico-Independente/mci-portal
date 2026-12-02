"use client";

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type MouseEvent, type PointerEvent } from "react";
import { TbArrowBackUp, TbChevronRight, TbGripVertical } from "react-icons/tb";
import { atualizarPeriodoAction } from "@/app/org/tarefas/acoes";
import { LinkLocal } from "@/components/LinkLocal";
import { Avatar } from "@/components/ui/Avatar";
import { diaCurto, diasEntre, somarDias } from "@/lib/calendario";
import {
  arrastar,
  atrasada as estaAtrasada,
  conflita,
  ESCALAS,
  extremos,
  filtrando,
  formaDe,
  intervalo,
  montarLinhas,
  periodoDe,
  SEM_FILTRO,
  semDatas,
  temDatas,
  type Escala,
  type Filtros,
  type Modo,
  type Periodo,
} from "@/lib/cronograma";
import { corDoGrupo, type GrupoBasico } from "@/lib/grupos-tipos";
import { fraseDoProgresso, progressoDe } from "@/lib/progresso";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { STATUS_OPCOES } from "@/lib/tarefas-campos";
import type { Ligacao } from "@/lib/vinculos/dependencias";
import { codigo } from "@/lib/vinculos/tipos";
import { periodoDoGrupo } from "@/lib/visao-geral";
import { ATRASADA, COR_DO_STATUS, Marca } from "./Marca";
import { seguirPonteiro } from "./ponteiro";
import { Setas, type Seta } from "./Setas";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const CABECALHO = 48;
const FIM_DE_SEMANA = "color-mix(in srgb, var(--sutil) 60%, transparent)";

const consulta = "(max-width: 767px)";
const ouvirTela = (avisar: () => void) => {
  const m = window.matchMedia(consulta);
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
};

/** Mudanças de datas feitas arrastando, por projeto, para o Ctrl+Z desta visita. */
type Passo = { id: string; antes: Periodo; depois: Periodo };
const historico = new Map<string, Passo[]>();

const iguais = (a: Periodo, b: Periodo) => a.inicio === b.inicio && a.fim === b.fim;
const emPalavras = (p: Periodo) =>
  p.inicio && p.fim ? `${diaCurto(p.inicio)} → ${diaCurto(p.fim)}` : p.fim ? `entrega ${diaCurto(p.fim)}` : p.inicio ? `começa ${diaCurto(p.inicio)}` : "sem datas";
/** "17/06 – 03/07" na coluna da esquerda. */
const periodoEscrito = (p: Periodo) =>
  p.inicio && p.fim ? `${diaCurto(p.inicio)} – ${diaCurto(p.fim)}` : p.fim ? `até ${diaCurto(p.fim)}` : p.inicio ? `desde ${diaCurto(p.inicio)}` : "sem datas";
const executoresDe = (t: TarefaDb) => [t.responsavel_id, ...t.executores_extra].filter((i): i is string => !!i);

function Executores({ t, porId }: { t: TarefaDb; porId: Map<string, Pessoa> }) {
  const pessoas = executoresDe(t).map((i) => porId.get(i)).filter((p): p is Pessoa => !!p);
  const nomes = pessoas.length ? pessoas.map((p) => p.nome?.trim() || "Membro").join(", ") : "ninguém";
  return (
    <span role="img" aria-label={`Executor: ${nomes}`} title={`Executor: ${nomes}`} className="flex w-11 shrink-0 items-center justify-end">
      {pessoas[0] ? <Avatar pessoa={pessoas[0]} tamanho="sm" /> : <span className="size-6 rounded-full border-2 border-dashed border-borda-forte" />}
      {pessoas.length > 1 && <span className="ml-0.5 font-mono text-[10px] text-suave">+{pessoas.length - 1}</span>}
    </span>
  );
}

/** Linha do tempo do projeto (Gantt). Arrastar muda as datas; clicar abre a tarefa. */
export function Cronograma({
  projetoId,
  grupos,
  tarefas,
  ligacoes,
  membros,
  hoje,
  caminho,
}: {
  projetoId: string;
  grupos: GrupoBasico[];
  tarefas: TarefaDb[];
  ligacoes: Ligacao[];
  membros: Pessoa[];
  hoje: string;
  caminho: string;
}) {
  const celular = useSyncExternalStore(ouvirTela, () => window.matchMedia(consulta).matches, () => false);
  const [escolhida, setEscala] = useState<Escala | null>(null);
  const escala = escolhida ?? (celular ? "semana" : "mes");
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [passos, setPassos] = useState<Passo[]>(() => historico.get(projetoId) ?? []);
  const [salvando, iniciar] = useTransition();
  const [otimistas, aplicar] = useOptimistic<Record<string, Periodo>, [string, Periodo]>({}, (atual, [id, p]) => ({ ...atual, [id]: p }));
  // O que está na mão: uma barra (ou ponta) ou uma tarefa sem datas.
  const [barra, setBarra] = useState<{ id: string; periodo: Periodo } | null>(null);
  const [solta, setSolta] = useState<{ id: string; x: number; y: number; dia: string | null } | null>(null);

  const rolagem = useRef<HTMLDivElement>(null);
  const corpo = useRef<HTMLDivElement>(null);
  const anterior = useRef<{ inicio: string; dia: number; celular: boolean; rolado: number } | null>(null);
  const arrastou = useRef(false);
  const encerrar = useRef<(() => void) | null>(null);

  // As datas recém-salvas aparecem na hora, antes de a resposta chegar.
  const comDatas = (t: TarefaDb): TarefaDb => {
    const p = otimistas[t.id];
    return p ? { ...t, data_inicio: p.inicio, prazo: p.fim } : t;
  };
  const atuais = tarefas.map((t) => ({ ...comDatas(t), subtarefas: t.subtarefas.map(comDatas) }));
  const todas = atuais.flatMap((t) => [t, ...t.subtarefas]);
  const porId = new Map(todas.map((t) => [t.id, t]));
  const pessoas = new Map(membros.map((m) => [m.id, m]));

  // No celular, a semana inteira cabe ao lado da coluna dos códigos.
  const dia = celular && escala === "semana" ? 34 : ESCALAS.find((e) => e.valor === escala)!.dia;
  const coluna = celular ? 84 : 320;
  const alturaDaLinha = celular ? 44 : 40;
  const { inicio, dias } = intervalo(
    todas.flatMap((t) => [t.data_inicio, t.prazo]).filter((d): d is string => !!d),
    hoje,
    escala,
  );
  const largura = dias * dia;
  const x = (d: string) => diasEntre(inicio, d) * dia;

  const linhas = montarLinhas(grupos, atuais, { recolhidos, expandidas, filtros, hoje });
  const pendentes = semDatas(atuais, filtros, hoje);
  // Mesmo sem linhas, sobra espaço para soltar uma tarefa sem datas.
  const altura = Math.max(linhas.length, 3) * alturaDaLinha;

  // O período mostrado: o que está sendo arrastado, ou o gravado.
  const periodoNaTela = (t: TarefaDb) => (barra?.id === t.id ? barra.periodo : periodoDe(t));

  const pontos = new Map<string, { inicio: number; fim: number; y: number }>();
  linhas.forEach((l, i) => {
    if (l.tipo !== "tarefa") return;
    const p = periodoNaTela(l.tarefa);
    const e = extremos(p);
    if (!e) return;
    const meio = x(e.ate) + dia / 2;
    const marco = formaDe(p) === "marco";
    pontos.set(l.tarefa.id, {
      inicio: marco ? meio - 11 : x(e.de),
      fim: marco ? meio + 11 : x(e.ate) + dia,
      y: i * alturaDaLinha + alturaDaLinha / 2,
    });
  });

  const conflitos = new Map<string, string[]>();
  const setas: Seta[] = ligacoes.flatMap((l) => {
    const base = porId.get(l.dependeDe);
    const dependente = porId.get(l.tarefa);
    if (!base || !dependente) return [];
    const pb = periodoNaTela(base);
    const pd = periodoNaTela(dependente);
    let texto: string | null = null;
    if (conflita(pd, pb)) {
      texto = `${codigo(dependente.numero)} começa em ${diaCurto(pd.inicio ?? pd.fim!)}, antes de ${codigo(base.numero)} terminar (${diaCurto(pb.fim!)})`;
      conflitos.set(dependente.id, [...(conflitos.get(dependente.id) ?? []), texto]);
    }
    const de = pontos.get(base.id);
    const para = pontos.get(dependente.id);
    if (!de || !para) return [];
    return [{ chave: `${l.dependeDe}-${l.tarefa}`, de: { x: de.fim, y: de.y }, para: { x: para.inicio, y: para.y }, aviso: texto }];
  });

  /** Rolagem que deixa o dia de hoje perto da borda esquerda da linha do tempo. */
  const ateHoje = (caixa: HTMLElement) => Math.max(0, x(hoje) - (caixa.clientWidth - coluna) * 0.2);

  // Ao abrir, mostra hoje; mudando a escala ou o começo da linha, mantém o que estava à vista.
  useLayoutEffect(() => {
    const caixa = rolagem.current;
    if (!caixa) return;
    const a = anterior.current;
    caixa.scrollLeft = !a || a.celular !== celular ? ateHoje(caixa) : (diasEntre(inicio, a.inicio) + a.rolado / a.dia) * dia;
    anterior.current = { inicio, dia, celular, rolado: caixa.scrollLeft };
    caixa.style.setProperty("--rolado", `${caixa.scrollLeft}px`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando a geometria muda
  }, [inicio, dia, celular]);

  useEffect(() => () => encerrar.current?.(), []);

  function guardar(lista: Passo[]) {
    historico.set(projetoId, lista);
    setPassos(lista);
  }

  /** Salva pela mesma ação do quadro: mesmas permissões, mesmas regras e mesmo histórico. */
  function salvar(id: string, antes: Periodo, depois: Periodo, desfazendo = false) {
    const nome = codigo(porId.get(id)!.numero);
    const passo = { id, antes, depois };
    setErro(null);
    setAviso("");
    if (!desfazendo) guardar([...(historico.get(projetoId) ?? []), passo].slice(-50));
    iniciar(async () => {
      aplicar([id, depois]);
      const r = await atualizarPeriodoAction(id, depois.inicio ?? "", depois.fim ?? "");
      if (r.erro) {
        setErro(`${nome}: ${r.erro}`);
        if (!desfazendo) guardar((historico.get(projetoId) ?? []).filter((p) => p !== passo));
      } else {
        setAviso(desfazendo ? `Desfeito: ${nome} voltou para ${emPalavras(depois)}.` : `${nome}: ${emPalavras(depois)}.`);
      }
    });
  }

  function desfazer() {
    const lista = historico.get(projetoId) ?? [];
    const passo = lista[lista.length - 1];
    if (!passo) return;
    guardar(lista.slice(0, -1));
    const t = porId.get(passo.id);
    if (!t) return setErro("Não deu para desfazer: a tarefa não está mais no projeto.");
    // Alguém mudou as datas depois (aqui ou em outro lugar): não passa por cima.
    if (!iguais(periodoDe(t), passo.depois)) return setErro(`Não deu para desfazer: as datas de ${codigo(t.numero)} mudaram depois.`);
    salvar(passo.id, passo.depois, passo.antes, true);
  }

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z" || e.defaultPrevented) return;
      // Digitando ou com a tarefa aberta, o Ctrl+Z é do texto.
      if ((e.target as HTMLElement).closest?.("input:not([type=checkbox]), textarea, [contenteditable=true]")) return;
      if (document.querySelector("dialog[open]") || !historico.get(projetoId)?.length) return;
      e.preventDefault();
      desfazer();
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  });

  /**
   * O clique que encerra um arrasto (ou um arrasto cancelado) não abre a tarefa. Vale até o
   * próximo toque; o Enter do teclado (detail 0) sempre abre.
   */
  const aoClicar = (e: MouseEvent) => {
    if (arrastou.current && e.detail !== 0) e.preventDefault();
  };
  const terminou = (moveu: boolean) => {
    encerrar.current = null;
    arrastou.current = moveu;
  };

  function pegarBarra(e: PointerEvent, t: TarefaDb, modo: Modo) {
    arrastou.current = false;
    if (e.button !== 0 || celular || !rolagem.current) return;
    e.preventDefault();
    const antes = periodoDe(t);
    let depois = antes;
    encerrar.current = seguirPonteiro(e, {
      rolagem: rolagem.current,
      coluna,
      classe: modo === "mover" ? "arrastando" : "redimensionando",
      aoMover: ({ dx }) => {
        depois = arrastar(antes, modo, Math.round(dx / dia));
        setBarra({ id: t.id, periodo: depois });
      },
      aoSoltar: (moveu) => {
        terminou(moveu);
        setBarra(null);
        if (!iguais(antes, depois)) salvar(t.id, antes, depois);
      },
      aoCancelar: () => {
        terminou(true);
        setBarra(null);
      },
    });
  }

  function pegarSemData(e: PointerEvent, t: TarefaDb, pai: TarefaDb | null) {
    const caixa = rolagem.current;
    arrastou.current = false;
    if (e.button !== 0 || celular || !caixa) return;
    e.preventDefault();
    let destino: string | null = null;
    encerrar.current = seguirPonteiro(e, {
      rolagem: caixa,
      coluna,
      rolarPagina: true,
      classe: "arrastando",
      aoMover: (p) => {
        const r = caixa.getBoundingClientRect();
        const sobre = p.x > r.left + coluna && p.x < r.right && p.y > r.top && p.y < r.bottom;
        const n = Math.floor((p.x - corpo.current!.getBoundingClientRect().left) / dia);
        destino = sobre && n >= 0 && n < dias ? somarDias(inicio, n) : null;
        setSolta({ id: t.id, x: p.x, y: p.y, dia: destino });
      },
      aoSoltar: (moveu) => {
        terminou(moveu);
        setSolta(null);
        if (!destino) return;
        // Abre o grupo (e a tarefa de cima) para a barra nova aparecer.
        const grupo = (pai ?? t).grupo_id;
        if (grupo) setRecolhidos((s) => new Set([...s].filter((g) => g !== grupo)));
        if (pai) setExpandidas((s) => new Set(s).add(pai.id));
        salvar(t.id, periodoDe(t), { inicio: destino, fim: destino });
      },
      aoCancelar: () => {
        terminou(true);
        setSolta(null);
      },
    });
  }

  const alternar = (conjunto: Set<string>, id: string) => {
    const novo = new Set(conjunto);
    if (!novo.delete(id)) novo.add(id);
    return novo;
  };

  const executores = membros.filter((m) => todas.some((t) => executoresDe(t).includes(m.id)));
  const listaDeDias = Array.from({ length: dias }, (_, i) => somarDias(inicio, i));
  const meses = listaDeDias.reduce<{ mes: string; de: number; quantos: number }[]>((lista, d, i) => {
    const mes = d.slice(0, 7);
    if (lista[lista.length - 1]?.mes === mes) lista[lista.length - 1].quantos++;
    else lista.push({ mes, de: i, quantos: 1 });
    return lista;
  }, []);
  const fundo = {
    backgroundImage: `repeating-linear-gradient(to right, var(--borda) 0 1px, transparent 1px ${7 * dia}px), repeating-linear-gradient(to right, transparent 0 ${5 * dia}px, ${FIM_DE_SEMANA} ${5 * dia}px ${7 * dia}px)`,
  };
  const naMao = solta ? porId.get(solta.id) : null;
  const campo = "min-h-11 border-2 border-borda-forte bg-superficie px-2 text-sm md:min-h-9";
  const botao = "rotulo inline-flex min-h-11 items-center gap-1.5 border-2 px-3 font-bold md:min-h-9";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Escala" className="flex">
          {ESCALAS.map((e) => (
            <button
              key={e.valor}
              type="button"
              aria-pressed={escala === e.valor}
              onClick={() => setEscala(e.valor)}
              className={`${botao} -ml-0.5 first:ml-0 ${escala === e.valor ? "relative border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte hover:bg-sutil"}`}
            >
              {e.rotulo}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            const caixa = rolagem.current!;
            const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            caixa.scrollTo({ left: ateHoje(caixa), behavior: suave ? "smooth" : "auto" });
          }}
          className={`${botao} border-borda-forte hover:border-inverso hover:bg-inverso hover:text-sobre-inverso`}
        >
          Hoje
        </button>
        {!celular && (
          <button
            type="button"
            onClick={desfazer}
            disabled={!passos.length || salvando}
            title="Desfaz a última mudança de datas feita arrastando (Ctrl+Z)"
            className={`${botao} border-borda-forte hover:bg-sutil disabled:opacity-50`}
          >
            <TbArrowBackUp size={15} aria-hidden="true" />
            Desfazer
          </button>
        )}
        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          <select aria-label="Filtrar por executor" value={filtros.executor} onChange={(e) => setFiltros({ ...filtros, executor: e.target.value })} className={`${campo} max-w-full`}>
            <option value="">Todos os executores</option>
            <option value="ninguem">Sem executor</option>
            {executores.map((m) => (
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
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-9">
            <input type="checkbox" checked={filtros.atrasadas} onChange={(e) => setFiltros({ ...filtros, atrasadas: e.target.checked })} className="size-4 accent-marca" />
            Só atrasadas
          </label>
          {filtrando(filtros) && (
            <button type="button" onClick={() => setFiltros(SEM_FILTRO)} className="min-h-11 px-1 text-sm font-bold text-marca-texto underline md:min-h-9">
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <ul aria-label="Legenda" className="rotulo flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-suave">
          {STATUS_OPCOES.map((o) => (
            <li key={o.valor} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`h-3 w-5 ${COR_DO_STATUS[o.valor as keyof typeof COR_DO_STATUS]}`} />
              {o.rotulo}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-3 w-5 ${ATRASADA}`} />
            Atrasada
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="mx-0.5 size-2.5 rotate-45 border border-texto bg-sutil" />
            Só entrega
          </li>
        </ul>
        <p role="status" className="rotulo text-[10px] text-suave">
          {salvando ? "Salvando…" : aviso}
        </p>
      </div>
      {erro && (
        <p role="alert" className="border-2 border-absurdo bg-superficie p-3 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}

      {grupos.length > 0 && linhas.length === 0 && <p className="text-sm text-suave">Nenhuma tarefa com datas combina com os filtros.</p>}

      {grupos.length === 0 ? (
        <p className="border-2 border-borda bg-superficie p-4 text-[15px] text-suave">Este projeto ainda não tem grupos. Crie no Quadro principal.</p>
      ) : (
        <div
          ref={rolagem}
          tabIndex={0}
          role="region"
          aria-label="Linha do tempo"
          onScroll={(e) => {
            if (anterior.current) anterior.current.rolado = e.currentTarget.scrollLeft;
            // Os textos das barras de grupo acompanham a rolagem (sem renderizar de novo).
            e.currentTarget.style.setProperty("--rolado", `${e.currentTarget.scrollLeft}px`);
          }}
          className="relative max-h-[70dvh] overflow-auto overscroll-x-contain border-2 border-borda-forte bg-superficie [scrollbar-width:thin]"
        >
          <div className="grid w-max" style={{ gridTemplateColumns: `${coluna}px ${largura}px` }}>
            <div className="rotulo sticky left-0 top-0 z-30 flex items-end border-b-2 border-r-2 border-borda-forte bg-superficie px-2 pb-1.5 text-[10px] text-suave" style={{ height: CABECALHO }}>
              Tarefa
            </div>
            <div aria-hidden="true" className="sticky top-0 z-20 border-b-2 border-borda-forte bg-superficie font-mono" style={{ height: CABECALHO }}>
              <div className="flex h-[22px]">
                {meses.map((m) => (
                  <div key={m.mes} className="shrink-0 border-l border-borda-forte" style={{ width: m.quantos * dia }}>
                    {/* O nome do mês acompanha a rolagem enquanto o mês está à vista. */}
                    <span className="sticky inline-block whitespace-nowrap px-1.5 text-[11px] font-bold uppercase leading-[22px]" style={{ left: coluna }}>
                      {m.quantos * dia >= 56 && `${MESES[Number(m.mes.slice(5)) - 1]} ${m.mes.slice(0, 4)}`}
                    </span>
                  </div>
                ))}
              </div>
              <div className="relative h-6">
                {listaDeDias.map((d, i) => {
                  const semana = i % 7;
                  if (escala === "trimestre") {
                    if (semana) return null;
                    const agora = d <= hoje && hoje < somarDias(d, 7);
                    return (
                      <span key={d} className={`absolute top-0 flex h-full items-center border-l border-borda pl-1 text-[10px] ${agora ? "font-bold text-marca-texto" : "text-suave"}`} style={{ left: i * dia, width: 7 * dia }}>
                        {d.slice(8)}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={d}
                      className={`absolute top-0 flex h-full items-center justify-center gap-0.5 text-[10px] ${d === hoje ? "bg-marca-texto font-bold text-superficie" : "text-suave"}`}
                      style={{ left: i * dia, width: dia, background: d !== hoje && semana > 4 ? FIM_DE_SEMANA : undefined }}
                    >
                      {escala === "semana" && <span className="text-[9px]">{SEMANA[semana][0].toUpperCase()}</span>}
                      {d.slice(8)}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="sticky left-0 z-10 border-r-2 border-borda-forte bg-superficie">
              {linhas.map((l) => {
                if (l.tipo === "grupo") {
                  const p = progressoDe(l.tarefas);
                  return (
                    <div key={l.grupo.id} className="relative flex items-center border-b border-borda bg-sutil" style={{ height: alturaDaLinha }}>
                      <button
                        type="button"
                        aria-expanded={l.aberto}
                        onClick={() => setRecolhidos((s) => alternar(s, l.grupo.id))}
                        title={l.grupo.nome}
                        // No celular o nome passa por cima da linha do grupo, que não tem barras.
                        className={`flex min-w-0 items-center gap-1.5 px-1 text-left hover:text-marca-texto ${celular ? "absolute left-0 top-0 h-full w-max max-w-60 bg-sutil pr-2" : "h-full w-full"}`}
                      >
                        <TbChevronRight size={16} aria-hidden="true" className={`shrink-0 transition-transform ${l.aberto ? "rotate-90" : ""}`} />
                        <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: corDoGrupo(l.grupo.cor) }} />
                        <span className="min-w-0 flex-1 truncate font-titulo text-[13px] font-extrabold uppercase tracking-tight">{l.grupo.nome}</span>
                        {!celular && p.tarefas > 0 && (
                          <span title={fraseDoProgresso(p)} className="rotulo shrink-0 pr-1 text-suave">
                            {p.pct}%
                          </span>
                        )}
                      </button>
                    </div>
                  );
                }
                const t = l.tarefa;
                return (
                  <div key={t.id} data-linha={t.id} className={`flex items-center gap-1 border-b border-borda pl-1 hover:bg-sutil md:pr-2 ${l.sub && !celular ? "pl-6" : ""}`} style={{ height: alturaDaLinha }}>
                    <span className="flex w-6 shrink-0 justify-center">
                      {l.temSubtarefas && (
                        <button
                          type="button"
                          aria-expanded={l.expandida}
                          aria-label={`${l.expandida ? "Recolher" : "Mostrar"} subtarefas de ${t.titulo}`}
                          onClick={() => setExpandidas((s) => alternar(s, t.id))}
                          className="flex size-6 items-center justify-center hover:bg-inverso hover:text-sobre-inverso max-md:h-11"
                        >
                          <TbChevronRight size={15} aria-hidden="true" className={`transition-transform ${l.expandida ? "rotate-90" : ""}`} />
                        </button>
                      )}
                    </span>
                    <LinkLocal href={`${caminho}?tarefa=${t.id}`} title={t.titulo} aria-label={`${codigo(t.numero)} ${t.titulo}`} className="flex h-full min-w-0 flex-1 items-center gap-2 hover:text-marca-texto">
                      <span className={`shrink-0 font-mono text-[11px] ${l.sub ? "text-suave" : "font-bold"}`}>{codigo(t.numero)}</span>
                      {!celular && (
                        <span className="flex min-w-0 flex-1 flex-col justify-center leading-tight">
                          <span className={`truncate text-[13px] ${l.sub ? "" : "font-bold"} ${t.status === "concluida" ? "line-through opacity-60" : ""}`}>{t.titulo}</span>
                          <span data-periodo className="truncate font-mono text-[10px] text-suave">
                            {periodoEscrito(periodoNaTela(t))}
                          </span>
                        </span>
                      )}
                    </LinkLocal>
                    {!celular && <Executores t={t} porId={pessoas} />}
                  </div>
                );
              })}
            </div>

            <div ref={corpo} data-corpo className="relative isolate overflow-hidden" style={{ height: altura, width: largura, ...fundo }}>
              {linhas.map((l, i) => (
                <div
                  key={l.tipo === "grupo" ? l.grupo.id : l.tarefa.id}
                  aria-hidden="true"
                  className={`absolute left-0 w-full border-b border-borda ${l.tipo === "grupo" ? "bg-sutil/70" : ""}`}
                  style={{ top: i * alturaDaLinha, height: alturaDaLinha }}
                />
              ))}
              {linhas.map((l, i) => {
                if (l.tipo !== "grupo" || !l.tarefas.length) return null;
                const resumo = periodoDoGrupo(l.tarefas);
                if (!resumo) return null;
                const p = progressoDe(l.tarefas);
                const esquerda = x(resumo.inicio);
                const largura = x(resumo.fim) - esquerda + dia;
                const texto = `${l.grupo.nome} · ${diaCurto(resumo.inicio)} – ${diaCurto(resumo.fim)} · ${diasEntre(resumo.inicio, resumo.fim) + 1} ${diasEntre(resumo.inicio, resumo.fim) === 0 ? "dia" : "dias"}`;
                // Cabe dentro da barra? Senão o texto vai logo depois dela.
                const cabe = !celular && largura >= 230;
                return (
                  <div
                    key={`resumo-${l.grupo.id}`}
                    data-resumo-grupo={l.grupo.id}
                    role="img"
                    aria-label={`${texto} · ${p.pct}%`}
                    title={`${texto} · ${fraseDoProgresso(p)}`}
                    className="pointer-events-none absolute z-[1] flex items-center"
                    style={{ left: esquerda, top: i * alturaDaLinha, height: alturaDaLinha }}
                  >
                    <span className="relative flex h-5 items-center overflow-hidden border-2 border-texto bg-superficie" style={{ width: largura }}>
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 opacity-70" style={{ width: `${p.pct}%`, background: corDoGrupo(l.grupo.cor) }} />
                      {cabe && (
                        <>
                          {/* Quando o começo da barra rolou para fora, o texto continua à vista, junto da coluna da esquerda. */}
                          <span
                            className="w-max max-w-full truncate bg-superficie/80 px-1.5 font-mono text-[10px] font-bold text-texto"
                            style={{ transform: `translateX(max(0px, calc(var(--rolado, 0px) - ${esquerda}px)))` }}
                          >
                            {texto}
                          </span>
                          <span className="relative ml-auto shrink-0 bg-superficie/80 px-1.5 font-mono text-[10px] font-bold text-texto">{p.pct}%</span>
                        </>
                      )}
                    </span>
                    {!cabe && !celular && (
                      <span className="ml-1.5 whitespace-nowrap bg-superficie/90 px-1 font-mono text-[10px] font-bold text-texto">
                        {texto} · {p.pct}%
                      </span>
                    )}
                  </div>
                );
              })}
              <div aria-hidden="true" data-hoje className="absolute top-0 h-full w-0.5 bg-marca-texto" style={{ left: x(hoje) + dia / 2 - 1 }} />
              {solta?.dia && <div aria-hidden="true" className="absolute top-0 h-full border-x-2 border-inverso bg-ouro/40" style={{ left: x(solta.dia), width: dia }} />}
              {linhas.map((l, i) => {
                if (l.tipo !== "tarefa") return null;
                const t = l.tarefa;
                const periodo = periodoNaTela(t);
                const e = extremos(periodo);
                const topo = i * alturaDaLinha;
                if (!e) {
                  return (
                    <span key={t.id} className="rotulo absolute flex items-center text-[9px] text-suave" style={{ top: topo, height: alturaDaLinha, left: x(hoje) + dia + 4 }}>
                      sem datas
                    </span>
                  );
                }
                const atrasada = estaAtrasada({ status: t.status, prazo: periodo.fim }, hoje);
                const pct = progressoDe([t]).pct;
                const status = STATUS_OPCOES.find((o) => o.valor === t.status)?.rotulo;
                const descricao = [`${codigo(t.numero)} ${t.titulo}`, emPalavras(periodo), status, atrasada ? "atrasada" : null, `${pct}%`, ...(conflitos.get(t.id) ?? []).map((c) => `Atenção: ${c}`)]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div key={t.id} data-tarefa={t.id} className="pointer-events-none absolute left-0 w-full" style={{ top: topo, height: alturaDaLinha }}>
                    <Marca
                      periodo={periodo}
                      esquerda={x(e.de)}
                      largura={x(e.ate) - x(e.de) + dia}
                      altura={alturaDaLinha}
                      sub={l.sub}
                      status={t.status}
                      atrasada={atrasada}
                      pct={pct}
                      href={`${caminho}?tarefa=${t.id}`}
                      descricao={descricao}
                      arrastavel={!celular}
                      pegar={(ev, modo) => pegarBarra(ev, t, modo)}
                      aoClicar={aoClicar}
                    />
                    {barra?.id === t.id && (
                      <span className="absolute -top-1 z-[8] whitespace-nowrap bg-inverso px-1.5 py-0.5 font-mono text-[10px] text-sobre-inverso" style={{ left: Math.max(0, x(e.de)) }}>
                        {emPalavras(periodo)}
                      </span>
                    )}
                  </div>
                );
              })}
              <Setas setas={setas} largura={largura} altura={altura} alturaDaLinha={alturaDaLinha} />
            </div>
          </div>
        </div>
      )}

      {pendentes.length > 0 && (
        <section aria-labelledby="titulo-sem-datas" className="border-2 border-borda bg-superficie p-3">
          <h2 id="titulo-sem-datas" className="rotulo-barras text-suave">
            Sem datas · {pendentes.length}
          </h2>
          <p className="mt-1 text-sm text-suave">
            {celular ? "Abra a tarefa para definir as datas." : "Arraste uma para a linha do tempo para definir as datas, ou clique para abrir."}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {pendentes.map(({ tarefa: t, pai }) => (
              <li key={t.id} className="max-w-full">
                <LinkLocal
                  href={`${caminho}?tarefa=${t.id}`}
                  data-sem-data={t.id}
                  draggable={false}
                  onClick={aoClicar}
                  onPointerDown={celular ? undefined : (e) => pegarSemData(e, t, pai)}
                  className={`flex min-h-11 max-w-full items-center gap-2 border-2 border-borda-forte bg-superficie px-2 hover:border-inverso md:min-h-9 ${celular ? "" : "cursor-grab touch-none select-none"} ${solta?.id === t.id ? "opacity-40" : ""}`}
                >
                  {!celular && <TbGripVertical size={14} aria-hidden="true" className="shrink-0 text-suave" />}
                  <span className="shrink-0 font-mono text-[11px] font-bold">{codigo(t.numero)}</span>
                  <span className="max-w-60 truncate text-[13px]">{t.titulo}</span>
                  {pai && <span className="rotulo shrink-0 text-[9px] text-suave">sub de {codigo(pai.numero)}</span>}
                  <Executores t={t} porId={pessoas} />
                </LinkLocal>
              </li>
            ))}
          </ul>
        </section>
      )}

      {solta && naMao && !temDatas(periodoDe(naMao)) && (
        <div aria-hidden="true" className="pointer-events-none fixed z-50 border-2 border-inverso bg-superficie px-2 py-1 font-mono text-[11px] font-bold" style={{ left: solta.x + 12, top: solta.y + 12 }}>
          {codigo(naMao.numero)} · {solta.dia ? diaCurto(solta.dia) : "solte na linha do tempo"}
        </div>
      )}
    </div>
  );
}
