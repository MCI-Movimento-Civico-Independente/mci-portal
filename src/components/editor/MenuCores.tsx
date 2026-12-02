import type { Editor } from "@tiptap/core";
import { CORES, type Cor, type MarcaDeCor } from "@/lib/paginas/cores";

const quadro =
  "flex size-11 md:size-10 items-center justify-center border border-borda hover:border-texto aria-pressed:border-2 aria-pressed:border-texto";

/** Paleta do menu de seleção: cor do texto e cor do fundo do trecho marcado. */
export function MenuCores({
  editor,
  texto,
  fundo,
  abaixo,
}: {
  editor: Editor;
  texto: Cor | null;
  fundo: Cor | null;
  /** null abre acima do menu; um número abre abaixo, com essa distância, depois do trecho. */
  abaixo: number | null;
}) {
  const pintar = (marca: MarcaDeCor, cor: Cor | null) => {
    const comando = editor.chain().focus();
    // O fundo colorido substitui o destaque amarelo.
    if (marca === "corDoFundo") comando.unsetMark("highlight");
    if (cor) comando.setMark(marca, { cor }).run();
    else comando.unsetMark(marca).run();
  };

  const secao = (titulo: string, marca: MarcaDeCor, atual: Cor | null) => (
    <div role="group" aria-label={titulo}>
      <p className="rotulo pb-1 text-[10px] text-suave">{titulo}</p>
      <div className="grid grid-cols-5 gap-1">
        {[{ valor: null, rotulo: marca === "corDoTexto" ? "Padrão" : "Sem fundo" }, ...CORES].map((c) => (
          <button
            key={c.rotulo}
            type="button"
            aria-label={`${titulo}: ${c.rotulo}`}
            title={c.rotulo}
            aria-pressed={atual === c.valor}
            onClick={() => pintar(marca, c.valor)}
            className={quadro}
          >
            <span
              aria-hidden="true"
              {...(marca === "corDoTexto" ? { "data-tinta": c.valor ?? undefined } : { "data-grifo": c.valor ?? undefined })}
              className={`flex size-11 md:size-7 items-center justify-center font-titulo text-base font-extrabold ${
                marca === "corDoFundo" && !c.valor ? "border border-dashed border-borda-forte" : ""
              }`}
            >
              A
            </span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div
      style={abaixo === null ? undefined : { marginTop: abaixo }}
      className={`absolute left-0 z-10 flex max-h-72 w-max flex-col gap-3 overflow-y-auto border border-texto bg-menu p-2 ${
        abaixo === null ? "bottom-full mb-1" : "top-full"
      }`}
    >
      {secao("Cor do texto", "corDoTexto", texto)}
      {secao("Cor do fundo", "corDoFundo", fundo)}
    </div>
  );
}
