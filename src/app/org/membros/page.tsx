import { redirect } from "next/navigation";
import { CabecalhoMembros } from "@/components/membros/CabecalhoMembros";
import { QuadroDosComites, type ComiteDoQuadro } from "@/components/membros/QuadroDosComites";
import { getSessao } from "@/lib/auth/sessao";
import { pessoasDaLista, vinculos as lerVinculos } from "@/lib/comites/membros";
import { listarPedidos } from "@/lib/comites/pedidos";
import { comitesBasicos } from "@/lib/organizacao";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Membros · MCi" };

/** Nome, descrição e se aceita pedidos de cada comitê; as colunas do bot podem ainda não existir. */
async function detalhesDosComites() {
  const db = createAdminClient();
  for (const colunas of ["slug, descricao, ativo", "slug, ativo", "slug, descricao", "slug"]) {
    const r = await db.from("comites_org").select(colunas);
    if (!r.error) return new Map(((r.data ?? []) as unknown as Record<string, unknown>[]).map((c) => [c.slug as string, c]));
    if (r.error.code !== "42703") break;
  }
  return new Map<string, Record<string, unknown>>();
}

export default async function MembrosPage({ searchParams }: { searchParams: Promise<{ comite?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/membros");
  if (!sessao.podeOrg) redirect("/comunidade");

  const { comite } = await searchParams;
  const [basicos, vinculos, detalhes] = await Promise.all([comitesBasicos(), lerVinculos(), detalhesDosComites()]);
  const pessoas = await pessoasDaLista(vinculos);
  const gere = vinculos.filter((v) => v.contaId === sessao.conta.id && v.papel === "coordenador").map((v) => v.comite);
  // Se a leitura dos pedidos falhar, a página de membros continua funcionando.
  const pedidos = await listarPedidos({ contaId: sessao.conta.id, souAdmin: sessao.souAdmin }, gere).catch((erro) => {
    console.error("Falha ao ler os pedidos de comitê:", erro);
    return [];
  });
  const pendentes: Record<string, number> = {};
  for (const p of pedidos) if (p.status === "pendente") pendentes[p.comite] = (pendentes[p.comite] ?? 0) + 1;

  const comites: ComiteDoQuadro[] = basicos.map((c) => {
    const d = detalhes.get(c.slug);
    return {
      slug: c.slug,
      nome: c.nome,
      descricao: (d?.descricao as string | null | undefined)?.trim() || null,
      aceitando: d && "ativo" in d ? d.ativo !== false : null,
    };
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <CabecalhoMembros ativa="comites" pendentes={Object.values(pendentes).reduce((a, b) => a + b, 0)} />
      <QuadroDosComites comites={comites} vinculos={vinculos} pessoas={pessoas} pendentesPorComite={pendentes} euId={sessao.conta.id} souAdmin={sessao.souAdmin} inicial={comite ?? (comites.length === 1 ? comites[0].slug : null)} />
    </div>
  );
}
