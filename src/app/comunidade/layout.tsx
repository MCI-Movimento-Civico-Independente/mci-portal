import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BarraDeBaixo, MenuDoTopo } from "@/components/comunidade/Navegacao";
import { MenuAvatar } from "@/components/MenuAvatar";
import { Logo } from "@/components/ui/Logo";
import { Sininho } from "@/components/org/Sininho";
import { FotosDeAvatar } from "@/components/ui/Avatar";
import { getSessao } from "@/lib/auth/sessao";
import { fotoDaConta } from "@/lib/avatares-servidor";

export default function ComunidadeLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <CascaComunidade>{children}</CascaComunidade>
    </Suspense>
  );
}

async function CascaComunidade({ children }: { children: ReactNode }) {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade");

  const foto = (await fotoDaConta(sessao.conta.id)).url;

  return (
    <FotosDeAvatar value={foto ? { [sessao.conta.id]: foto } : {}}>
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 bg-bloco text-sobre-bloco">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-[18px] md:px-8">
          <Link href="/comunidade" aria-label="MCI, comunidade" className="flex shrink-0 items-end gap-2">
            <Logo className="text-3xl" />
            <span className="rotulo mb-1 text-[10px] text-sobre-bloco/70">Comunidade</span>
          </Link>
          <div className="ml-4 hidden md:block">
            <MenuDoTopo />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {sessao.podeOrg && (
              <Link href="/org" className="rotulo hidden min-h-9 items-center gap-2 border border-sobre-bloco/60 px-3 text-[10px] hover:border-ouro hover:text-ouro md:flex">
                Área da organização <span aria-hidden="true">↗</span>
              </Link>
            )}
            {/* Cada pessoa vê só as próprias notificações; a página de preferências é da organização. */}
            <Sininho className="text-sobre-bloco hover:bg-white/10" verTodas={sessao.podeOrg} />
            <MenuAvatar inicial={sessao.inicial} nome={sessao.nome} podeOrg={sessao.podeOrg} souAdmin={sessao.souAdmin} temGoogle={sessao.temGoogle} foto={foto} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-[18px] pb-28 pt-6 md:px-8 md:pb-14 md:pt-10">{children}</main>
      <BarraDeBaixo />
    </div>
    </FotosDeAvatar>
  );
}
