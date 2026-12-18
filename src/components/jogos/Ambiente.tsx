import type { ReactNode } from "react";

// O ambiente dos jogos: a sala (assoalho, tapete, luz) e a mesa de madeira com feltro.
// É a exceção visual da marca: textura, luz e sombra moram aqui, e só aqui.
// Tudo é desenhado com CSS e SVG gerado (ruído), sem imagens para baixar.

const svg = (conteudo: string, w: number, h: number) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${conteudo}</svg>`)}")`;

/** Veios de madeira: ruído esticado na horizontal, em marrom escuro e transparente. */
const VEIOS = svg(
  `<filter id='v'><feTurbulence type='fractalNoise' baseFrequency='0.006 0.11' numOctaves='4' seed='11'/><feColorMatrix values='0 0 0 0 0.16  0 0 0 0 0.08  0 0 0 0 0.03  1.25 0 0 0 -0.45'/></filter><rect width='100%' height='100%' filter='url(#v)'/>`,
  700,
  420,
);
/** Grão fino (feltro e tapete). */
const GRAO = svg(
  `<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' seed='3'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 0.62'/></filter><rect width='100%' height='100%' filter='url(#g)'/>`,
  220,
  220,
);

const MADEIRA_CLARA = `${VEIOS}, linear-gradient(180deg, #9a6136, #7d4a26)`;
const MADEIRA_LATERAL = `${VEIOS}, linear-gradient(180deg, #5b3318, #3d210e)`;

// Versão leve (celular): sem ruído gerado nem desfoque. A placa de vídeo do celular não dá conta
// de textura SVG com filtro, em tela grande e em 3D, e a mesa ficava pela metade.
const MADEIRA_CLARA_LEVE = "linear-gradient(180deg, #9a6136, #7d4a26)";
const MADEIRA_LATERAL_LEVE = "linear-gradient(180deg, #5b3318, #3d210e)";

/** Cor do feltro de cada mesa (Plenário verde, Emenda Jabuti azul, Stop roxo). */
export const FELTROS = {
  verde: "radial-gradient(ellipse at 50% 42%, #2f7a52 0%, #1d5a3b 55%, #123d27 100%)",
  azul: "radial-gradient(ellipse at 50% 42%, #2f5f8f 0%, #1d416a 55%, #11273f 100%)",
  roxo: "radial-gradient(ellipse at 50% 42%, #5d3f86 0%, #43295f 55%, #2a1840 100%)",
};

export const OCTOGONO = "polygon(29% 0, 71% 0, 100% 29%, 100% 71%, 71% 100%, 29% 100%, 0 71%, 0 29%)";

/** A sala: assoalho de tábuas, um tapete sob a mesa e uma luz quente sobre ela. Ocupa a tela toda. */
export function SalaDeJogos({ leve = false }: { leve?: boolean }) {
  const grao = leve ? "" : `${GRAO}, `;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#1a0f09]" aria-hidden="true">
      {/* Assoalho */}
      <div
        className="absolute inset-0 opacity-90"
        style={{
          backgroundImage: leve
            ? "repeating-linear-gradient(90deg, transparent 0 158px, rgba(0,0,0,.55) 158px 160px), linear-gradient(180deg, #4a2b17, #2c190c)"
            : `repeating-linear-gradient(90deg, transparent 0 158px, rgba(0,0,0,.55) 158px 160px), ${VEIOS}, linear-gradient(180deg, #4a2b17, #2c190c)`,
          backgroundSize: leve ? "auto, auto" : "auto, 700px 420px, auto",
        }}
      />
      {/* Tapete */}
      <div className="absolute left-1/2 top-[54%] h-[82%] w-[88%] -translate-x-1/2 -translate-y-1/2 p-[1.4%]" style={{ background: "#3d0f0b", boxShadow: "0 30px 80px rgba(0,0,0,.6)" }}>
        <div className="size-full p-[1.2%]" style={{ background: `${grao}repeating-linear-gradient(45deg, rgba(200,150,60,.55) 0 3px, transparent 3px 14px), repeating-linear-gradient(-45deg, rgba(200,150,60,.55) 0 3px, transparent 3px 14px), #5a160f` }}>
          <div className="size-full border-[6px] border-[#2a0a07] p-[2%]" style={{ background: `${grao}#7c2116` }}>
            <div className="size-full border-2 border-[#b8862e]/50" style={{ background: `${grao}radial-gradient(ellipse at center, #8e2a1b, #5f170f 75%)` }} />
          </div>
        </div>
      </div>
      {/* Luz do lustre sobre a mesa e sombra nos cantos */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 60% 55% at 50% 50%, rgba(255,200,130,.20), transparent 70%), radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,.78) 100%)" }} />
    </div>
  );
}

/**
 * Tampo da mesa: borda de madeira com chanfro, espessura (camadas para baixo) e feltro verde.
 * Os filhos ficam sobre o feltro, no mesmo plano (deitados em perspectiva).
 */
export function TampoDaMesa({ children, rotulo, leve = false, feltro = FELTROS.verde }: { children: ReactNode; rotulo?: string; leve?: boolean; feltro?: string }) {
  return (
    <>
      {/* Sombra no tapete */}
      {!leve && <div className="absolute inset-[2%] bg-black/70 blur-2xl" style={{ clipPath: OCTOGONO, transform: "translateZ(-90px)" }} aria-hidden="true" />}
      {/* Espessura: a lateral da madeira aparece por baixo da borda. No celular, plano e sem 3D: uma faixa deslocada para baixo. */}
      {leve ? (
        <div className="absolute inset-0" style={{ clipPath: OCTOGONO, background: MADEIRA_LATERAL_LEVE, transform: "translateY(14px)" }} aria-hidden="true" />
      ) : (
        [44, 36, 28, 20, 12, 6].map((z) => (
          <div key={z} className="absolute inset-0" style={{ clipPath: OCTOGONO, background: MADEIRA_LATERAL, transform: `translateZ(-${z}px)`, filter: `brightness(${1 - z / 90})` }} aria-hidden="true" />
        ))
      )}
      {/* Borda (corrimão) com chanfro */}
      <div className="absolute inset-0" style={{ clipPath: OCTOGONO, background: leve ? MADEIRA_CLARA_LEVE : MADEIRA_CLARA, backgroundSize: leve ? undefined : "700px 420px, auto" }} aria-hidden="true" />
      <div className="absolute inset-0" style={{ clipPath: OCTOGONO, background: "linear-gradient(160deg, rgba(255,226,180,.35), transparent 35%, transparent 65%, rgba(0,0,0,.35))" }} aria-hidden="true" />
      <div className="absolute inset-[3.2%]" style={{ clipPath: OCTOGONO, background: "linear-gradient(160deg, rgba(0,0,0,.55), rgba(0,0,0,.25))" }} aria-hidden="true" />
      {/* Feltro */}
      <div
        className="absolute inset-[3.8%]"
        style={{
          clipPath: OCTOGONO,
          background: `${leve ? "" : `${GRAO}, `}${feltro}`,
          boxShadow: "inset 0 0 40px rgba(0,0,0,.6)",
        }}
        aria-hidden="true"
      >
        {/* Sombra da borda caindo no feltro */}
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.45), transparent 9%, transparent 92%, rgba(0,0,0,.2))" }} />
        {/* Linha impressa no feltro e o nome do jogo */}
        <div className="absolute inset-[7%] border-2 border-[#e7d9a8]/25" style={{ clipPath: OCTOGONO }} />
        {rotulo && (
          <span className="absolute inset-x-0 bottom-[13%] text-center font-impacto text-[44px] uppercase leading-none tracking-wide text-[#e7d9a8]/15">{rotulo}</span>
        )}
      </div>
      {children}
    </>
  );
}

/** Lugar de um jogador na borda da mesa: plaquinha com a cor dele. */
export function PlacaDoLugar({ cor, children }: { cor: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 whitespace-nowrap border-2 border-[#000001]/60 py-1 pl-1 pr-3 text-[17px] font-bold text-white shadow-[0_6px_10px_rgba(0,0,0,.55)]" style={{ background: cor }}>
      {children}
    </div>
  );
}
