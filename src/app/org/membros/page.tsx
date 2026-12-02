import { redirect } from "next/navigation";
import { ComiteMembros } from "@/components/membros/ComiteMembros";
import { PedidosPendentes } from "@/components/membros/PedidosPendentes";
import { getSessao } from "@/lib/auth/sessao";
import { listarMembros } from "@/lib/comites/membros";
import { listarPedidos } from "@/lib/comites/pedidos";
import { comitesBasicos } from "@/lib/organizacao";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Membros · MCi" };

export default async function MembrosPage({ searchParams }: { searchParams: Promise<{ comite?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/membros");
  if (!sessao.podeOrg) redirect("/comunidade");

  const { comite } = await searchParams;
  const [comites, membros] = await Promise.all([comitesBasicos(), listarMembros()]);
  // Sem a coluna "ativo" (migração do bot), o interruptor não aparece.
  const ativos = await createAdminClient().from("comites_org").select("slug, ativo");
  const aceitando = new Map(ativos.error ? [] : (ativos.data ?? []).map((c) => [c.slug as string, c.ativo !== false]));
  const gere = membros.filter((m) => m.id === sessao.conta.id && m.papel === "coordenador").map((m) => m.comite);
  // Se a leitura dos pedidos falhar, a página de membros continua funcionando.
  const pedidos = await listarPedidos({ contaId: sessao.conta.id, souAdmin: sessao.souAdmin }, gere).catch((erro) => {
    console.error("Falha ao ler os pedidos de comitê:", erro);
    return [];
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <p className="rotulo-barras text-suave">Por comitê</p>
        <h1 className="mt-1 font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Membros</h1>
        <p className="mt-2 text-sm text-suave">
          Quem está em cada comitê. Convidar um comitê para uma reunião chama todos daqui. A coordenação e os admins mexem nas listas.
        </p>
      </div>
      <PedidosPendentes pedidos={pedidos} nomesDosComites={Object.fromEntries(comites.map((c) => [c.slug, c.nome]))} />
      {comites.map((c) => (
        <ComiteMembros
          key={c.slug}
          slug={c.slug}
          nome={c.nome}
          membros={membros.filter((m) => m.comite === c.slug)}
          podeGerir={sessao.souAdmin || membros.some((m) => m.comite === c.slug && m.id === sessao.conta.id && m.papel === "coordenador")}
          souAdmin={sessao.souAdmin}
          aceitando={aceitando.get(c.slug) ?? null}
          aberto={comite ? c.slug === comite : comites.length === 1}
        />
      ))}
    </div>
  );
}
