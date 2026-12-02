"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Botao } from "@/components/ui/Botao";

/** Janela com um formulário curto (nome da pasta, destino…). `aoConfirmar` devolve o erro, se houver. */
export function DialogoDePedido({
  titulo,
  descricao,
  rotuloConfirmar,
  aoConfirmar,
  aoFechar,
  children,
}: {
  titulo: string;
  descricao?: string;
  rotuloConfirmar: string;
  aoConfirmar: () => Promise<string | void>;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      aria-labelledby="titulo-dialogo-doc"
      className="m-auto w-[min(100%-2rem,26rem)] border border-texto bg-menu p-5 text-texto backdrop:bg-black/60"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (ocupado) return;
          setOcupado(true);
          setErro(null);
          const r = await aoConfirmar().catch(() => "Algo deu errado. Tente de novo.");
          setOcupado(false);
          if (r) setErro(r);
          else ref.current?.close();
        }}
      >
        <h2 id="titulo-dialogo-doc" className="font-titulo text-xl font-extrabold">
          {titulo}
        </h2>
        {descricao && <p className="mt-1 text-sm text-suave">{descricao}</p>}
        <div className="mt-4">{children}</div>
        {erro && (
          <p role="alert" className="mt-3 text-sm font-bold text-marca-texto">
            {erro}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Botao variante="secundario" className="min-h-11 md:min-h-10 px-4" onClick={() => ref.current?.close()}>
            Cancelar
          </Botao>
          <Botao type="submit" disabled={ocupado} className="min-h-11 md:min-h-10 px-4">
            {ocupado ? "Aguarde…" : rotuloConfirmar}
          </Botao>
        </div>
      </form>
    </dialog>
  );
}

export const campoDeTexto = "min-h-11 w-full border-2 border-borda-forte bg-superficie px-3 text-sm focus-visible:border-texto md:min-h-10";
