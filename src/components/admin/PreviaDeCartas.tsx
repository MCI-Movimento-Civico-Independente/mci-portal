"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CartaPauta, CartaResposta } from "@/components/jogos/plenario/Cartas";

// Prévia das cartas no editor de pacotes: um painel fixo à direita que mostra a pauta e a resposta
// como ficam na partida. Muda com o que se digita na carta nova e com o clique numa carta da lista.

type Tipo = "pauta" | "resposta";
type Escolha = { texto: string; id: number | null } | null;

type Previa = {
  pauta: Escolha;
  resposta: Escolha;
  digitar: (tipo: Tipo, texto: string) => void;
  escolher: (tipo: Tipo, id: number, texto: string) => void;
};

const Contexto = createContext<Previa>({ pauta: null, resposta: null, digitar: () => {}, escolher: () => {} });
export const usePrevia = () => useContext(Contexto);

export function PreviaDeCartasProvider({ children }: { children: ReactNode }) {
  const [pauta, setPauta] = useState<Escolha>(null);
  const [resposta, setResposta] = useState<Escolha>(null);
  const digitar = useCallback((tipo: Tipo, texto: string) => {
    const limpo = texto.replace(/\s+/g, " ").trim();
    const valor = limpo ? { texto: limpo, id: null } : null;
    if (tipo === "pauta") setPauta(valor);
    else setResposta(valor);
  }, []);
  const escolher = useCallback((tipo: Tipo, id: number, texto: string) => {
    const set = tipo === "pauta" ? setPauta : setResposta;
    set((atual) => (atual?.id === id ? null : { texto, id }));
  }, []);
  const valor = useMemo(() => ({ pauta, resposta, digitar, escolher }), [pauta, resposta, digitar, escolher]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

const EXEMPLO_PAUTA = "A sessão foi suspensa por causa de ____.";
const EXEMPLO_RESPOSTA = "Uma pochete com o brasão da República.";

/** O painel da prévia: pauta, resposta e as duas juntas, como ficam na mesa. */
export function PainelDaPrevia() {
  const { pauta: p, resposta: r } = usePrevia();
  const pauta = p?.texto ?? EXEMPLO_PAUTA;
  const resposta = r?.texto ?? EXEMPLO_RESPOSTA;
  const lacunas = Math.max(1, pauta.split("____").length - 1);
  const legenda = "rotulo text-[10px] text-suave";
  const origem = (e: Escolha, nome: string) => (!e ? `${nome} de exemplo` : e.id === null ? `${nome} que você está escrevendo` : `${nome} da lista`);
  return (
    <aside aria-label="Prévia das cartas" className="flex w-fit flex-col gap-3 justify-self-start border-2 border-borda bg-cartao p-4 lg:sticky lg:top-6">
      <p className="rotulo text-[11px] font-bold">Prévia · como fica na partida</p>
      <div className="flex items-start gap-3">
        <figure className="flex flex-col gap-1">
          <div key={pauta} className="animate-[virar-carta_.3s_ease-out]">
            <CartaPauta texto={pauta} />
          </div>
          <figcaption className={`${legenda} max-w-[200px]`}>{origem(p, "Pauta")}</figcaption>
        </figure>
        <figure className="flex flex-col gap-1">
          <div key={resposta} className="animate-[virar-carta_.3s_ease-out]">
            <CartaResposta texto={resposta} tamanho="mesa" />
          </div>
          <figcaption className={`${legenda} max-w-[108px]`}>{origem(r, "Resposta")}</figcaption>
        </figure>
      </div>
      <figure className="flex flex-col gap-1">
        <CartaPauta texto={pauta} respostas={Array.from({ length: lacunas }, () => resposta)} />
        <figcaption className={legenda}>Na mesa, com a resposta na lacuna</figcaption>
      </figure>
      <p className="max-w-[320px] text-xs text-suave">Clique numa carta da lista para ver como ela fica. Clique de novo para voltar ao exemplo.</p>
    </aside>
  );
}
