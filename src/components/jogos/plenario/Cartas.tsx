import type { ReactNode } from "react";

// As cartas do Plenário do Absurdo. Cores fixas (não mudam com o tema), como cartas de verdade:
// pauta preta com borda amarela, resposta branca com borda preta, verso laranja.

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
          <span key={`r${i}`} className="bg-ouro px-1 text-[#000001]">
            {r.replace(/\.$/, "")}
          </span>
        ) : (
          <span key={`l${i}`} className="inline-block w-16 border-b-2 border-current align-baseline" aria-label="lacuna" />
        ),
      );
    }
  });
  return <>{saida}</>;
}

export function CartaPauta({ texto, respostas, alvo, rotulo }: { texto: string; respostas?: (string | null)[] | null; alvo?: boolean; rotulo?: string }) {
  return (
    <div
      className={`flex h-44 w-32 shrink-0 flex-col justify-between border-2 bg-[#000001] p-3 text-[#ecddd9] sm:h-64 sm:w-48 sm:p-4 ${
        alvo ? "border-marca outline-4 outline-offset-4 outline-marca" : "border-ouro"
      }`}
    >
      <p className="text-sm font-bold leading-snug sm:text-lg">
        <TextoDaPauta texto={texto} respostas={respostas} />
      </p>
      <p className="rotulo text-[9px] text-ouro">{rotulo ?? "Plenário do Absurdo"}</p>
    </div>
  );
}

export function CartaResposta({ texto, destaque, pequena }: { texto: string; destaque?: boolean; pequena?: boolean }) {
  return (
    <div
      className={`flex shrink-0 flex-col justify-between border-2 bg-white p-2.5 text-left font-bold leading-tight text-[#000001] ${
        pequena ? "h-32 w-24 text-[12px]" : "h-32 w-[5.5rem] text-[12px] md:h-40 md:w-[6.25rem] md:text-[13px]"
      } ${destaque ? "border-marca outline-4 outline-ouro" : "border-[#000001]"}`}
    >
      <span>{texto}</span>
      <span className="rotulo text-[8px] text-[#5e5452]">Plenário do Absurdo</span>
    </div>
  );
}

export function VersoDaCarta({ pequena, quantidade }: { pequena?: boolean; quantidade?: number }) {
  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center gap-1 border-2 border-[#000001] bg-marca text-[#000001] ${
        pequena ? "h-32 w-24" : "h-32 w-[5.5rem] md:h-40 md:w-[6.25rem]"
      }`}
    >
      <span className="font-impacto text-2xl uppercase leading-none">P/A</span>
      {quantidade && quantidade > 1 ? <span className="rotulo text-[9px] font-bold">{quantidade} cartas</span> : null}
    </div>
  );
}
