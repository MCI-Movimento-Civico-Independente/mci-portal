import Link from "next/link";
import { redirect } from "next/navigation";
import { IconeDeBusca } from "@/components/busca/icones";
import { buscaGlobal } from "@/lib/busca/servidor";
import { ehTipoDeBusca, hrefDeVerTodos, TIPOS_DE_BUSCA } from "@/lib/busca/tipos";
import { getSessao } from "@/lib/auth/sessao";

export const metadata = { title: "Busca · MCi" };

/** "Ver todos" da busca global: todos os resultados, de um tipo ou de todos. */
export default async function BuscaPage({ searchParams }: { searchParams: Promise<{ q?: string; tipo?: string }> }) {
  const { q = "", tipo } = await searchParams;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=${encodeURIComponent(`/org/busca?q=${q}`)}`);
  if (!sessao.podeOrg) redirect("/comunidade");

  const termo = q.trim().slice(0, 100);
  const so = ehTipoDeBusca(tipo) ? tipo : undefined;
  const grupos = termo ? await buscaGlobal(termo, { contaId: sessao.conta.id, souAdmin: sessao.souAdmin, podeOrg: sessao.podeOrg }, so ? 50 : 10, so ? [so] : undefined) : [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header>
        <h1 className="font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Busca</h1>
        <form action="/org/busca" className="mt-4 flex gap-2">
          <label className="sr-only" htmlFor="q">Buscar</label>
          <input id="q" name="q" defaultValue={termo} maxLength={100} placeholder="Tarefa, projeto, página, documento, pessoa ou comitê" className="min-h-11 min-w-0 flex-1 border-2 border-borda-forte bg-superficie px-3 text-sm focus-visible:border-texto" />
          {so && <input type="hidden" name="tipo" value={so} />}
          <button type="submit" className="min-h-11 border-2 border-inverso bg-inverso px-5 text-sm font-bold text-sobre-inverso hover:border-marca-texto hover:bg-marca-texto">
            Buscar
          </button>
        </form>
        {so && (
          <p className="mt-2 text-sm text-suave">
            Só em {TIPOS_DE_BUSCA.find((t) => t.tipo === so)!.titulo.toLowerCase()}.{" "}
            <Link href={`/org/busca?${new URLSearchParams({ q: termo }).toString()}`} className="font-bold text-marca-texto underline">
              Buscar em tudo
            </Link>
          </p>
        )}
      </header>

      {!termo ? (
        <p className="text-sm text-suave">Digite algo para buscar. Dica: Ctrl+K abre a busca rápida em qualquer tela.</p>
      ) : grupos.length === 0 ? (
        <p className="text-sm">Nada encontrado para “{termo}”. Confira a escrita ou tente uma palavra só.</p>
      ) : (
        grupos.map((g) => (
          <section key={g.tipo} aria-labelledby={`g-${g.tipo}`}>
            <h2 id={`g-${g.tipo}`} className="rotulo mb-1 font-bold">{g.titulo}</h2>
            <ul className="border-t border-borda">
              {g.itens.map((i) => (
                <li key={`${i.tipo}-${i.id}`} className="border-b border-borda">
                  <Link href={i.href} className="flex min-h-11 items-center gap-3 py-2 hover:text-marca-texto">
                    <IconeDeBusca tipo={i.tipo} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{i.titulo}</span>
                      {i.detalhe && <span className="rotulo block truncate text-[10px] text-suave">{i.detalhe}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {g.mais && !so && (
              <Link href={hrefDeVerTodos(termo, g.tipo)} className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-marca-texto underline">
                Ver todos em {g.titulo.toLowerCase()}
              </Link>
            )}
          </section>
        ))
      )}
    </div>
  );
}
