import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

// As cartas do Plenário do Absurdo. Cores fixas (não mudam com o tema), como cartas de verdade:
// pauta preta com borda amarela, resposta branca com borda preta, verso branco com o nome do jogo.
// Tamanhos: "mao" (na mão de cartas, acompanha a tela) e "mesa" (no palco da mesa, em px do palco).

const LACUNA = "____";

/** Texto da pauta com as lacunas; se houver respostas, entram no lugar das lacunas, destacadas. */
export function TextoDaPauta({ texto, respostas }: { texto: string; respostas?: (string | null)[] | null }) {
  const partes = texto.split(LACUNA);
  const saida: ReactNode[] = [];
  partes.forEach((parte, i) => {
    saida.push(<span key={`t${i}`}>{parte}</span>);
    if (i < partes.length - 1) {
      const r = respostas?.[i];
      saida.push(
        r ? (
          <span key={`r${i}`} className="bg-ouro px-1 text-[#000001] [box-decoration-break:clone]">
            {r.replace(/\.$/, "")}
          </span>
        ) : (
          <span key={`l${i}`} className="inline-block w-[3.2em] border-b-2 border-current align-baseline" aria-label="lacuna" />
        ),
      );
    }
  });
  return <>{saida}</>;
}

/** A pauta, sempre no palco da mesa. */
export function CartaPauta({ texto, respostas, alvo, rotulo }: { texto: string; respostas?: (string | null)[] | null; alvo?: boolean; rotulo?: string }) {
  const longo = texto.length + (respostas?.join("").length ?? 0) > 110;
  return (
    <div
      className={`flex h-[280px] w-[200px] shrink-0 flex-col justify-between border-[3px] bg-[#000001] p-4 text-[#ecddd9] transition-[outline-color] ${
        alvo ? "border-marca outline-[6px] outline-offset-4 outline-ouro" : "border-ouro outline-0 outline-transparent"
      }`}
    >
      <p className={`font-bold leading-snug ${longo ? "text-[17px]" : "text-[21px]"}`}>
        <TextoDaPauta texto={texto} respostas={respostas} />
      </p>
      <p className="rotulo text-[10px] text-ouro">{rotulo ?? "Plenário do Absurdo"}</p>
    </div>
  );
}

const TAMANHO_RESPOSTA = {
  mao: "h-32 w-[5.5rem] p-2.5 text-[12px] md:h-40 md:w-[6.5rem] md:text-[13px]",
  mesa: "h-[150px] w-[108px] p-2.5 text-[13.5px]",
};

export function CartaResposta({ texto, destaque, tamanho = "mao" }: { texto: string; destaque?: boolean; tamanho?: keyof typeof TAMANHO_RESPOSTA }) {
  return (
    <div
      className={`flex shrink-0 flex-col justify-between border-2 bg-white text-left font-bold leading-tight text-[#000001] ${TAMANHO_RESPOSTA[tamanho]} ${
        destaque ? "border-marca outline-4 outline-ouro" : "border-[#000001]"
      }`}
    >
      <span>{texto}</span>
      <span className="rotulo text-[8px] text-[#5e5452]">Plenário do Absurdo</span>
    </div>
  );
}

/** Verso das cartas de resposta: branco, com o nome do jogo e a assinatura do MCI. */
export function VersoDaCarta({ quantidade, tamanho = "mesa" }: { quantidade?: number; tamanho?: keyof typeof TAMANHO_RESPOSTA }) {
  return (
    <div className={`relative flex shrink-0 flex-col justify-between overflow-hidden border-2 border-[#000001] bg-white text-[#000001] ${TAMANHO_RESPOSTA[tamanho]}`}>
      <span className="font-impacto text-[22px] uppercase leading-[0.95]">
        Plenário
        <br />
        do
        <br />
        Absurdo
      </span>
      <span className="flex items-end justify-between">
        <Logo className="text-lg" />
        {quantidade && quantidade > 1 ? <span className="rotulo bg-[#000001] px-1 text-[9px] font-bold text-white">{quantidade} cartas</span> : null}
      </span>
    </div>
  );
}
