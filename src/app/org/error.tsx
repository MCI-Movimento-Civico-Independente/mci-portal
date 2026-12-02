"use client";

import { useEffect } from "react";
import { Botao } from "@/components/ui/Botao";

/** Falha inesperada numa tela do /org: frase simples e um jeito de tentar de novo. */
export default function ErroDoOrg({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-start gap-3 py-10">
      <h1 className="font-titulo text-2xl font-black uppercase tracking-tight">Não deu para abrir esta tela</h1>
      <p className="text-[15px] text-suave">Algo deu errado do nosso lado. Seu trabalho já salvo está seguro. Tente de novo; se continuar, volte ao início e avise a coordenação.</p>
      <div className="flex flex-wrap gap-2">
        <Botao onClick={() => retry()}>Tentar de novo</Botao>
        <Botao href="/org" variante="secundario">
          Voltar ao início
        </Botao>
      </div>
    </div>
  );
}
