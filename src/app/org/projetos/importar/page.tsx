import Link from "next/link";
import { redirect } from "next/navigation";
import { ImportarProjeto } from "@/components/projetos/ImportarProjeto";
import { getSessao } from "@/lib/auth/sessao";
import { instrucoesParaIA } from "@/lib/importacao/instrucoes";
import { catalogos, estruturaDoProjeto } from "@/lib/importacao/servidor";
import { projetosBasicos } from "@/lib/organizacao";

export const metadata = { title: "Importar projeto · MCI" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ImportarPage({ searchParams }: { searchParams: Promise<{ projeto?: string }> }) {
  const { projeto } = await searchParams;
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/projetos/importar");
  if (!sessao.podeOrg) redirect("/comunidade");

  const [cat, projetos, atual] = await Promise.all([
    catalogos(),
    projetosBasicos(),
    projeto && UUID.test(projeto) ? estruturaDoProjeto(projeto) : Promise.resolve(null),
  ]);
  const nomeDoComite = new Map(cat.comites.map((c) => [c.slug, c.nome]));

  return (
    <div className="flex max-w-3xl flex-col gap-5 md:gap-6">
      <header>
        <p className="rotulo flex flex-wrap items-center gap-x-2 text-suave">
          <Link href="/org/projetos" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Projetos
          </Link>
          <span aria-hidden="true">/</span>
          <span>Importar</span>
        </p>
        <h1 className="font-titulo text-2xl font-black uppercase leading-none tracking-tight md:text-4xl">Importar projeto</h1>
        <p className="mt-2 text-sm text-suave md:text-base">
          Planeje com um assistente de IA e crie os grupos, as tarefas e as subtarefas de uma vez.
        </p>
      </header>
      <ImportarProjeto
        destino={atual?.id ?? null}
        projetos={projetos
          .filter((p) => p.status === "ativo")
          .map((p) => ({ id: p.id, rotulo: `${p.nome} · ${nomeDoComite.get(p.comite_slug) ?? p.comite_slug}` }))}
        instrucoes={instrucoesParaIA(cat, atual)}
        comites={cat.comites}
        pessoas={cat.pessoas.map((p) => ({ id: p.id, nome: p.nome }))}
      />
    </div>
  );
}
