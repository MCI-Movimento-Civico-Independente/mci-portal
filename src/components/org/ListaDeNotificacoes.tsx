"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { TIPOS, type NotificacaoView, type TipoNotificacao } from "@/lib/notificacoes/tipos";
import { ItemNotificacao } from "./ItemNotificacao";
import { lerNotificacoes, marcarComoLidas, notificacoesIniciais, ouvirNotificacoes } from "./notificacoes-dados";
import { EstadoVazio } from "@/components/ui/EstadoVazio";

/** A lista completa (até 200), com filtro por tipo. */
export function ListaDeNotificacoes({ tipo }: { tipo: TipoNotificacao | null }) {
  const [dados, setDados] = useState<{ tipo: string; itens: NotificacaoView[]; quando: number } | "erro" | null>(null);
  // Quando o sininho muda (leu ou chegou algo), a lista daqui busca de novo.
  const sininho = useSyncExternalStore(ouvirNotificacoes, lerNotificacoes, notificacoesIniciais);
  const buscar = useCallback(
    () =>
      fetch(`/api/notificacoes?limite=200${tipo ? `&tipo=${tipo}` : ""}`, { cache: "no-store" }).then(async (r) => {
        if (!r.ok) throw new Error();
        return { tipo: tipo ?? "", itens: ((await r.json()) as { itens: NotificacaoView[] }).itens, quando: Date.now() };
      }),
    [tipo],
  );
  useEffect(() => {
    let ativo = true;
    buscar()
      .then((d) => ativo && setDados(d))
      .catch(() => ativo && setDados("erro"));
    return () => {
      ativo = false;
    };
  }, [buscar, sininho]);

  const filtro = (valor: TipoNotificacao | null, rotulo: string) => (
    <Link
      key={rotulo}
      href={valor ? `/org/notificacoes?tipo=${valor}` : "/org/notificacoes"}
      aria-current={tipo === valor ? "true" : undefined}
      className="rotulo inline-flex min-h-11 items-center border-2 border-borda-forte px-3 font-bold hover:border-texto aria-[current]:border-inverso aria-[current]:bg-inverso aria-[current]:text-sobre-inverso md:min-h-9"
    >
      {rotulo}
    </Link>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtrar por tipo" className="flex flex-wrap gap-2">
          {filtro(null, "Todas")}
          {TIPOS.map((t) => filtro(t.tipo, t.rotulo))}
        </nav>
        <button type="button" disabled={!sininho.naoLidas} onClick={() => void marcarComoLidas("todas")} className="min-h-11 text-sm font-bold text-marca-texto hover:underline disabled:text-suave disabled:no-underline">
          Marcar todas como lidas
        </button>
      </div>
      {dados === null ? (
        <div className="h-48 animate-pulse bg-sutil" aria-busy="true" />
      ) : dados === "erro" ? (
        <p role="alert" className="text-sm font-bold text-marca-texto">
          Não deu para carregar as notificações. Tente de novo em instantes.
        </p>
      ) : dados.itens.length === 0 ? (
        <EstadoVazio titulo={tipo ? "Nenhuma notificação deste tipo." : "Nenhuma notificação por enquanto."} acao={tipo ? { href: "/org/notificacoes", rotulo: "Ver todas" } : undefined} outra={tipo ? undefined : { href: "/org/notificacoes?aba=preferencias", rotulo: "Escolher o que receber" }}>
          {tipo ? "Quando houver uma, ela aparece aqui." : "Menções, tarefas passadas para você, prazos e reuniões aparecem aqui."}
        </EstadoVazio>
      ) : (
        <div className="border-t border-borda bg-menu">
          {dados.itens.map((n) => (
            <ItemNotificacao key={n.id} n={n} agora={Math.max(dados.quando, Date.parse(n.criadoEm))} />
          ))}
        </div>
      )}
    </div>
  );
}
