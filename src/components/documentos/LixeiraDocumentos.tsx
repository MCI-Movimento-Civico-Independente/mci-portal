"use client";

import { useEffect, useRef, useState } from "react";
import { TbTrash, TbX } from "react-icons/tb";
import { listarLixeiraDocumentosAction, restaurarDocumentosAction } from "@/app/org/documentos/acoes";
import { PAGINA } from "@/lib/limites";

type Itens = Extract<Awaited<ReturnType<typeof listarLixeiraDocumentosAction>>, { itens: unknown }>["itens"];

function Janela({ aoFechar }: { aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dados, setDados] = useState<{ itens: Itens } | { erro: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  useEffect(() => {
    let ativo = true;
    listarLixeiraDocumentosAction()
      .catch(() => ({ erro: "Não deu para abrir a lixeira." }))
      .then((r) => ativo && setDados(r));
    return () => {
      ativo = false;
    };
  }, []);

  async function restaurar(tipo: "pasta" | "documento", id: string) {
    setErro(null);
    const r = await restaurarDocumentosAction(tipo, id);
    if (r.erro) return setErro(r.erro);
    setDados((d) => (d && "itens" in d ? { itens: d.itens.filter((i) => i.id !== id) } : d));
  }

  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      aria-labelledby="titulo-lixeira-doc"
      className="m-auto max-h-[80dvh] w-[min(100%-2rem,34rem)] overflow-y-auto border border-texto bg-menu p-5 text-texto backdrop:bg-black/60"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="titulo-lixeira-doc" className="font-titulo text-xl font-extrabold">
            Lixeira
          </h2>
          <p className="mt-1 text-sm text-suave">Pastas e documentos excluídos nos últimos {PAGINA.diasNaLixeira} dias. Pasta restaurada traz o conteúdo junto.</p>
        </div>
        <button type="button" aria-label="Fechar" onClick={() => ref.current?.close()} className="flex size-11 shrink-0 items-center justify-center hover:bg-inverso hover:text-sobre-inverso">
          <TbX size={18} aria-hidden="true" />
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-3 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
      {dados === null ? (
        <div className="mt-4 h-24 animate-pulse bg-sutil" aria-busy="true" />
      ) : "erro" in dados ? (
        <p role="alert" className="mt-4 text-sm font-bold text-marca-texto">
          {dados.erro}
        </p>
      ) : dados.itens.length === 0 ? (
        <p className="mt-4 text-sm">A lixeira está vazia.</p>
      ) : (
        <ul className="mt-4 border-t border-borda">
          {dados.itens.map((i) => (
            <li key={`${i.tipo}-${i.id}`} className="flex items-center gap-3 border-b border-borda py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">
                  {i.tipo === "pasta" ? "Pasta · " : ""}
                  {i.nome}
                </p>
                <p className="rotulo truncate text-[10px] text-suave">
                  {i.origem} · excluído em {i.quando}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Restaurar ${i.nome}`}
                onClick={() => void restaurar(i.tipo, i.id)}
                className="min-h-11 shrink-0 border-2 border-inverso px-3 text-xs font-bold hover:bg-inverso hover:text-sobre-inverso md:min-h-9"
              >
                Restaurar
              </button>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}

export function LixeiraDocumentos() {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} className="flex min-h-11 md:min-h-9 w-full items-center gap-2 px-2 text-sm text-suave hover:text-texto">
        <TbTrash size={16} aria-hidden="true" />
        Lixeira
      </button>
      {aberta && <Janela aoFechar={() => setAberta(false)} />}
    </>
  );
}
