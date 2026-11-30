"use client";

import { LinkLocal } from "@/components/LinkLocal";
import { useState, type ReactNode } from "react";
import { TbArrowDown, TbArrowUp, TbChevronRight, TbDots, TbPencil, TbPlus, TbTrash } from "react-icons/tb";
import { excluirGrupoAction, moverGrupoAction } from "@/app/org/projetos/acoes";
import { itemDeMenu, MenuSuspenso } from "@/components/paginas/MenuSuspenso";
import { BotaoAcao } from "@/components/ui/BotaoAcao";
import type { GrupoBasico } from "@/lib/grupos-tipos";
import { fraseDoProgresso, type Progresso } from "@/lib/progresso";
import { FormEditarGrupo, PaletaCor } from "./FormGrupo";

type Props = {
  grupo: GrupoBasico;
  /** O último grupo do projeto não pode ser excluído. */
  podeExcluir?: boolean;
  progresso: Progresso;
  /** Caixa que seleciona as tarefas do grupo (no quadro do projeto). */
  selecao?: ReactNode;
  /** Avisa quando o grupo é aberto ou recolhido. */
  aoAlternar?: (aberto: boolean) => void;
  /** Link que abre "Nova tarefa" já com este grupo escolhido. */
  hrefNovaTarefa: string;
  primeiro?: boolean;
  ultimo?: boolean;
  children: ReactNode;
};

/** Grupo do projeto (como na Monday): cabeçalho que expande e comprime a lista de tarefas. */
export function GrupoRecolhivel({ grupo, progresso, selecao, aoAlternar, hrefNovaTarefa, primeiro = false, ultimo = false, podeExcluir = true, children }: Props) {
  const [aberto, setAberto] = useState(true);
  const [editando, setEditando] = useState(false);
  const nome = grupo.nome;
  const idConteudo = `grupo-${grupo.id}`;
  const { tarefas: total, pct } = progresso;
  const avisoExcluir = `Excluir o grupo "${nome}"?${total > 0 ? ` As ${total} tarefas dele não são apagadas: vão para o primeiro grupo que sobrar.` : ""}`;

  return (
    <section id={`secao-grupo-${grupo.id}`} aria-label={nome} className="scroll-mt-24 border-2 border-borda bg-superficie">
      <div className="flex flex-wrap items-center gap-x-2 border-b-2 border-borda">
        {selecao}
        <div className={selecao ? "" : "pl-1"}>
          <PaletaCor id={grupo.id} cor={grupo.cor} nome={nome} />
        </div>
        {editando ? (
          <FormEditarGrupo id={grupo.id} nome={grupo.nome} aoTerminar={() => setEditando(false)} />
        ) : (
          <button
            type="button"
            aria-expanded={aberto}
            aria-controls={idConteudo}
            onClick={() => {
              setAberto(!aberto);
              aoAlternar?.(!aberto);
            }}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-1 text-left hover:text-marca-texto"
          >
            <TbChevronRight size={18} aria-hidden="true" className={`shrink-0 transition-transform ${aberto ? "rotate-90" : ""}`} />
            {/* Em tela pequena a contagem desce para a linha de baixo, sem disputar espaço. */}
            <span className="flex min-w-0 flex-col py-1 md:flex-row md:items-center md:gap-2 md:py-0">
              <span className="truncate font-titulo text-[15px] font-extrabold uppercase tracking-tight md:text-lg">{nome}</span>
              <span className="rotulo shrink-0 text-suave max-md:text-[10px]">
                {total} {total === 1 ? "tarefa" : "tarefas"}
                {total > 0 && (
                  <>
                    {" · "}
                    <span title={fraseDoProgresso(progresso)}>{pct}%</span>
                  </>
                )}
              </span>
            </span>
          </button>
        )}

        {!editando && (
          <div className="flex items-center max-md:hidden">
            <LinkLocal
              href={hrefNovaTarefa}
              className="rotulo inline-flex min-h-11 items-center gap-1 px-2.5 font-bold hover:bg-inverso hover:text-sobre-inverso"
            >
              <TbPlus size={15} aria-hidden="true" />
              Tarefa
            </LinkLocal>
            {
              <>
                <BotaoAcao acao={moverGrupoAction.bind(null, grupo.id, "cima")} desabilitado={primeiro} rotulo={`Subir ${nome}`}>
                  <TbArrowUp size={16} aria-hidden="true" />
                </BotaoAcao>
                <BotaoAcao acao={moverGrupoAction.bind(null, grupo.id, "baixo")} desabilitado={ultimo} rotulo={`Descer ${nome}`}>
                  <TbArrowDown size={16} aria-hidden="true" />
                </BotaoAcao>
                <button
                  type="button"
                  aria-label={`Editar ${nome}`}
                  onClick={() => setEditando(true)}
                  className="flex size-11 items-center justify-center hover:bg-sutil"
                >
                  <TbPencil size={16} aria-hidden="true" />
                </button>
                {podeExcluir && (
                  <BotaoAcao
                    acao={excluirGrupoAction.bind(null, grupo.id)}
                    aviso={avisoExcluir}
                    perigo
                    rotulo={`Excluir ${nome}`}
                  >
                    <TbTrash size={16} aria-hidden="true" />
                  </BotaoAcao>
                )}
              </>
            }
          </div>
        )}
        {!editando && (
          <MenuSuspenso
            rotulo={`Ações do grupo ${nome}`}
            botao={<TbDots size={20} aria-hidden="true" />}
            className="flex size-11 shrink-0 items-center justify-center hover:bg-sutil md:hidden"
          >
            {(fechar) => (
              <>
                <LinkLocal
                  href={hrefNovaTarefa}
                  // Fecha o menu depois que o clique foi tratado.
                  onClick={() => setTimeout(fechar)}
                  className={itemDeMenu}
                >
                  <TbPlus size={16} aria-hidden="true" />
                  Nova tarefa
                </LinkLocal>
                <button
                  type="button"
                  onClick={() => {
                    fechar();
                    setEditando(true);
                  }}
                  className={itemDeMenu}
                >
                  <TbPencil size={16} aria-hidden="true" />
                  Renomear
                </button>
                <BotaoAcao acao={moverGrupoAction.bind(null, grupo.id, "cima")} desabilitado={primeiro} aoEnviar={fechar} className={itemDeMenu}>
                  <TbArrowUp size={16} aria-hidden="true" />
                  Subir grupo
                </BotaoAcao>
                <BotaoAcao acao={moverGrupoAction.bind(null, grupo.id, "baixo")} desabilitado={ultimo} aoEnviar={fechar} className={itemDeMenu}>
                  <TbArrowDown size={16} aria-hidden="true" />
                  Descer grupo
                </BotaoAcao>
                {podeExcluir && (
                  <BotaoAcao acao={excluirGrupoAction.bind(null, grupo.id)} aviso={avisoExcluir} aoEnviar={fechar} className={`${itemDeMenu} text-marca-texto`}>
                    <TbTrash size={16} aria-hidden="true" />
                    Excluir grupo
                  </BotaoAcao>
                )}
              </>
            )}
          </MenuSuspenso>
        )}
      </div>

      {/* hidden em vez de desmontar: preserva o que a pessoa estava editando nas linhas. */}
      <div id={idConteudo} hidden={!aberto} className="p-1 md:p-3">
        {children}
      </div>
    </section>
  );
}
