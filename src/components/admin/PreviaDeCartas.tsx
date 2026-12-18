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
    const limpo = texto
      .split(/\r?\n/)
      .map((linha) => linha.replace(/\s+/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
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

/** Uma carta solta na prévia: levemente torta, com sombra, e vira ao mudar de texto. */
function CartaSolta({ giro, chave, children }: { giro: string; chave: string; children: ReactNode }) {
  return (
    <div className={`${giro} shadow-[0_22px_40px_-14px_rgba(0,0,0,0.55)] transition-transform duration-300 hover:rotate-0`}>
      <div key={chave} className="animate-[virar-carta_.3s_ease-out]">
        {children}
      </div>
    </div>
  );
}

/** A prévia: as duas cartas pretas lado a lado (a pauta e a pauta com a resposta) e a branca embaixo. */
export function PainelDaPrevia() {
  const { pauta: p, resposta: r } = usePrevia();
  const pauta = p?.texto ?? EXEMPLO_PAUTA;
  const resposta = r?.texto ?? EXEMPLO_RESPOSTA;
  const lacunas = Math.max(1, pauta.split("____").length - 1);
  return (
    <aside aria-label="Prévia das cartas" className="grid w-fit grid-cols-[200px_200px] gap-x-7 gap-y-8 justify-self-start px-2 pt-1 lg:sticky lg:top-6">
      <CartaSolta giro="-rotate-2" chave={pauta}>
        <CartaPauta texto={pauta} />
      </CartaSolta>
      <CartaSolta giro="rotate-[1.5deg] translate-y-2" chave={`${pauta}|${resposta}`}>
        <CartaPauta texto={pauta} respostas={Array.from({ length: lacunas }, () => resposta)} />
      </CartaSolta>
      <CartaSolta giro="rotate-[2.5deg] translate-x-4" chave={resposta}>
        <CartaResposta texto={resposta} tamanho="pauta" />
      </CartaSolta>
    </aside>
  );
}
