"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { TbBell } from "react-icons/tb";
import { hojeSP } from "@/lib/datas";
import type { NotificacaoView } from "@/lib/notificacoes/tipos";
import { ItemNotificacao } from "./ItemNotificacao";
import {
  acompanharNotificacoes,
  atualizarNotificacoes,
  lerNotificacoes,
  marcarComoLidas,
  notificacoesIniciais,
  ouvirNotificacoes,
} from "./notificacoes-dados";

const diaDe = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Sininho do topo: contador de não lidas e a lista em "Hoje" e "Anteriores". */
export function Sininho({ className, verTodas = true }: { className: string; verTodas?: boolean }) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const { itens, naoLidas, falhou } = useSyncExternalStore(ouvirNotificacoes, lerNotificacoes, notificacoesIniciais);
  // O horário de quando a lista abriu (para o "há 5 min").
  const [agora, setAgora] = useState(0);
  useEffect(() => acompanharNotificacoes(), []);

  const fechar = () => document.getElementById(id)?.hidePopover();
  const grupo = (titulo: string, lista: NotificacaoView[]) =>
    lista.length > 0 && (
      <section aria-label={titulo}>
        <h3 className="rotulo border-b border-borda px-3 py-2 text-suave">{titulo}</h3>
        {lista.map((n) => (
          <ItemNotificacao key={n.id} n={n} agora={Math.max(agora, Date.parse(n.criadoEm))} aoAbrir={fechar} />
        ))}
      </section>
    );

  return (
    <>
      <button
        ref={botao}
        type="button"
        popoverTarget={id}
        aria-label={naoLidas ? `Notificações: ${naoLidas} não lidas` : "Notificações"}
        className={`relative flex size-11 items-center justify-center ${className}`}
      >
        <TbBell size={19} aria-hidden="true" />
        {naoLidas > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-marca px-1 text-center font-mono text-[10px] font-bold leading-5 text-sobre-marca">
            {naoLidas > 99 ? "99+" : naoLidas}
          </span>
        )}
      </button>
      <div
        ref={painel}
        id={id}
        popover="auto"
        onToggle={(e) => {
          const p = painel.current;
          const b = botao.current?.getBoundingClientRect();
          if (e.newState !== "open" || !p || !b) return;
          setAgora(Date.now());
          void atualizarNotificacoes();
          p.style.left = `${Math.max(8, Math.min(b.right - p.offsetWidth, window.innerWidth - p.offsetWidth - 8))}px`;
          p.style.top = `${b.bottom + 6}px`;
        }}
        className="fixed m-0 max-h-[min(34rem,75dvh)] w-[min(100vw-1rem,26rem)] overflow-y-auto border border-texto bg-menu p-0 text-texto"
      >
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-texto bg-menu px-3 py-2">
          <h2 className="font-titulo text-lg font-extrabold">Notificações</h2>
          <button type="button" disabled={!naoLidas} onClick={() => void marcarComoLidas("todas")} className="min-h-11 md:min-h-9 text-xs font-bold text-marca-texto hover:underline disabled:text-suave disabled:no-underline">
            Marcar todas como lidas
          </button>
        </div>
        {itens === null ? (
          <p className="px-3 py-4 text-sm text-suave">{falhou ? "Não deu para carregar." : "Carregando…"}</p>
        ) : itens.length === 0 ? (
          <p className="px-3 py-4 text-sm">Nada por aqui ainda.</p>
        ) : (
          <>
            {grupo("Hoje", itens.filter((n) => diaDe(n.criadoEm) === hojeSP()))}
            {grupo("Anteriores", itens.filter((n) => diaDe(n.criadoEm) !== hojeSP()))}
          </>
        )}
        {verTodas && (
          <Link href="/org/notificacoes" onClick={fechar} className="block min-h-11 px-3 py-3 text-center text-sm font-bold hover:bg-superficie">
            Ver todas e ajustar preferências
          </Link>
        )}
      </div>
    </>
  );
}
