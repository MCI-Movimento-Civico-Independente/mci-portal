import Link from "next/link";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { TbFolder, TbLock } from "react-icons/tb";
import { porPosicao, type Pasta } from "@/lib/documentos/tipos";

/** Cartões das pastas de dentro de `pastaId` (nulo: raiz). */
export function SubpastasEDocumentos({ pastaId, pastas }: { pastaId: string | null; pastas: Pasta[] }) {
  const filhas = pastas.filter((p) => p.pai_id === pastaId).sort(porPosicao);
  if (!filhas.length) return <EstadoVazio titulo="Nenhuma pasta aqui." compacto>Pastas organizam os documentos. Crie uma no menu da pasta, na árvore ao lado.</EstadoVazio>;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {filhas.map((p) => (
        <li key={p.id}>
          <Link href={`/org/documentos/pasta/${p.id}`} className="flex min-h-11 items-center gap-3 border-2 border-borda-forte px-3 hover:border-texto">
            <TbFolder size={18} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.nome}</span>
            {p.comite_slug && <TbLock size={14} aria-label="Pasta restrita a um comitê" className="shrink-0 text-suave" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
