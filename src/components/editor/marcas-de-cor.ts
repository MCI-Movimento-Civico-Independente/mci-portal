import { Mark } from "@tiptap/core";
import { ehCor, MARCAS_DE_COR, type MarcaDeCor } from "@/lib/paginas/cores";

/** Cor do texto ou do fundo: um <span> com o nome da cor, aceito só se estiver na lista. */
function marcaDeCor(nome: MarcaDeCor) {
  const atributo = MARCAS_DE_COR[nome];
  return Mark.create({
    name: nome,
    addAttributes: () => ({
      cor: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute(atributo),
        renderHTML: (attrs: Record<string, unknown>) => (ehCor(attrs.cor) ? { [atributo]: attrs.cor } : {}),
      },
    }),
    parseHTML: () => [{ tag: `span[${atributo}]`, getAttrs: (el: HTMLElement) => (ehCor(el.getAttribute(atributo)) ? null : false) }],
    renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
  });
}

export const CorDoTexto = marcaDeCor("corDoTexto");
export const CorDoFundo = marcaDeCor("corDoFundo");
