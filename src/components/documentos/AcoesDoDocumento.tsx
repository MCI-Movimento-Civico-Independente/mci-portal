"use client";

import { useState } from "react";
import { TbPrinter, TbStar, TbStarFilled } from "react-icons/tb";
import { favoritarAction } from "@/app/org/documentos/acoes";
import { salvarPendente } from "@/components/paginas/controlador";

/** Estrela de favorito e "Imprimir / salvar PDF" (a folha de estilo de impressão tira menus e usa o tema claro). */
export function AcoesDoDocumento({ id, favorito }: { id: string; favorito: boolean }) {
  const [fav, setFav] = useState(favorito);
  const [erro, setErro] = useState<string | null>(null);

  async function alternar() {
    const novo = !fav;
    setFav(novo);
    const r = await favoritarAction(id, novo).catch(() => ({ erro: "Não deu para favoritar." }));
    if (r.erro) {
      setFav(!novo);
      setErro(r.erro);
    }
  }

  return (
    <div className="flex items-center gap-2 print:hidden">
      {erro && (
        <span role="alert" className="text-xs font-bold text-marca-texto">
          {erro}
        </span>
      )}
      <button
        type="button"
        onClick={() => void alternar()}
        aria-pressed={fav}
        aria-label={fav ? "Tirar dos favoritos" : "Favoritar"}
        title={fav ? "Tirar dos favoritos" : "Favoritar"}
        className={`flex size-11 items-center justify-center border-2 border-borda-forte ${fav ? "text-ouro" : "text-suave hover:text-texto"}`}
      >
        {fav ? <TbStarFilled size={18} aria-hidden="true" /> : <TbStar size={18} aria-hidden="true" />}
      </button>
      <button
        type="button"
        // Grava o que estiver pendente para a impressão sair com o texto mais recente.
        onClick={() => void salvarPendente(id).finally(() => window.print())}
        className="inline-flex min-h-11 items-center gap-2 border-2 border-inverso px-4 text-sm font-bold hover:bg-inverso hover:text-sobre-inverso"
      >
        <TbPrinter size={16} aria-hidden="true" />
        Imprimir / salvar PDF
      </button>
    </div>
  );
}
