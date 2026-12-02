"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection } from "@tiptap/pm/state";
import { useState } from "react";
import { TbBold, TbChevronDown, TbHighlight, TbItalic, TbLink, TbPalette } from "react-icons/tb";
import type { Cor } from "@/lib/paginas/cores";
import { BLOCOS_DA_PAGINA, transformar } from "./blocos";
import { MenuCores } from "./MenuCores";
import { naTabela } from "./inserir";

const botao = "flex size-11 md:size-9 shrink-0 items-center justify-center hover:bg-superficie aria-pressed:bg-inverso aria-pressed:text-sobre-inverso";

/** Menu flutuante da página ao selecionar texto. */
export function MenuSelecao({ editor, aoPedirLink }: { editor: Editor; aoPedirLink: () => void }) {
  /** Painel aberto embaixo do menu. */
  const [painel, setPainel] = useState<"blocos" | "cores" | null>(null);
  const lista = painel === "blocos";
  const [abaixo, setAbaixo] = useState<number | null>(null);
  const ativo = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      highlight: e.isActive("highlight"),
      link: e.isActive("link"),
      tinta: (e.getAttributes("corDoTexto").cor ?? null) as Cor | null,
      grifo: (e.getAttributes("corDoFundo").cor ?? null) as Cor | null,
      tabela: naTabela(e),
    }),
  });

  const marca = (rotulo: string, Icone: typeof TbBold, ligado: boolean, aoClicar: () => void) => (
    <button type="button" aria-label={rotulo} title={rotulo} aria-pressed={ligado} onClick={aoClicar} className={botao}>
      <Icone size={17} aria-hidden="true" />
    </button>
  );

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", onHide: () => setPainel(null) }}
      // Só para texto selecionado: imagens, arquivos e cartões têm os próprios botões.
      shouldShow={({ editor: e, state, from, to }) =>
        e.isEditable && !(state.selection instanceof NodeSelection) && state.doc.textBetween(from, to).length > 0
      }
      onMouseDown={(e) => e.preventDefault()}
      className="z-30 border border-texto bg-menu text-texto"
    >
      <div className="relative flex items-center">
        {marca("Negrito (Ctrl+B)", TbBold, ativo.bold, () => editor.chain().focus().toggleBold().run())}
        {marca("Itálico (Ctrl+I)", TbItalic, ativo.italic, () => editor.chain().focus().toggleItalic().run())}
        {marca("Link (Ctrl+K)", TbLink, ativo.link, aoPedirLink)}
        {marca("Destaque (Ctrl+Shift+H)", TbHighlight, ativo.highlight, () => editor.chain().focus().unsetMark("corDoFundo").toggleHighlight().run())}
        <button
          type="button"
          aria-label="Cores"
          title="Cor do texto e do fundo"
          aria-expanded={painel === "cores"}
          onClick={(e) => {
            // O trecho precisa continuar à vista: acima, se couber sob a barra do topo; senão, depois dele.
            const botaoDeCores = e.currentTarget.getBoundingClientRect();
            const fimDoTrecho = editor.view.coordsAtPos(editor.state.selection.to).bottom;
            setAbaixo(botaoDeCores.top > 320 ? null : Math.max(4, fimDoTrecho - botaoDeCores.bottom + 6));
            setPainel((v) => (v === "cores" ? null : "cores"));
          }}
          className={`${botao} aria-expanded:bg-superficie`}
        >
          <TbPalette size={17} aria-hidden="true" />
        </button>
        {painel === "cores" && <MenuCores editor={editor} texto={ativo.tinta} fundo={ativo.grifo} abaixo={abaixo} />}
        {!ativo.tabela && <span aria-hidden="true" className="mx-1 h-5 w-px bg-borda" />}
        <button
          type="button"
          hidden={ativo.tabela}
          aria-expanded={lista}
          onClick={() => setPainel((v) => (v === "blocos" ? null : "blocos"))}
          className={`h-11 md:h-9 items-center gap-1 whitespace-nowrap px-2 text-sm hover:bg-superficie ${ativo.tabela ? "hidden" : "flex"}`}
        >
          Transformar em
          <TbChevronDown size={14} aria-hidden="true" />
        </button>
        {lista && !ativo.tabela && (
          <div className="absolute right-0 top-full z-10 mt-1 max-h-64 w-60 overflow-y-auto whitespace-nowrap border border-texto bg-menu p-1.5">
            {BLOCOS_DA_PAGINA.filter((b) => b.transforma).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setPainel(null);
                  transformar(editor, b);
                }}
                className="flex min-h-11 md:min-h-9 w-full items-center gap-3 px-3 text-left text-sm hover:bg-superficie"
              >
                <b.icone size={16} aria-hidden="true" />
                {b.rotulo}
              </button>
            ))}
          </div>
        )}
      </div>
    </BubbleMenu>
  );
}
