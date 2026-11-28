"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/ui/Avatar";
import type { PessoaDaOrg } from "@/lib/pessoas-tipos";
import { combina } from "../blocos";
import type { CanalDeComandos, EstadoComandos } from "../comandos";
import { usePosicaoNoCursor } from "../MenuComandos";
import { buscarPessoas } from "./dados";

type Props = { editor: Editor; canal: CanalDeComandos; contexto: string };

function Lista({ editor, canal, contexto, estado }: Props & { estado: NonNullable<EstadoComandos> }) {
  const { consulta, trecho } = estado;
  const [pessoas, setPessoas] = useState<PessoaDaOrg[] | "erro" | null>(null);
  useEffect(() => {
    let ativo = true;
    buscarPessoas(contexto)
      .then((p) => ativo && setPessoas(p))
      .catch(() => ativo && setPessoas("erro"));
    return () => {
      ativo = false;
    };
  }, [contexto]);

  const itens = Array.isArray(pessoas) ? pessoas.filter((p) => combina(consulta.trim(), p.nome)).slice(0, 30) : [];
  // "@ " solto, ou um texto comum depois do "@": a lista sai da frente.
  const esconder = consulta.startsWith(" ") || (consulta.includes(" ") && Array.isArray(pessoas) && !itens.length);
  const [escolha, setEscolha] = useState({ consulta, i: 0 });
  const indice = escolha.consulta === consulta ? Math.min(escolha.i, Math.max(0, itens.length - 1)) : 0;
  const caixa = usePosicaoNoCursor(estado.onde);
  const rolagem = useRef<HTMLDivElement>(null);

  const inserir = (p: PessoaDaOrg) =>
    editor
      .chain()
      .focus()
      .deleteRange(trecho)
      .insertContent([
        { type: "pessoaMencao", attrs: { contaId: p.id } },
        { type: "text", text: " " },
      ])
      .run();

  useEffect(() =>
    canal.atenderTeclado((e) => {
      if (!itens.length || esconder) return false;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const passo = e.key === "ArrowDown" ? 1 : -1;
        setEscolha({ consulta, i: (indice + passo + itens.length) % itens.length });
        return true;
      }
      if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.isComposing) || e.key === "Tab") {
        inserir(itens[indice]);
        return true;
      }
      return false;
    }),
  );
  useEffect(() => {
    rolagem.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [indice]);

  if (esconder) return null;
  const temParticipantes = itens.some((p) => p.participa);
  return (
    <div
      ref={caixa}
      onMouseDown={(e) => e.preventDefault()}
      style={{ visibility: "hidden" }}
      className="fixed left-0 top-0 z-40 flex max-h-[min(22rem,55dvh)] w-80 max-w-[calc(100vw-1rem)] flex-col border border-texto bg-menu text-texto"
    >
      <div ref={rolagem} role="listbox" aria-label="Pessoas" className="overflow-y-auto p-1.5">
        {pessoas === null && <p className="px-3 py-2 text-sm text-suave">Buscando…</p>}
        {pessoas === "erro" && <p className="px-3 py-2 text-sm font-bold text-marca-texto">Não deu para listar as pessoas.</p>}
        {Array.isArray(pessoas) && !itens.length && <p className="px-3 py-2 text-sm text-suave">Ninguém com esse nome.</p>}
        {itens.map((p, i) => (
          <div key={p.id}>
            {temParticipantes && (i === 0 || itens[i - 1].participa !== p.participa) && (
              <p className="rotulo px-3 pb-1 pt-2 text-[10px] text-suave">{p.participa ? "Neste projeto" : "Demais pessoas"}</p>
            )}
            <button
              type="button"
              role="option"
              aria-selected={i === indice}
              onMouseMove={() => i !== indice && setEscolha({ consulta, i })}
              onClick={() => inserir(p)}
              className="flex min-h-11 w-full items-center gap-3 px-3 py-1 text-left aria-selected:bg-superficie"
            >
              <Avatar pessoa={p} tamanho="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span>
              {p.nivel && <span className="rotulo shrink-0 text-[10px] text-suave">Nível {p.nivel.numero}</span>}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A lista que o "@" abre. */
export function ListaDePessoas(props: Props) {
  const estado = useSyncExternalStore(props.canal.assinar, props.canal.ler, () => null);
  return estado ? <Lista {...props} estado={estado} /> : null;
}
