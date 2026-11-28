import { Extension } from "@tiptap/core";
import { Plugin, type EditorState, type Transaction } from "@tiptap/pm/state";

/*
 * Todo nó com o atributo "bid" (citação de tarefa, grupo ou pessoa) ganha um identificador fixo:
 * criado ao inserir, mantido ao mover e trocado na cópia (duplicar ou colar de novo).
 */

function corrigir(depois: EditorState, antes: EditorState | null, mudancas: readonly Transaction[]): Transaction | null {
  const nos: { pos: number; bid: unknown }[] = [];
  depois.doc.descendants((no, pos) => {
    if (no.type.spec.attrs && "bid" in no.type.spec.attrs) nos.push({ pos, bid: no.attrs.bid });
  });
  if (!nos.length) return null;

  // Quem já tinha o bid continua com ele, mesmo que a cópia tenha entrado antes no texto.
  const donos = new Map<unknown, number>();
  antes?.doc.descendants((no, posAntiga) => {
    if (!no.attrs.bid) return;
    let pos = posAntiga;
    for (const t of mudancas) {
      const r = t.mapping.mapResult(pos, 1);
      if (r.deletedAfter) return;
      pos = r.pos;
    }
    if (depois.doc.nodeAt(pos)?.attrs.bid === no.attrs.bid) donos.set(no.attrs.bid, pos);
  });

  const tr = depois.tr;
  for (const { pos, bid } of nos) {
    if (bid && (donos.get(bid) ?? pos) === pos) {
      donos.set(bid, pos);
      continue;
    }
    tr.setNodeMarkup(pos, undefined, { ...depois.doc.nodeAt(pos)!.attrs, bid: crypto.randomUUID() });
  }
  return tr.docChanged ? tr : null;
}

export const Bids = Extension.create({
  name: "bids",
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction: (mudancas, antes, depois) => (mudancas.some((t) => t.docChanged) ? corrigir(depois, antes, mudancas) : null),
    }),
  ],
  // Documentos de antes do bid: completa ao abrir.
  onCreate() {
    const tr = corrigir(this.editor.state, null, []);
    if (tr) this.editor.view.dispatch(tr.setMeta("addToHistory", false));
  },
});
