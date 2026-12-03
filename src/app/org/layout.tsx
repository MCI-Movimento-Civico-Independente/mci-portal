import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { BuscaGlobal } from "@/components/busca/BuscaGlobal";
import { BoasVindas } from "@/components/org/BoasVindas";
import { AvisosXp } from "@/components/org/AvisosXp";
import { ConfirmacaoGlobal } from "@/components/org/ConfirmacaoGlobal";
import { BarraLateral } from "@/components/org/BarraLateral";
import { BarraSuperior } from "@/components/org/BarraSuperior";
import { NavegacaoInferior } from "@/components/org/NavegacaoInferior";
import { provedoresDaConta } from "@/lib/auth/contas";
import { getSessao } from "@/lib/auth/sessao";
import { avataresDaOrg } from "@/lib/avatares-servidor";
import { jaViuBoasVindas } from "@/lib/boas-vindas";
import { FotosDeAvatar } from "@/components/ui/Avatar";

export default function OrgLayout({ children }: { children: ReactNode }) {
  // A sessão depende de cookies, então a casca inteira espera dentro do Suspense.
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <CascaOrg>{children}</CascaOrg>
    </Suspense>
  );
}

async function CascaOrg({ children }: { children: ReactNode }) {
  // O proxy já filtrou pelo token; aqui o banco é a fonte da verdade do papel.
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/org");
  if (!sessao.podeOrg) redirect("/comunidade");

  // Primeiro acesso: três passos de apresentação (uma vez por conta).
  const primeiroAcesso = !(await jaViuBoasVindas(sessao.conta.id));
  // Só no primeiro acesso se sabe (e vale a consulta) se o Telegram já está ligado; ao rever, o texto é neutro.
  const temTelegram = primeiroAcesso ? (await provedoresDaConta(sessao.conta.id).catch(() => [] as string[])).includes("telegram") : null;

  const fotos = await avataresDaOrg();

  return (
    <FotosDeAvatar value={fotos}>
    <div className="flex min-h-dvh">
      <BarraLateral souAdmin={sessao.souAdmin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior sessao={sessao} foto={fotos[sessao.conta.id] ?? null} />
        {/* pb-24: espaço para a navegação inferior no celular */}
        <main className="flex-1 px-[18px] pb-24 pt-[18px] md:px-8 md:pb-10 md:pt-7">
          {children}
        </main>
      </div>
      <NavegacaoInferior />
      <BoasVindas primeiroAcesso={primeiroAcesso} primeiroNome={sessao.primeiroNome} temTelegram={temTelegram} />
      <BuscaGlobal />
      <AvisosXp />
      <ConfirmacaoGlobal />
    </div>
    </FotosDeAvatar>
  );
}
