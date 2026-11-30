import { caminhoDaSeta } from "@/lib/cronograma";

export type Seta = {
  chave: string;
  de: { x: number; y: number };
  para: { x: number; y: number };
  /** Presente quando a dependente começa antes de a outra terminar. */
  aviso: string | null;
};

/** Dependências: da entrega de uma tarefa ao começo da que depende dela. */
export function Setas({ setas, largura, altura, alturaDaLinha }: { setas: Seta[]; largura: number; altura: number; alturaDaLinha: number }) {
  return (
    <svg aria-hidden={setas.some((s) => s.aviso) ? undefined : true} className="pointer-events-none absolute left-0 top-0 z-[5]" width={largura} height={altura}>
      {setas.map((s) => {
        const d = caminhoDaSeta(s.de, s.para, alturaDaLinha);
        const cor = s.aviso ? "var(--marca-texto)" : "var(--suave)";
        return (
          <g key={s.chave} data-seta={s.aviso ? "conflito" : "ok"}>
            <path d={d} fill="none" stroke={cor} strokeWidth={s.aviso ? 2 : 1.25} />
            <path d={`M${s.para.x - 6} ${s.para.y - 4}L${s.para.x} ${s.para.y}L${s.para.x - 6} ${s.para.y + 4}Z`} fill={cor} />
            {s.aviso && (
              // Faixa invisível e larga, para o aviso aparecer sem precisar acertar a linha.
              <path d={d} fill="none" stroke="transparent" strokeWidth={12} style={{ pointerEvents: "stroke" }}>
                <title>{s.aviso}</title>
              </path>
            )}
          </g>
        );
      })}
    </svg>
  );
}
