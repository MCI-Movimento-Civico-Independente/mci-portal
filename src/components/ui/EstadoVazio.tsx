import type { ReactNode } from "react";
import { Botao } from "./Botao";

type Acao = { href: string; rotulo: string };

/** Lista sem nada: uma frase que explica e, quando faz sentido, o próximo passo. */
export function EstadoVazio({ titulo, children, acao, outra, compacto = false }: { titulo: string; children?: ReactNode; acao?: Acao; outra?: Acao; compacto?: boolean }) {
  return (
    <div className={`border-2 border-dashed border-borda-forte ${compacto ? "p-3" : "p-4 md:p-5"}`}>
      <p className="text-[15px] font-bold">{titulo}</p>
      {children && <p className="mt-1 max-w-prose text-sm text-suave">{children}</p>}
      {(acao || outra) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {acao && <Botao href={acao.href}>{acao.rotulo}</Botao>}
          {outra && (
            <Botao href={outra.href} variante="secundario">
              {outra.rotulo}
            </Botao>
          )}
        </div>
      )}
    </div>
  );
}
