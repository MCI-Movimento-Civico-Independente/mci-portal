import { BuscaDocumentos } from "@/components/documentos/BuscaDocumentos";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { LinhaDeDocumento } from "@/components/documentos/LinhaDeDocumento";
import { NovoDocumento } from "@/components/documentos/NovoDocumento";
import { SubpastasEDocumentos } from "@/components/documentos/SubpastasEDocumentos";
import { contextoDe, documentosDaPasta, favoritos, recentes } from "@/lib/documentos/servidor";
import { destinosDe, sessaoDeDocumentos } from "@/lib/documentos/pagina";
import { caminhoDaPasta, podeVerPasta, type DocResumo } from "@/lib/documentos/tipos";

export default async function DocumentosPage() {
  const { quem } = await sessaoDeDocumentos("/org/documentos");
  const [c, recentesDaPessoa, favs, naRaiz] = await Promise.all([contextoDe(quem), recentes(quem), favoritos(quem), documentosDaPasta(null, quem)]);
  const pastas = c.pastas.filter((p) => podeVerPasta(c.pastas, p.id, c.acesso));
  const destinos = destinosDe(pastas);
  const idsFavoritos = new Set(favs.map((d) => d.id));
  const agora = new Date().getTime();
  const lugar = (d: DocResumo) => ["Documentos", ...caminhoDaPasta(c.pastas, d.pasta_id).map((p) => p.nome)].join(" / ");
  const lista = (docs: DocResumo[], comLugar: boolean) => (
    <ul className="border-t border-borda">
      {docs.map((d) => (
        <LinhaDeDocumento
          key={d.id}
          id={d.id}
          titulo={d.titulo}
          atualizadoEm={d.atualizado_em}
          favorito={idsFavoritos.has(d.id)}
          pastaId={d.pasta_id}
          destinos={destinos}
          rotuloDoLugar={comLugar ? lugar(d) : undefined}
          agora={agora}
        />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Documentos</h1>
          <p className="mt-2 max-w-prose text-sm text-suave">Atas, estatuto, guias e manuais da organização, fora dos projetos.</p>
        </div>
        <NovoDocumento pastaId={null} />
      </header>

      <BuscaDocumentos />

      <section aria-labelledby="recentes">
        <h2 id="recentes" className="rotulo mb-2 font-bold">Recentes</h2>
        {recentesDaPessoa.length ? lista(recentesDaPessoa, true) : <EstadoVazio titulo="Nada aberto por você ainda." compacto>Os documentos que você abrir ou editar aparecem aqui.</EstadoVazio>}
      </section>

      <section aria-labelledby="favoritos">
        <h2 id="favoritos" className="rotulo mb-2 font-bold">Favoritos</h2>
        {favs.length ? lista(favs, true) : <EstadoVazio titulo="Nenhum favorito." compacto>Marque a estrela de um documento para achá-lo rápido.</EstadoVazio>}
      </section>

      <section aria-labelledby="pastas">
        <h2 id="pastas" className="rotulo mb-2 font-bold">Pastas</h2>
        <SubpastasEDocumentos pastaId={null} pastas={pastas} />
        {naRaiz.length > 0 && <div className="mt-4">{lista(naRaiz, false)}</div>}
      </section>
    </div>
  );
}
