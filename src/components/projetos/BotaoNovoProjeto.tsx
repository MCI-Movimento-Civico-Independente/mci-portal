"use client";

import { useEffect, useRef, useState } from "react";
import { TbPlus, TbX } from "react-icons/tb";
import { Botao } from "@/components/ui/Botao";
import type { ComiteBasico } from "@/lib/organizacao";
import { FormNovoProjeto } from "./FormNovoProjeto";

/** "Novo projeto" no topo da página: abre o formulário numa janela. */
export function BotaoNovoProjeto({ comites, comiteFixo }: { comites: ComiteBasico[]; comiteFixo?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Botao variante="destaque" onClick={() => setAberto(true)}>
        <TbPlus size={17} aria-hidden="true" />
        Novo projeto
      </Botao>
      {aberto && <Janela comites={comites} comiteFixo={comiteFixo} aoFechar={() => setAberto(false)} />}
    </>
  );
}

function Janela({ comites, comiteFixo, aoFechar }: { comites: ComiteBasico[]; comiteFixo?: string; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      aria-labelledby="titulo-novo-projeto"
      className="m-auto max-h-[92dvh] w-[min(100%-1.5rem,40rem)] overflow-y-auto border-2 border-inverso bg-superficie p-0 text-texto backdrop:bg-black/60"
    >
      <div className="relative p-5 md:p-7">
        <button type="button" aria-label="Fechar" onClick={() => ref.current?.close()} className="absolute right-3 top-3 flex size-11 items-center justify-center hover:bg-inverso hover:text-sobre-inverso">
          <TbX size={20} aria-hidden="true" />
        </button>
        <FormNovoProjeto comites={comites} comiteFixo={comiteFixo} aoCriar={() => ref.current?.close()} />
      </div>
    </dialog>
  );
}
