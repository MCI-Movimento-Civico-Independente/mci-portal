"use client";

import dynamic from "next/dynamic";
import { renomearDocumentoAction } from "@/app/org/documentos/acoes";

// O mesmo editor das páginas de projeto, só que falando com /api/documentos.
const PaginaEditor = dynamic(() => import("@/components/paginas/PaginaEditor").then((m) => m.PaginaEditor), {
  ssr: false,
  loading: () => <div className="mx-auto h-64 w-full max-w-[780px] animate-pulse bg-sutil" aria-busy="true" />,
});

export function DocumentoEditor({ id, tituloInicial, somenteLeitura }: { id: string; tituloInicial: string; somenteLeitura: boolean }) {
  return (
    <PaginaEditor
      abaId={id}
      projetoId={null}
      tituloInicial={tituloInicial}
      base="/api/documentos"
      renomear={async (i, t) => renomearDocumentoAction(i, t)}
      rotuloDoTitulo="Título do documento"
      somenteLeitura={somenteLeitura}
    />
  );
}
