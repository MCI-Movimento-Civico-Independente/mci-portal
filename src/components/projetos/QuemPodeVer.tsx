"use client";

import { useState } from "react";
import { TbLock, TbWorld } from "react-icons/tb";
import { definirRestricaoAction } from "@/app/org/projetos/acoes";
import { campoDeTexto, DialogoDePedido } from "@/components/documentos/DialogoDePedido";

/** "Quem pode ver" no cabeçalho do projeto: toda a organização ou um comitê (admins e a coordenação sempre veem). */
export function QuemPodeVer({ projetoId, atual, comites }: { projetoId: string; atual: string | null; comites: { slug: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState(atual ?? "");
  const nome = comites.find((c) => c.slug === atual)?.nome ?? atual;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setEscolha(atual ?? "");
          setAberto(true);
        }}
        className="rotulo inline-flex min-h-11 items-center gap-2 text-suave hover:text-texto"
      >
        {atual ? <TbLock size={14} aria-hidden="true" /> : <TbWorld size={14} aria-hidden="true" />}
        {atual ? `Só ${nome}, a coordenação e admins veem` : "Toda a organização vê"}
        <span className="text-marca-texto underline">Alterar</span>
      </button>
      {aberto && (
        <DialogoDePedido
          titulo="Quem pode ver este projeto"
          descricao="Com um comitê escolhido, só os membros dele, o Comitê de Coordenação e os admins veem o projeto, as abas, as tarefas e as páginas."
          rotuloConfirmar="Salvar"
          aoFechar={() => setAberto(false)}
          aoConfirmar={async () => (await definirRestricaoAction(projetoId, escolha || null)).erro}
        >
          <label className="rotulo mb-1 block" htmlFor="quem-ve">
            Quem pode ver
          </label>
          <select id="quem-ve" value={escolha} onChange={(e) => setEscolha(e.target.value)} className={campoDeTexto}>
            <option value="">Toda a organização</option>
            {comites.map((c) => (
              <option key={c.slug} value={c.slug}>
                Só o comitê: {c.nome}
              </option>
            ))}
          </select>
        </DialogoDePedido>
      )}
    </>
  );
}
