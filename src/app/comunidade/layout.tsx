import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BarraDeBaixo, MenuDoTopo } from "@/components/comunidade/Navegacao";
import { MenuAvatar } from "@/components/MenuAvatar";
import { Sininho } from "@/components/org/Sininho";
import { getSessao } from "@/lib/auth/sessao";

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

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 bg-bloco text-sobre-bloco">
        {sessao.podeOrg && (
          <Link href="/org" className="rotulo flex min-h-9 items-center justify-center bg-ouro px-4 font-bold text-sobre-ouro hover:underline">
            Área da organização →
          </Link>
        )}
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-[18px] md:px-8">
          <Link href="/comunidade" className="shrink-0 font-impacto text-xl uppercase leading-none tracking-wide md:text-2xl">
            MCI <span className="text-marca">·</span> Comunidade
          </Link>
          <MenuDoTopo />
          <div className="flex items-center gap-1">
            {/* Cada pessoa vê só as próprias notificações; a página de preferências é da organização. */}
            <Sininho className="text-sobre-bloco hover:bg-white/10" verTodas={sessao.podeOrg} />
            <MenuAvatar inicial={sessao.inicial} nome={sessao.nome} podeOrg={sessao.podeOrg} souAdmin={sessao.souAdmin} temGoogle={sessao.temGoogle} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-[18px] pb-28 pt-6 md:px-8 md:pb-14 md:pt-10">{children}</main>
      <BarraDeBaixo />
    </div>
  );
}
