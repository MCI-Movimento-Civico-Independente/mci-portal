import type { ReactNode } from "react";
import { ArvoreDePastas } from "@/components/documentos/ArvoreDePastas";
import { contextoDe, documentosVisiveis } from "@/lib/documentos/servidor";
import { pastasVisiveis } from "@/lib/documentos/acesso";
import { sessaoDeDocumentos } from "@/lib/documentos/pagina";
import { comitesBasicos } from "@/lib/organizacao";

/** Coluna de pastas à esquerda (some na impressão); o resto da tela vem de baixo. */
export default async function DocumentosLayout({ children }: { children: ReactNode }) {
  const { quem } = await sessaoDeDocumentos("/org/documentos");
  const [c, comites, docs] = await Promise.all([contextoDe(quem), comitesBasicos(), documentosVisiveis(quem)]);
  const pastas = pastasVisiveis(c.pastas, c.acesso).map(({ id, nome, pai_id, posicao, comite_slug }) => ({ id, nome, pai_id, posicao, comite_slug }));
  return (
    <div className="flex flex-col gap-4 md:flex-row md:gap-8 print:block">
      <ArvoreDePastas pastas={pastas} comites={comites} docs={docs} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
