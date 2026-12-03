"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EVENTO_PASSEIO } from "@/components/org/BoasVindas";
import { ThemeToggle } from "@/components/ThemeToggle";

type Props = {
  inicial: string;
  nome: string;
  podeOrg: boolean;
  souAdmin?: boolean;
  temGoogle: boolean;
  /** Foto do Telegram, quando há. */
  foto?: string | null;
};

const item = "flex min-h-11 w-full items-center px-3 text-left text-sm font-medium hover:bg-sutil";

/** Avatar com menu: Organização (só com papel), Administração, Comunidade, tema, Vincular Google, Sair. */
export function MenuAvatar({ inicial, nome, podeOrg, souAdmin = false, temGoogle, foto = null }: Props) {
  const pathname = usePathname();
  // Guarda a rota em que o menu foi aberto: ao navegar, ele fecha sozinho.
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const aberto = abertoEm === pathname;
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const [fotoQuebrada, setFotoQuebrada] = useState<string | null>(null);
  const fotoAtiva = foto && fotoQuebrada !== foto ? foto : null;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbertoEm(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbertoEm(null);
      // O foco volta ao avatar, de onde o menu saiu.
      botao.current?.focus();
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className="relative">
      <button
        ref={botao}
        type="button"
        aria-label={`Menu de ${nome}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAbertoEm(aberto ? null : pathname)}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-marca text-lg font-extrabold text-sobre-marca hover:bg-ouro hover:text-sobre-ouro"
      >
        {fotoAtiva ? (
          // eslint-disable-next-line @next/next/no-img-element -- bucket público já otimizado pelo bot
          <img src={fotoAtiva} alt="" decoding="async" onError={() => setFotoQuebrada(fotoAtiva)} className="size-full rounded-full object-cover" />
        ) : (
          inicial
        )}
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-2 w-64 border-2 border-inverso bg-superficie p-1.5 text-texto"
        >
          <p className="truncate px-3 pb-2 pt-2 text-sm font-bold">{nome}</p>
          <div className="border-t border-borda pt-1.5">
            {podeOrg && (
              <>
                <Link role="menuitem" href="/org" className={item}>
                  Organização
                </Link>
                {/* No celular não há menu lateral: é por aqui que se chega aos comitês. */}
                <Link role="menuitem" href="/org/membros" className={item}>
                  Membros dos comitês
                </Link>
              </>
            )}
            {podeOrg && (
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setAbertoEm(null);
                  window.dispatchEvent(new Event(EVENTO_PASSEIO));
                }}
                className={item}
              >
                Ver apresentação do portal
              </button>
            )}
            {souAdmin && (
              <Link role="menuitem" href="/org/admin" className={item}>
                Administração
              </Link>
            )}
            <Link role="menuitem" href="/comunidade" className={item}>
              Comunidade
            </Link>
            <Link role="menuitem" href="/comunidade/perfil" className={item}>
              Meu perfil
            </Link>
            {!temGoogle && (
              <form action="/auth/google" method="post">
                <input type="hidden" name="modo" value="vincular" />
                <button role="menuitem" type="submit" className={item}>
                  Vincular Google
                </button>
              </form>
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-borda px-3 py-2">
            <span className="rotulo text-suave">Tema</span>
            <ThemeToggle />
          </div>
          <form action="/auth/sair" method="post" className="border-t border-borda pt-1.5">
            <button role="menuitem" type="submit" className={`${item} text-marca-texto`}>
              Sair
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
