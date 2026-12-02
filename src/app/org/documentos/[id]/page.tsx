import Link from "next/link";
import { notFound } from "next/navigation";
import { AcoesDoDocumento } from "@/components/documentos/AcoesDoDocumento";
import { DocumentoEditor } from "@/components/documentos/DocumentoEditor";
import { carregarDocumento, contextoDe, ehFavorito, registrarAcesso } from "@/lib/documentos/servidor";
import { sessaoDeDocumentos, UUID } from "@/lib/documentos/pagina";
import { caminhoDaPasta } from "@/lib/documentos/tipos";

export default async function DocumentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { quem } = await sessaoDeDocumentos(`/org/documentos/${id}`);
  if (!UUID.test(id)) notFound();
  const [doc, c, favorito] = await Promise.all([carregarDocumento(id, quem), contextoDe(quem), ehFavorito(id, quem.contaId)]);
  // Inexistente, excluído ou em pasta restrita: mesma resposta.
  if (!doc) notFound();
  await registrarAcesso(id, quem.contaId);
  const caminho = caminhoDaPasta(c.pastas, doc.pastaId);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Caminho" className="rotulo flex min-w-0 flex-wrap items-center gap-x-2 text-suave print:hidden">
          <Link href="/org/documentos" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Documentos
          </Link>
          {caminho.map((p) => (
            <span key={p.id} className="flex items-center gap-2">
              <span aria-hidden="true">/</span>
              <Link href={`/org/documentos/pasta/${p.id}`} className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
                {p.nome}
              </Link>
            </span>
          ))}
          {doc.reuniaoId && (
            <span className="flex items-center gap-2">
              <span aria-hidden="true">·</span>
              <Link href={`/org/reunioes/${doc.reuniaoId}`} className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
                Ver a reunião
              </Link>
            </span>
          )}
        </nav>
        <AcoesDoDocumento id={id} favorito={favorito} />
      </header>
      <DocumentoEditor key={id} id={id} tituloInicial={doc.titulo} somenteLeitura={doc.somenteLeitura} />
    </div>
  );
}
