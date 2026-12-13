"use client";

import { useState } from "react";
import { TbPencil } from "react-icons/tb";
import { editarProjetoAction } from "@/app/org/projetos/acoes";
import { campoDeTexto, DialogoDePedido } from "@/components/documentos/DialogoDePedido";

/** Botão do cabeçalho do projeto: muda o nome e a descrição numa janela. */
export function EditarProjeto({ id, nome, descricao }: { id: string; nome: string; descricao: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [novoNome, setNovoNome] = useState(nome);
  const [novaDescricao, setNovaDescricao] = useState(descricao ?? "");

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setNovoNome(nome);
          setNovaDescricao(descricao ?? "");
          setAberto(true);
        }}
        className="rotulo inline-flex min-h-11 items-center gap-1.5 font-bold text-marca-texto underline underline-offset-4 hover:text-texto"
      >
        <TbPencil size={15} aria-hidden="true" />
        Editar nome e descrição
      </button>
      {aberto && (
        <DialogoDePedido titulo="Editar projeto" rotuloConfirmar="Salvar" aoFechar={() => setAberto(false)} aoConfirmar={async () => (await editarProjetoAction(id, novoNome, novaDescricao)).erro}>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Nome
            <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} required maxLength={120} className={`${campoDeTexto} font-normal`} />
          </label>
          <label className="mt-3 flex flex-col gap-1 text-sm font-bold">
            Descrição
            <textarea value={novaDescricao} onChange={(e) => setNovaDescricao(e.target.value)} rows={4} maxLength={1000} className={`${campoDeTexto} py-2 font-normal`} />
          </label>
        </DialogoDePedido>
      )}
    </>
  );
}
