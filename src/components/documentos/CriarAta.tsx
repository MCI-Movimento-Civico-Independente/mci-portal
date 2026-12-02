"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TbFileText } from "react-icons/tb";
import { criarAtaAction, type Retorno } from "@/app/org/documentos/acoes";
import { Botao } from "@/components/ui/Botao";

/** "Criar ata": gera a ata na pasta "Atas", com data, pauta e quem respondeu "Vou", e abre. */
export function CriarAta({ reuniaoId }: { reuniaoId: string }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function criar() {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    const r: Retorno = await criarAtaAction(reuniaoId).catch(() => ({ erro: "Algo deu errado. Tente de novo." }));
    if (r.id) return router.push(`/org/documentos/${r.id}`);
    setOcupado(false);
    setErro(r.erro ?? "Não deu para criar a ata.");
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Botao variante="secundario" onClick={() => void criar()} disabled={ocupado}>
        <TbFileText size={16} aria-hidden="true" />
        {ocupado ? "Criando…" : "Criar ata"}
      </Botao>
      {erro && (
        <p role="alert" className="text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
    </div>
  );
}
