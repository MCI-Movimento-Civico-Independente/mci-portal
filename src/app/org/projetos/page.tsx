import { exigirOrgNaPagina } from "@/lib/auth/exigir";
import Link from "next/link";
import { TbFileImport } from "react-icons/tb";
import { CartaoComite } from "@/components/org/CartaoComite";
import { CartaoProjeto } from "@/components/projetos/CartaoProjeto";
import { ANCORA_PROJETOS } from "@/components/projetos/ancora";
import { BotaoNovoProjeto } from "@/components/projetos/BotaoNovoProjeto";
import { SecaoDeProjetos } from "@/components/projetos/SecaoDeProjetos";
import { Botao } from "@/components/ui/Botao";
import { comitesComResumo, projetosComResumo } from "@/lib/organizacao";
import { restritosDe } from "@/lib/projetos/acesso";

export const metadata = { title: "Projetos · MCI" };

export default async function ProjetosPage({ searchParams }: { searchParams: Promise<{ comite?: string }> }) {
  await exigirOrgNaPagina("/org/projetos");
  const { comite: comiteParam } = await searchParams;
  const [comites, todos, restritos] = await Promise.all([comitesComResumo(), projetosComResumo(), restritosDe()]);
  const selecionado = comites.find((c) => c.slug === comiteParam);
  const nomeDo = new Map(comites.map((c) => [c.slug, c.nome]));

  // Ativos primeiro; dentro de cada grupo, por nome (a consulta já vem ordenada).
  const projetos = todos
    .filter((p) => !selecionado || p.comite_slug === selecionado.slug)
    .sort((a, b) => Number(a.status === "arquivado") - Number(b.status === "arquivado"));
  const ativos = projetos.filter((p) => p.status === "ativo").length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="rotulo-barras text-suave">Por comitê</p>
          <h1 className="mt-1 font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Projetos</h1>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 md:w-auto md:justify-end">
          <p className="rotulo text-suave">
            {todos.filter((p) => p.status === "ativo").length} ativos · {todos.length} no total
          </p>
          <Botao href="/org/projetos/importar" variante="secundario">
            <TbFileImport size={17} aria-hidden="true" />
            Importar projeto
          </Botao>
          <BotaoNovoProjeto comites={comites} comiteFixo={selecionado?.slug} />
        </div>
      </div>

      <section aria-label="Comitês">
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {comites.map((c, i) => (
            <li key={c.slug}>
              <CartaoComite
                comite={c}
                indice={i}
                href={selecionado?.slug === c.slug ? "/org/projetos" : `/org/projetos?comite=${c.slug}#${ANCORA_PROJETOS}`}
                selecionado={selecionado?.slug === c.slug}
              />
            </li>
          ))}
        </ul>
      </section>

      <SecaoDeProjetos comite={selecionado?.slug} rotuladaPor="titulo-lista">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-borda pb-3">
          <h2 id="titulo-lista" className="font-titulo text-xl font-extrabold uppercase tracking-tight">
            {selecionado ? selecionado.nome : "Todos os projetos"}
            <span className="rotulo ml-3 font-normal text-suave">
              {ativos} {ativos === 1 ? "ativo" : "ativos"}
            </span>
          </h2>
          {selecionado && (
            <div className="flex flex-wrap items-center gap-x-5">
              <Link
                href={`/org/tarefas?quem=todas&comite=${selecionado.slug}`}
                className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto"
              >
                Tarefas do comitê
              </Link>
              <Link href={`/org/membros?comite=${selecionado.slug}`} className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto">
                Membros
              </Link>
              <Link href="/org/projetos" className="rotulo inline-flex min-h-11 items-center text-marca-texto underline hover:text-texto">
                Ver todos
              </Link>
            </div>
          )}
        </div>

        {projetos.length === 0 ? (
          <p className="text-[15px] text-suave">Nenhum projeto por aqui ainda. Crie o primeiro em “Novo projeto”.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projetos.map((p) => (
              <li key={p.id}>
                <CartaoProjeto
                  projeto={p}
                  nomeComite={nomeDo.get(p.comite_slug) ?? p.comite_slug}
                  restritoA={restritos.has(p.id) ? (nomeDo.get(restritos.get(p.id)!) ?? restritos.get(p.id)) : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </SecaoDeProjetos>

    </div>
  );
}
