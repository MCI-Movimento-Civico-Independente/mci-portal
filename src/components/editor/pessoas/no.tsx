"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { PessoaChip } from "./PessoaChip";

function PessoaView({ node, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" data-bid={node.attrs.bid} contentEditable={false}>
      <PessoaChip contaId={node.attrs.contaId as string} selecionado={selected} />
    </NodeViewWrapper>
  );
}

const dado = (nome: string, marca: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => el.getAttribute(marca),
  renderHTML: (attrs: Record<string, unknown>) => (attrs[nome] ? { [marca]: attrs[nome] as string } : {}),
});

/** Guarda só quem é (contaId) e o bid; o nome vem ao vivo. */
export const PessoaMencao = Node.create({
  name: "pessoaMencao",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ contaId: dado("contaId", "data-conta"), bid: dado("bid", "data-bid") }),
  parseHTML: () => [{ tag: 'span[data-vinculo="pessoaMencao"]', getAttrs: (el) => (el.getAttribute("data-conta") ? null : false) }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-vinculo": "pessoaMencao" })],
  renderText: () => "@pessoa",
  addNodeView: () => ReactNodeViewRenderer(PessoaView, { as: "span" }),
});
