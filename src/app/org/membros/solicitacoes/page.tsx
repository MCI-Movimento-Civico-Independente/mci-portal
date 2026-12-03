import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CabecalhoMembros } from "@/components/membros/CabecalhoMembros";
import { Solicitacoes, type SolicitacaoView } from "@/components/membros/Solicitacoes";
import { getSessao } from "@/lib/auth/sessao";
import { vinculos as lerVinculos } from "@/lib/comites/membros";
import { listarPedidos } from "@/lib/comites/pedidos";
import { quandoRelativo } from "@/lib/comunidade/tipos";
import { comitesBasicos } from "@/lib/organizacao";

export const metadata = { title: "Solicitações · Membros · MCi" };

export default async function SolicitacoesPage({ searchParams }: { searchParams: Promise<{ comite?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/membros/solicitacoes");
  if (!sessao.podeOrg) redirect("/comunidade");
  await connection();

  const { comite } = await searchParams;
  const [comites, vinculos] = await Promise.all([comitesBasicos(), lerVinculos()]);
  const gere = vinculos.filter((v) => v.contaId === sessao.conta.id && v.papel === "coordenador").map((v) => v.comite);
  const pedidos = await listarPedidos({ contaId: sessao.conta.id, souAdmin: sessao.souAdmin }, gere).catch((erro) => {
    console.error("Falha ao ler os pedidos de comitê:", erro);
    return null;
  });
  const agora = new Date().getTime();
  const mesAno = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "short", year: "numeric" }).replace(".", "").replace(" de ", " ") : null;
  const nomes = new Map(comites.map((c) => [c.slug, c.nome]));

  const lista: SolicitacaoView[] = (pedidos ?? []).map((p) => ({
    id: p.id,
    comite: p.comite,
    comiteNome: nomes.get(p.comite) ?? p.comite,
    status: p.status,
    contaId: p.contaId,
    nome: p.nome,
    habilidades: p.habilidades,
    disponibilidade: p.disponibilidade,
    quando: p.criadoEm ? quandoRelativo(p.criadoEm, agora) : null,
    nivel: p.nivel ? `${p.nivel.numero}${p.nivel.nome ? ` · ${p.nivel.nome}` : ""}` : null,
    desde: mesAno(p.desde),
    jaEm: p.jaEm.map((s) => nomes.get(s)?.split(/\s[·-]\s/)[0] ?? s),
  }));

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <CabecalhoMembros ativa="solicitacoes" pendentes={lista.filter((p) => p.status === "pendente").length} />
      {pedidos === null ? (
        <p role="alert" className="border-2 border-marca bg-marca-suave p-4 text-sm font-bold">
          Não deu para carregar as solicitações agora. Atualize a página.
        </p>
      ) : (
        <Solicitacoes lista={lista} comites={comites} inicial={comite && nomes.has(comite) ? comite : null} />
      )}
    </div>
  );
}
