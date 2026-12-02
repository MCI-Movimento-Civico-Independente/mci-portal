"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState, useTransition, type PointerEvent, type ReactNode } from "react";
import { TbGripVertical } from "react-icons/tb";
import { moverSubtarefaAction } from "@/app/org/tarefas/acoes";
import type { Pessoa, TarefaDb } from "@/lib/tarefas";
import { BarraDeMassa } from "./BarraDeMassa";
import { CaixaDeSelecao } from "./CaixaDeSelecao";
import type { SelecaoGlobal } from "./selecao-tipos";
import { useSelecao } from "./useSelecao";

export type ArgsLinhaSub = {
  /** Alça (⋮⋮) de arrastar. */
  alca: ReactNode;
  /** Para a área do título também arrastar a linha. */
  arrastarPeloTitulo: (e: PointerEvent) => void;
  marcado: boolean;
  /** `intervalo`: o clique veio com Shift. */
  alternar: (intervalo: boolean) => void;
  fantasma: boolean;
};

function Item({ id, children }: { id: string; children: (a: Pick<ArgsLinhaSub, "alca" | "arrastarPeloTitulo" | "fantasma">) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={isDragging ? "relative z-10" : ""}>
      {children({
        fantasma: isDragging,
        arrastarPeloTitulo: (e) => {
          // Campo de texto aberto (editar assunto): o mouse seleciona texto, não arrasta.
          if ((e.target as HTMLElement).closest("input, textarea, select")) return;
          listeners?.onPointerDown?.(e);
        },
        alca: (
          <button
            type="button"
            ref={setActivatorNodeRef}
            aria-label="Arrastar a subtarefa"
            title="Arrastar para mudar a posição"
            {...attributes}
            {...listeners}
            className="max-md:relative max-md:after:absolute max-md:after:-inset-3 max-md:after:content-[''] flex size-5 cursor-grab touch-none items-center justify-center text-suave hover:bg-inverso hover:text-sobre-inverso active:cursor-grabbing"
          >
            <TbGripVertical size={14} aria-hidden="true" />
          </button>
        ),
      })}
    </div>
  );
}

/**
 * Subtarefas de uma tarefa: reordenáveis arrastando, com seleção de várias. Sozinha, tem a
 * própria barra de ações em massa; no quadro do projeto a seleção é a do quadro (junto com as
 * tarefas, de qualquer grupo) e a barra é uma só, lá. O desenho de cada linha vem de fora.
 */
export function SubtarefasOrdenaveis({
  paiId,
  subtarefas,
  membros,
  hoje,
  renderLinha,
  selecaoExterna,
}: {
  paiId: string;
  subtarefas: TarefaDb[];
  membros: Pessoa[];
  hoje: string;
  /** Seleção do quadro: no lugar da própria. */
  selecaoExterna?: Pick<SelecaoGlobal, "marcada" | "alternar" | "definir">;
  renderLinha: (s: TarefaDb, a: ArgsLinhaSub) => ReactNode;
}) {
  const doServidor = subtarefas.map((s) => s.id);
  const [ordem, setOrdem] = useState(doServidor);
  const [origem, setOrigem] = useState(subtarefas);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const interna = useSelecao(ordem);
  const { marcada, alternar, definir } = selecaoExterna ?? interna;
  const marcadasAqui = ordem.filter(marcada).length;

  // Dados novos do servidor substituem a ordem local.
  if (origem !== subtarefas) {
    setOrigem(subtarefas);
    setOrdem(doServidor);
  }

  const porId = new Map(subtarefas.map((s) => [s.id, s]));
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function aoSoltar(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const de = ordem.indexOf(String(active.id));
    const para = ordem.indexOf(String(over.id));
    if (de < 0 || para < 0) return;
    const nova = arrayMove(ordem, de, para);
    setOrdem(nova);
    setErro(null);
    const proximo = nova[nova.indexOf(String(active.id)) + 1] ?? null;
    iniciar(async () => {
      const r = await moverSubtarefaAction(String(active.id), proximo);
      if (r.erro) {
        setErro(r.erro);
        setOrdem(doServidor);
      }
    });
  }

  return (
    <div className="border-t border-borda">
      <div className="flex min-h-11 md:min-h-9 items-center gap-2 border-b border-borda px-2">
        <CaixaDeSelecao
          marcadas={marcadasAqui}
          total={ordem.length}
          aoMudar={(marcar) => definir(ordem, marcar)}
          rotulo="Selecionar todas as subtarefas"
        />
        <span className="rotulo text-[10px] text-suave">
          Subtarefas · {ordem.length}
          {pendente && " · salvando…"}
        </span>
      </div>

      {!selecaoExterna && interna.ids.length > 0 && (
        <BarraDeMassa
          ids={interna.ids}
          membros={membros}
          hoje={hoje}
          rotulo="Ações para as subtarefas selecionadas"
          aoLimpar={interna.limpar}
          className="max-md:sticky max-md:left-0 max-md:w-[100cqw]"
        />
      )}
      {erro && (
        <p role="alert" className="border-b border-borda px-3 py-1.5 text-xs font-bold text-marca-texto">
          {erro}
        </p>
      )}

      <DndContext id={`subtarefas-${paiId}`} sensors={sensores} collisionDetection={closestCenter} onDragEnd={aoSoltar}>
        <SortableContext items={ordem} strategy={verticalListSortingStrategy}>
          {ordem.map((id) => {
            const s = porId.get(id);
            if (!s) return null;
            return (
              <Item key={id} id={id}>
                {(a) => renderLinha(s, { ...a, marcado: marcada(id), alternar: (intervalo) => alternar(id, intervalo) })}
              </Item>
            );
          })}
        </SortableContext>
      </DndContext>
    </div>
  );
}
