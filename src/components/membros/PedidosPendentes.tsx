"use client";

import { useState, useTransition } from "react";
import { decidirPedidoAction } from "@/app/org/membros/acoes";
import { Botao } from "@/components/ui/Botao";
import type { PedidoDeComite } from "@/lib/comites/pedidos";

/** Pedidos da comunidade para entrar nos comitês: a coordenação aprova ou recusa aqui. */
export function PedidosPendentes({ pedidos, nomesDosComites }: { pedidos: PedidoDeComite[]; nomesDosComites: Record<string, string> }) {
  const [erros, setErros] = useState<Record<number, string>>({});
  const [avisos, setAvisos] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();

  const decidir = (id: number, aprovar: boolean) =>
    iniciar(async () => {
      setErros((e) => ({ ...e, [id]: "" }));
      const r = await decidirPedidoAction(id, aprovar).catch((): { erro?: string; aviso?: string } => ({ erro: "Algo deu errado. Tente de novo." }));
      if (r.erro) setErros((e) => ({ ...e, [id]: r.erro! }));
      else if (r.aviso) setAvisos((a) => [...a, r.aviso!]);
    });

  // Fica na tela enquanto houver aviso, mesmo depois do último pedido decidido.
  if (!pedidos.length && !avisos.length) return null;
  return (
    <section aria-labelledby="pedidos" className="flex flex-col gap-3 border-2 border-ouro bg-ouro-suave p-4">
      <h2 id="pedidos" className="font-titulo text-xl font-extrabold">
        Pedidos para entrar ({pedidos.length})
      </h2>
      {avisos.length > 0 && (
        <div role="status" className="flex flex-col gap-1 border-2 border-marca bg-marca-suave p-3 text-sm font-bold">
          <p>Pedido aprovado, mas atenção:</p>
          {[...new Set(avisos)].map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {pedidos.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 border border-borda bg-superficie p-3">
            <p className="text-sm">
              <strong>{p.nome}</strong> quer entrar em <strong>{nomesDosComites[p.comite] ?? p.comite}</strong>
            </p>
            {p.habilidades && <p className="whitespace-pre-line break-words text-sm text-suave">Habilidades: {p.habilidades}</p>}
            {p.disponibilidade && <p className="text-sm text-suave">Disponibilidade: {p.disponibilidade}</p>}
            {!p.contaId && <p className="text-xs font-bold text-marca-texto">Ainda sem conta no portal: não dá para aprovar por aqui.</p>}
            <div className="flex flex-wrap gap-2">
              <Botao onClick={() => decidir(p.id, true)} disabled={pendente || !p.contaId}>
                Aprovar
              </Botao>
              <Botao variante="secundario" onClick={() => decidir(p.id, false)} disabled={pendente}>
                Recusar
              </Botao>
            </div>
            {erros[p.id] && (
              <p role="alert" className="text-xs font-bold text-marca-texto">
                {erros[p.id]}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
