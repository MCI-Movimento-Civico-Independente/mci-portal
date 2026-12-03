import Link from "next/link";

const base = "rotulo inline-flex min-h-11 items-center gap-2 border-2 border-inverso px-4 text-[11px] font-bold";

/** Título da área e a troca entre as duas telas: Comitês e Solicitações. */
export function CabecalhoMembros({ ativa, pendentes }: { ativa: "comites" | "solicitacoes"; pendentes: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Membros</h1>
      <nav aria-label="Telas de membros" className="flex gap-2">
        <Link href="/org/membros" aria-current={ativa === "comites" ? "page" : undefined} className={`${base} ${ativa === "comites" ? "bg-inverso text-sobre-inverso" : "hover:bg-inverso hover:text-sobre-inverso"}`}>
          Comitês
        </Link>
        <Link
          href="/org/membros/solicitacoes"
          aria-current={ativa === "solicitacoes" ? "page" : undefined}
          className={`${base} ${ativa === "solicitacoes" ? "bg-inverso text-sobre-inverso" : "hover:bg-inverso hover:text-sobre-inverso"}`}
        >
          Solicitações
          {pendentes > 0 && <span className="min-w-5 bg-marca px-1 text-center font-mono text-[10px] leading-5 text-sobre-marca">{pendentes}</span>}
        </Link>
      </nav>
    </div>
  );
}
