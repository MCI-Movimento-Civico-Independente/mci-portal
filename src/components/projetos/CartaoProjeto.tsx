import Link from "next/link";
import { TbArrowUpRight, TbLock } from "react-icons/tb";
import type { ProjetoResumo } from "@/lib/organizacao";
import { fraseDoProgresso } from "@/lib/progresso";

/** Cartão de projeto: nome, comitê, progresso das tarefas. */
export function CartaoProjeto({ projeto, nomeComite, restritoA }: { projeto: ProjetoResumo; nomeComite: string; restritoA?: string }) {
  const { id, nome, descricao, status, tarefasAbertas, tarefasTotal, progresso } = projeto;
  const { pct } = progresso;
  const arquivado = status === "arquivado";

  return (
    <Link
      href={`/org/projetos/${id}`}
      className={`group relative flex min-h-[170px] flex-col justify-between gap-4 border-2 bg-superficie p-5 hover:-translate-y-0.5 hover:border-texto ${
        arquivado ? "border-borda opacity-70" : "border-borda-forte"
      }`}
    >
      <TbArrowUpRight size={18} aria-hidden="true" className="absolute right-3.5 top-3.5 text-suave group-hover:text-marca-texto" />
      <div className="flex flex-col gap-2 pr-6">
        <p className="rotulo flex items-center gap-1.5 text-suave">
          {nomeComite}
          {restritoA && <TbLock size={12} aria-label={`Visível só para ${restritoA}, a coordenação e admins`} />}
        </p>
        <h3 className="text-lg font-semibold leading-snug">{nome}</h3>
        {descricao && <p className="line-clamp-2 text-sm text-suave">{descricao}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3" title={fraseDoProgresso(progresso)}>
          <div
            role="progressbar"
            aria-label={`Progresso de ${nome}`}
            aria-valuenow={pct}
            aria-valuetext={`${pct}%. ${fraseDoProgresso(progresso)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 flex-1 bg-sutil"
          >
            <div className="h-full bg-ouro" style={{ width: `${pct}%` }} />
          </div>
          <span className="rotulo font-bold">{pct}%</span>
        </div>
        <p className="rotulo flex items-center justify-between text-suave">
          <span>
            {tarefasAbertas} em aberto · {tarefasTotal} no total
          </span>
          {arquivado && <span className="border-2 border-borda-forte px-1.5 py-0.5 font-bold">Arquivado</span>}
        </p>
      </div>
    </Link>
  );
}
