import Link from "next/link";
import { redirect } from "next/navigation";
import { ListaDeNotificacoes } from "@/components/org/ListaDeNotificacoes";
import { PreferenciasDeNotificacao } from "@/components/org/PreferenciasDeNotificacao";
import { getSessao } from "@/lib/auth/sessao";
import { preferenciasDe } from "@/lib/notificacoes/servidor";
import { ehTipo } from "@/lib/notificacoes/tipos";

export const metadata = { title: "Notificações · MCi" };

export default async function NotificacoesPage({ searchParams }: { searchParams: Promise<{ aba?: string; tipo?: string }> }) {
  const { aba, tipo } = await searchParams;
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org/notificacoes");
  if (!sessao.podeOrg) redirect("/comunidade");
  const preferencias = aba === "preferencias";

  const link = (href: string, ativa: boolean, rotulo: string) => (
    <Link
      href={href}
      aria-current={ativa ? "page" : undefined}
      className="flex min-h-11 items-center border-b-[3px] border-transparent px-3 text-sm text-suave hover:text-texto aria-[current]:border-texto aria-[current]:font-bold aria-[current]:text-texto"
    >
      {rotulo}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-titulo text-3xl font-black uppercase tracking-tight md:text-4xl">Notificações</h1>
      <nav aria-label="Seções" className="flex border-b border-borda">
        {link("/org/notificacoes", !preferencias, "Todas")}
        {link("/org/notificacoes?aba=preferencias", preferencias, "Preferências")}
      </nav>
      {preferencias ? (
        <PreferenciasDeNotificacao iniciais={await preferenciasDe(sessao.conta.id)} />
      ) : (
        <ListaDeNotificacoes tipo={ehTipo(tipo) ? tipo : null} />
      )}
    </div>
  );
}
