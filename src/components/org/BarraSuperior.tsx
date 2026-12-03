import Link from "next/link";
import { TbPlus } from "react-icons/tb";
import { BotaoDeBusca } from "@/components/busca/BotaoDeBusca";
import { MenuAvatar } from "@/components/MenuAvatar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sininho } from "./Sininho";
import { Botao } from "@/components/ui/Botao";
import { Logo } from "@/components/ui/Logo";
import type { Sessao } from "@/lib/auth/sessao";

export function BarraSuperior({ sessao, foto = null }: { sessao: Sessao; foto?: string | null }) {
  const menu = (
    <MenuAvatar
      inicial={sessao.inicial}
      nome={sessao.nome}
      podeOrg={sessao.podeOrg}
      souAdmin={sessao.souAdmin}
      temGoogle={sessao.temGoogle}
      foto={foto}
    />
  );

  return (
    <div className="sticky top-0 z-10">
      {/* Celular: barra preta com logo, busca e avatar (o tema fica no menu do avatar). */}
      <header className="flex print:hidden h-[72px] items-center justify-between bg-bloco px-[18px] text-sobre-bloco md:hidden">
        <Link href="/org" aria-label="MCI, início" className="flex min-h-11 items-center">
          <Logo className="text-[32px]" />
        </Link>
        <div className="flex items-center gap-1">
          <BotaoDeBusca compacto className="flex size-11 items-center justify-center hover:text-ouro" />
          <Sininho className="hover:text-ouro" />
          {menu}
        </div>
      </header>

      {/* Desktop: busca, nova tarefa, notificações, tema e avatar. */}
      <header className="hidden print:!hidden items-center gap-4 border-b-2 border-borda bg-fundo px-8 py-3 md:flex">
        <BotaoDeBusca />

        <div className="ml-auto flex items-center gap-3">
          <Botao href="/org/tarefas?nova=1">
            <TbPlus size={17} aria-hidden="true" />
            Nova tarefa
          </Botao>
          <Sininho className="border-2 border-borda-forte bg-superficie hover:border-texto" />
          <ThemeToggle />
          <div className="flex items-center gap-3">
            {menu}
            <div className="leading-tight">
              <p className="text-sm font-bold">{sessao.primeiroNome}</p>
              <p className="rotulo text-[10px] text-suave">
                Nível {sessao.nivel.numero} · {sessao.nivel.nome}
              </p>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}
