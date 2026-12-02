"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TbPlus } from "react-icons/tb";
import { criarDocumentoAction, type Retorno } from "@/app/org/documentos/acoes";
import { itemDeMenu, MenuSuspenso } from "@/components/paginas/MenuSuspenso";
import { MODELOS } from "@/lib/documentos/tipos";

/** "Novo documento": Em branco, Ata de reunião, Guia ou Proposta. */
export function NovoDocumento({ pastaId }: { pastaId: string | null }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function criar(modelo: string) {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    const r: Retorno = await criarDocumentoAction(modelo, pastaId).catch(() => ({ erro: "Algo deu errado. Tente de novo." }));
    if (r.id) return router.push(`/org/documentos/${r.id}`);
    setOcupado(false);
    setErro(r.erro ?? "Não deu para criar.");
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <MenuSuspenso
        rotulo="Novo documento"
        botao={
          <>
            <TbPlus size={16} aria-hidden="true" />
            Novo documento
          </>
        }
        className="inline-flex min-h-11 items-center gap-2 border-2 border-inverso bg-inverso px-4 text-sm font-bold text-sobre-inverso hover:border-marca-texto hover:bg-marca-texto"
      >
        {(fechar) =>
          MODELOS.map((m) => (
            <button
              key={m.valor}
              type="button"
              className={`${itemDeMenu} flex-col !items-start !gap-0 py-2`}
              onClick={() => {
                fechar();
                void criar(m.valor);
              }}
            >
              <span className="font-bold">{m.rotulo}</span>
              <span className="text-xs text-suave">{m.descricao}</span>
            </button>
          ))
        }
      </MenuSuspenso>
      {erro && (
        <p role="alert" className="text-xs font-bold text-marca-texto">
          {erro}
        </p>
      )}
    </div>
  );
}
