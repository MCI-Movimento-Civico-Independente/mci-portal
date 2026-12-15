"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TbHome2, TbMessages, TbPencil, TbRadar2, TbUser } from "react-icons/tb";

const TODAS = [
  { href: "/comunidade", rotulo: "Início", icone: TbHome2, exato: true },
  { href: "/comunidade/radar", rotulo: "Radar", icone: TbRadar2 },
  { href: "/comunidade/debates", rotulo: "Debates", icone: TbMessages },
  { href: "/comunidade/comites", rotulo: "Comitês" },
  { href: "/comunidade/eventos", rotulo: "Eventos" },
  { href: "/comunidade/jogos", rotulo: "Jogos" },
  { href: "/comunidade/enviar", rotulo: "Enviar", icone: TbPencil },
  { href: "/comunidade/perfil", rotulo: "Perfil", icone: TbUser, soNoCelular: true },
];

const ativa = (pathname: string, href: string, exato?: boolean) => (exato ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

/** Links do topo (telas largas). */
export function MenuDoTopo() {
  const pathname = usePathname();
  return (
    <nav aria-label="Comunidade" className="hidden md:block">
      <ul className="flex items-center gap-0.5">
        {TODAS.filter((i) => !i.soNoCelular).map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={ativa(pathname, i.href, i.exato) ? "page" : undefined}
              className="flex min-h-11 items-center px-3 text-sm font-medium text-sobre-bloco/75 hover:text-sobre-bloco aria-[current=page]:text-sobre-bloco aria-[current=page]:underline aria-[current=page]:decoration-ouro aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
            >
              {i.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Barra de baixo (celular): Início, Radar, Debates, Enviar, Perfil. */
export function BarraDeBaixo() {
  const pathname = usePathname();
  const itens = TODAS.filter((i) => i.icone);
  return (
    <nav aria-label="Comunidade" className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-ouro bg-bloco pb-[env(safe-area-inset-bottom)] text-sobre-bloco md:hidden">
      <ul className="grid grid-cols-5">
        {itens.map((i) => {
          const Icone = i.icone!;
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={ativa(pathname, i.href, i.exato) ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-sobre-bloco/70 aria-[current=page]:text-ouro"
              >
                <Icone size={20} aria-hidden="true" />
                <span className="rotulo text-[10px]">{i.rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
