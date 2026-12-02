"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { moverTarefaAction } from "@/app/org/tarefas/acoes";
import { BarraDeMassa } from "@/components/tarefas/BarraDeMassa";
import { CaixaDeSelecao } from "@/components/tarefas/CaixaDeSelecao";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { TabelaTarefas } from "@/components/tarefas/TabelaTarefas";
import type { SelecaoGlobal } from "@/components/tarefas/selecao-tipos";
import { useSelecao } from "@/components/tarefas/useSelecao";
import type { GrupoBasico } from "@/lib/grupos-tipos";
import type { ComiteBasico, ProjetoBasico } from "@/lib/organizacao";
import { progressoDe } from "@/lib/progresso";
import { STATUS_OPCOES } from "@/lib/tarefas-campos";
import { executoresDe } from "@/lib/visao-geral";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { BotaoNovoGrupo } from "./FormGrupo";
import { GrupoRecolhivel } from "./GrupoRecolhivel";

type Itens = Record<string, string[]>;
const PREFIXO = "grupo:";

/** Ids das tarefas de cada grupo, na ordem manual (ordem, depois criação). */
function distribuir(grupos: GrupoBasico[], tarefas: TarefaDb[]): Itens {
  const itens: Itens = Object.fromEntries(grupos.map((g) => [g.id, [] as string[]]));
  const ordenadas = [...tarefas].sort((a, b) => a.ordem - b.ordem || (a.criado_em < b.criado_em ? -1 : 1));
  for (const t of ordenadas) if (t.grupo_id && itens[t.grupo_id]) itens[t.grupo_id].push(t.id);
  return itens;
}

/**
 * Grupos do projeto com arrastar e soltar: reordena dentro do grupo e leva a tarefa
 * para outro grupo. A tela muda na hora; se o servidor recusar, volta ao que era.
 */
export function QuadroGrupos({
  projetoId,
  grupos,
  tarefas,
  membros,
  comites,
  projetos,
  hoje,
  caminho,
  filtro = {},
}: {
  projetoId: string;
  grupos: GrupoBasico[];
  tarefas: TarefaDb[];
  membros: Pessoa[];
  comites: ComiteBasico[];
  projetos: ProjetoBasico[];
  hoje: string;
  caminho: string;
  /** Vindo da Visão geral: mostra só um grupo, um status ou um executor. A conta do % segue sendo a do grupo todo. */
  filtro?: { grupo?: string; status?: string; executor?: string };
}) {
  const [itens, setItens] = useState<Itens>(() => distribuir(grupos, tarefas));
  const [origem, setOrigem] = useState({ grupos, tarefas });
  const [ativoId, setAtivoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [expandidas, setExpandidas] = useState<Set<string>>(new Set());
  // "Selecionar" um grupo ou tudo leva as subtarefas junto, a menos que a pessoa desligue.
  const [comSubtarefas, setComSubtarefas] = useState(true);
  const [, iniciar] = useTransition();

  const porId = new Map(tarefas.map((t) => [t.id, t]));
  const filhas = (id: string) => (porId.get(id)?.subtarefas ?? []).map((s) => s.id);
  const comFilhas = (ids: string[]) => ids.flatMap((id) => [id, ...filhas(id)]);
  const escopo = (ids: string[]) => (comSubtarefas ? comFilhas(ids) : ids);
  // Uma seleção só, na ordem da tela: tarefas e subtarefas de todos os grupos.
  const filtrando = !!(filtro.grupo || filtro.status || filtro.executor);
  const passaNoFiltro = (id: string) => {
    const t = porId.get(id);
    if (!t) return false;
    if (filtro.status && t.status !== filtro.status) return false;
    if (filtro.executor) {
      const quem = executoresDe(t);
      if (filtro.executor === "ninguem" ? quem.length > 0 : !quem.includes(filtro.executor)) return false;
    }
    return true;
  };
  const gruposMostrados = filtro.grupo ? grupos.filter((g) => g.id === filtro.grupo) : grupos;
  const doGrupoFiltrado = (g: GrupoBasico) => (itens[g.id] ?? []).filter(passaNoFiltro);
  const abertas = gruposMostrados.filter((g) => !recolhidos.has(g.id)).flatMap(doGrupoFiltrado);
  const todasMostradasIds = gruposMostrados.flatMap(doGrupoFiltrado);
  const existentes = comFilhas(todasMostradasIds);
  const visiveis = abertas.flatMap((id) => (expandidas.has(id) ? [id, ...filhas(id)] : [id]));
  const selecao = useSelecao(existentes, visiveis);
  const alternarExpansao = (id: string) =>
    setExpandidas((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  const marcacao: SelecaoGlobal = { ...selecao, expandida: (id) => expandidas.has(id), alternarExpansao };

  const alvoDeTudo = escopo(abertas);
  const subtarefasAbertas = abertas.reduce((n, id) => n + filhas(id).length, 0);
  const comSubs = todasMostradasIds.filter((id) => filhas(id).length > 0);
  const todasMostradas = comSubs.length > 0 && comSubs.every((id) => expandidas.has(id));
  const naTela = new Set(visiveis);
  const nTarefas = selecao.ids.filter((id) => porId.has(id)).length;
  const nSubtarefas = selecao.ids.length - nTarefas;
  const escondidas = selecao.ids.filter((id) => !naTela.has(id)).length;
  const detalhe = [
    nTarefas && nSubtarefas ? `${nTarefas} ${nTarefas === 1 ? "tarefa" : "tarefas"}` : null,
    nTarefas && nSubtarefas ? `${nSubtarefas} ${nSubtarefas === 1 ? "subtarefa" : "subtarefas"}` : null,
    escondidas ? `${escondidas} fora da vista` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  // Dados novos do servidor substituem o estado local (ajuste durante a renderização).
  if (origem.grupos !== grupos || origem.tarefas !== tarefas) {
    setOrigem({ grupos, tarefas });
    setItens(distribuir(grupos, tarefas));
  }

  // Durante o arrasto, o cursor é a mãozinha fechada em qualquer lugar da tela.
  useEffect(() => {
    if (!ativoId) return;
    document.body.classList.add("arrastando");
    return () => document.body.classList.remove("arrastando");
  }, [ativoId]);

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const grupoDe = (id: string, estado: Itens) =>
    id.startsWith(PREFIXO) ? id.slice(PREFIXO.length) : Object.keys(estado).find((g) => estado[g].includes(id));

  function aoIniciar(e: DragStartEvent) {
    setErro(null);
    setAtivoId(String(e.active.id));
  }

  // Passando por cima de outro grupo, a tarefa já aparece nele.
  function aoPassar(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const de = grupoDe(String(active.id), itens);
    const para = grupoDe(String(over.id), itens);
    if (!de || !para || de === para) return;
    setItens((atual) => {
      const alvo = atual[para];
      const indiceSobre = alvo.indexOf(String(over.id));
      const indice = indiceSobre >= 0 ? indiceSobre : alvo.length;
      return {
        ...atual,
        [de]: atual[de].filter((id) => id !== String(active.id)),
        [para]: [...alvo.slice(0, indice), String(active.id), ...alvo.slice(indice)],
      };
    });
  }

  function aoSoltar(e: DragEndEvent) {
    setAtivoId(null);
    const { active, over } = e;
    const id = String(active.id);
    const antes = origem.tarefas.find((t) => t.id === id);
    if (!over || !antes) {
      setItens(distribuir(grupos, tarefas));
      return;
    }
    const grupo = grupoDe(id, itens);
    if (!grupo) return;

    let final = itens[grupo];
    const sobre = String(over.id);
    if (!sobre.startsWith(PREFIXO) && sobre !== id && final.includes(sobre)) {
      const de = final.indexOf(id);
      const para = final.indexOf(sobre);
      if (de >= 0 && para >= 0) final = arrayMove(final, de, para);
    }
    const proximo = final[final.indexOf(id) + 1] ?? null;
    const novo = { ...itens, [grupo]: final };
    setItens(novo);

    // Nada mudou: não chama o servidor.
    const antigoGrupo = antes.grupo_id;
    const antigaLista = distribuir(grupos, tarefas)[grupo] ?? [];
    if (antigoGrupo === grupo && antigaLista.join() === final.join()) return;

    iniciar(async () => {
      const r = await moverTarefaAction(id, grupo, proximo);
      if (r.erro) {
        setErro(r.erro);
        setItens(distribuir(grupos, tarefas));
      }
    });
  }

  const ativa = ativoId ? porId.get(ativoId) : null;
  const hrefNova = (grupoId: string) => `${caminho}?nova=1&grupo=${grupoId}`;

  return (
    <div className="flex flex-col gap-4">
      {erro && (
        <p role="alert" className="border-2 border-absurdo bg-superficie p-3 text-sm font-bold text-absurdo">
          {erro}
        </p>
      )}
      {filtrando && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-2 border-borda-forte bg-sutil px-3 py-2 text-sm">
          <span>
            Mostrando só:{" "}
            <strong>
              {[
                filtro.grupo && grupos.find((g) => g.id === filtro.grupo)?.nome,
                filtro.status && STATUS_OPCOES.find((o) => o.valor === filtro.status)?.rotulo,
                filtro.executor && (filtro.executor === "ninguem" ? "sem executor" : (membros.find((m) => m.id === filtro.executor)?.nome?.trim() ?? "um executor")),
              ]
                .filter(Boolean)
                .join(" · ")}
            </strong>
          </span>
          <Link href={caminho} scroll={false} className="rotulo inline-flex min-h-11 items-center font-bold text-marca-texto underline md:min-h-8">
            Mostrar tudo
          </Link>
        </p>
      )}
      {existentes.length > 0 && (
        // Alinhada com as caixas dos cabeçalhos dos grupos.
        <div className="-mb-2 flex flex-wrap items-center gap-x-5 gap-y-0">
          <label className="flex min-h-11 cursor-pointer items-center border-l-2 border-transparent md:min-h-8">
            <span className="flex w-11 justify-center">
              <CaixaDeSelecao
                marcadas={alvoDeTudo.filter(selecao.marcada).length}
                total={alvoDeTudo.length}
                aoMudar={(marcar) => selecao.definir(alvoDeTudo, marcar)}
                rotulo="Selecionar tudo nos grupos abertos"
              />
            </span>
            <span className="rotulo text-suave">
              Selecionar tudo · {abertas.length} {abertas.length === 1 ? "tarefa" : "tarefas"}
              {comSubtarefas && subtarefasAbertas > 0 && ` e ${subtarefasAbertas} ${subtarefasAbertas === 1 ? "subtarefa" : "subtarefas"}`}
            </span>
          </label>
          {comSubs.length > 0 && (
            <>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-8">
                <input type="checkbox" checked={comSubtarefas} onChange={(e) => setComSubtarefas(e.target.checked)} className="size-4 accent-marca" />
                Incluir as subtarefas
              </label>
              <button
                type="button"
                onClick={() => setExpandidas(todasMostradas ? new Set() : new Set(comSubs))}
                className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto md:min-h-8"
              >
                {todasMostradas ? "Recolher as subtarefas" : "Mostrar todas as subtarefas"}
              </button>
            </>
          )}
        </div>
      )}
      <DndContext
        id={`quadro-${projetoId}`}
        sensors={sensores}
        collisionDetection={closestCorners}
        onDragStart={aoIniciar}
        onDragOver={aoPassar}
        onDragEnd={aoSoltar}
        onDragCancel={() => {
          setAtivoId(null);
          setItens(distribuir(grupos, tarefas));
        }}
      >
        {gruposMostrados.map((g) => {
          const i = grupos.indexOf(g);
          const completa = (itens[g.id] ?? []).map((id) => porId.get(id)).filter((t): t is TarefaDb => !!t);
          const lista = completa.filter((t) => passaNoFiltro(t.id));
          const doGrupo = escopo(lista.map((t) => t.id));
          const temSubs = lista.some((t) => t.subtarefas.length > 0);
          return (
            <GrupoRecolhivel
              key={g.id}
              grupo={g}
              progresso={progressoDe(completa)}
              selecao={
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <CaixaDeSelecao
                    marcadas={doGrupo.filter(selecao.marcada).length}
                    total={doGrupo.length}
                    aoMudar={(marcar) => selecao.definir(doGrupo, marcar)}
                    rotulo={`Selecionar o grupo ${g.nome}${comSubtarefas && temSubs ? ", com as subtarefas" : ""}`}
                  />
                </label>
              }
              aoAlternar={(aberto) =>
                setRecolhidos((atual) => {
                  const novo = new Set(atual);
                  if (aberto) novo.delete(g.id);
                  else novo.add(g.id);
                  return novo;
                })
              }
              hrefNovaTarefa={hrefNova(g.id)}
              primeiro={i === 0}
              ultimo={i === grupos.length - 1}
              podeExcluir={grupos.length > 1}
            >
              {lista.length === 0 && (
                <p className="px-2 py-2 text-sm text-suave">{filtrando ? "Nenhuma tarefa deste grupo combina com o filtro." : "Nenhuma tarefa. Arraste uma para cá ou crie uma nova."}</p>
              )}
              <TabelaTarefas
                tarefas={lista}
                membros={membros}
                comites={comites}
                projetos={projetos}
                grupos={grupos}
                grupoId={g.id}
                marcacao={marcacao}
                hoje={hoje}
                qs=""
                caminho={caminho}
              />
            </GrupoRecolhivel>
          );
        })}
        <DragOverlay dropAnimation={null}>
          {ativa && (
            <div className="border-2 border-inverso bg-superficie px-3 py-2 text-sm font-bold">{ativa.titulo}</div>
          )}
        </DragOverlay>
      </DndContext>
      {grupos.length === 0 ? (
        <EstadoVazio titulo="Este projeto ainda não tem grupos.">Grupos organizam as tarefas do quadro (por exemplo, “A fazer” e “Em andamento”). Adicione o primeiro logo abaixo.</EstadoVazio>
      ) : (
        tarefas.length === 0 && <EstadoVazio titulo="Nenhuma tarefa por aqui ainda.">Use “Nova tarefa” dentro de um grupo para começar. Depois é só arrastar entre os grupos.</EstadoVazio>
      )}
      <BotaoNovoGrupo projetoId={projetoId} />
      {selecao.ids.length > 0 && (
        // Presa ao pé da tela enquanto o quadro está à vista (acima da navegação, no celular).
        <BarraDeMassa
          ids={selecao.ids}
          membros={membros}
          hoje={hoje}
          rotulo="Ações para os itens selecionados"
          aoLimpar={selecao.limpar}
          nota={detalhe || undefined}
          className="sticky bottom-[4.75rem] z-30 border-2 border-inverso md:bottom-4"
        />
      )}
    </div>
  );
}
