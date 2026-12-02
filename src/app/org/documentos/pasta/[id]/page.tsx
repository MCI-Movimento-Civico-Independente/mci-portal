import Link from "next/link";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { notFound } from "next/navigation";
import { LinhaDeDocumento } from "@/components/documentos/LinhaDeDocumento";
import { NovoDocumento } from "@/components/documentos/NovoDocumento";
import { SubpastasEDocumentos } from "@/components/documentos/SubpastasEDocumentos";
import { contextoDe, documentosDaPasta, favoritos } from "@/lib/documentos/servidor";
import { destinosDe, sessaoDeDocumentos, UUID } from "@/lib/documentos/pagina";
import { caminhoDaPasta, podeEditarPasta, podeVerPasta } from "@/lib/documentos/tipos";

export default async function PastaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { quem } = await sessaoDeDocumentos(`/org/documentos/pasta/${id}`);
  if (!UUID.test(id)) notFound();
  const [c, docs, favs] = await Promise.all([contextoDe(quem), documentosDaPasta(id, quem), favoritos(quem)]);
  const caminho = caminhoDaPasta(c.pastas, id);
  // Pasta que não existe, foi excluída ou é de um comitê que a pessoa não integra: mesma resposta.
  if (!caminho.length || caminho.at(-1)!.id !== id || !podeVerPasta(c.pastas, id, c.acesso)) notFound();
  const pasta = caminho.at(-1)!;
  const visiveis = c.pastas.filter((p) => podeVerPasta(c.pastas, p.id, c.acesso));
  const destinos = destinosDe(visiveis);
  const idsFavoritos = new Set(favs.map((d) => d.id));
  const agora = new Date().getTime();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <nav aria-label="Caminho" className="rotulo flex flex-wrap items-center gap-x-2 text-suave">
          <Link href="/org/documentos" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Documentos
          </Link>
          {caminho.slice(0, -1).map((p) => (
            <span key={p.id} className="flex items-center gap-2">
              <span aria-hidden="true">/</span>
              <Link href={`/org/documentos/pasta/${p.id}`} className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
                {p.nome}
              </Link>
            </span>
          ))}
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-titulo text-2xl font-black uppercase leading-none tracking-tight md:text-4xl">{pasta.nome}</h1>
          {podeEditarPasta(c.pastas, id, quem) && <NovoDocumento pastaId={id} />}
        </div>
        {pasta.edicao_admin && <p className="rotulo mt-2 text-suave">Só admins editam esta pasta; todos podem ler e duplicar.</p>}
        {pasta.comite_slug && <p className="rotulo mt-2 text-suave">Restrita a um comitê: só os membros dele e admins veem.</p>}
      </header>
      <section aria-labelledby="subpastas">
        <h2 id="subpastas" className="rotulo mb-2 font-bold">Pastas</h2>
        <SubpastasEDocumentos pastaId={id} pastas={visiveis} />
      </section>
      <section aria-labelledby="docs">
        <h2 id="docs" className="rotulo mb-2 font-bold">Documentos</h2>
        {docs.length ? (
          <ul className="border-t border-borda">
            {docs.map((d) => (
              <LinhaDeDocumento key={d.id} id={d.id} titulo={d.titulo} atualizadoEm={d.atualizado_em} favorito={idsFavoritos.has(d.id)} pastaId={d.pasta_id} destinos={destinos} agora={agora} />
            ))}
          </ul>
        ) : (
          <EstadoVazio titulo="Esta pasta ainda não tem documentos." compacto>Use “Novo documento” no topo para criar o primeiro aqui.</EstadoVazio>
        )}
      </section>
    </div>
  );
}
