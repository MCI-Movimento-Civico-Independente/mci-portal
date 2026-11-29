import { redirect } from "next/navigation";
import { ComiteMembros } from "@/components/membros/ComiteMembros";
import { getSessao } from "@/lib/auth/sessao";
import { listarMembros } from "@/lib/comites/membros";
import { comitesBasicos } from "@/lib/organizacao";

export const metadata = { title: "Membros · MCi" };

export default async function MembrosPage({ searchParams }: { searchParams: Promise<{ comite?: string }> }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/membros");
  if (!sessao.podeOrg) redirect("/comunidade");

  const { comite } = await searchParams;
  const [comites, membros] = await Promise.all([comitesBasicos(), listarMembros()]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <p className="rotulo-barras text-suave">Por comitê</p>
        <h1 className="mt-1 font-titulo text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">Membros</h1>
        <p className="mt-2 text-sm text-suave">
          Quem está em cada comitê. Convidar um comitê para uma reunião chama todos daqui. A coordenação e os admins mexem nas listas.
        </p>
      </div>
      {comites.map((c) => (
        <ComiteMembros
          key={c.slug}
          slug={c.slug}
          nome={c.nome}
          membros={membros.filter((m) => m.comite === c.slug)}
          podeGerir={sessao.souAdmin || membros.some((m) => m.comite === c.slug && m.id === sessao.conta.id && m.papel === "coordenador")}
          souAdmin={sessao.souAdmin}
          aberto={comite ? c.slug === comite : comites.length === 1}
        />
      ))}
    </div>
  );
}
