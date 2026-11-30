"use client";

import Link from "next/link";
import { TbArchive, TbArrowBackUp, TbDots, TbFileImport } from "react-icons/tb";
import { arquivarProjetoAction } from "@/app/org/projetos/acoes";
import { itemDeMenu, MenuSuspenso } from "@/components/paginas/MenuSuspenso";

/** Arquivar ou reativar o projeto. Em telas pequenas fica dentro do menu "...". */
export function BotaoArquivar({ id, arquivado }: { id: string; arquivado: boolean }) {
  const Icone = arquivado ? TbArrowBackUp : TbArchive;
  const formulario = (className: string, aoEnviar?: () => void) => (
    <form
      action={arquivarProjetoAction.bind(null, id, !arquivado)}
      onSubmit={(e) => {
        if (!arquivado && !window.confirm("Arquivar este projeto? As tarefas dele continuam existindo.")) {
          e.preventDefault();
        }
        aoEnviar?.();
      }}
    >
      <button type="submit" className={className}>
        <Icone size={16} aria-hidden="true" />
        {arquivado ? "Reativar" : "Arquivar"}
      </button>
    </form>
  );

  return (
    <>
      <div className="order-first max-md:hidden">{formulario("inline-flex min-h-11 items-center gap-2 px-3 text-sm font-bold hover:bg-sutil")}</div>
      <MenuSuspenso
        rotulo="Mais ações do projeto"
        botao={<TbDots size={20} aria-hidden="true" />}
        className="flex size-11 shrink-0 items-center justify-center border-2 border-borda hover:bg-sutil md:hidden"
      >
        {(fechar) => (
          <>
            {!arquivado && (
              <Link href={`/org/projetos/importar?projeto=${id}`} onClick={fechar} className={itemDeMenu}>
                <TbFileImport size={16} aria-hidden="true" />
                Importar tarefas
              </Link>
            )}
            {formulario(itemDeMenu, fechar)}
          </>
        )}
      </MenuSuspenso>
    </>
  );
}
