"use client";

import Link from "next/link";
import { TbAt, TbCalendarEvent, TbDatabase, TbCircleCheck, TbClockExclamation, TbLockOpen, TbMessage, TbUserPlus } from "react-icons/tb";
import { dataRelativa, formatarDataHora } from "@/lib/datas";
import type { NotificacaoView, TipoNotificacao } from "@/lib/notificacoes/tipos";
import { marcarComoLidas } from "./notificacoes-dados";

const ICONES: Record<TipoNotificacao, typeof TbAt> = {
  mencao: TbAt,
  atribuicao: TbUserPlus,
  comentario: TbMessage,
  concluida: TbCircleCheck,
  liberada: TbLockOpen,
  prazo: TbClockExclamation,
  reuniao: TbCalendarEvent,
  armazenamento: TbDatabase,
};

/** Uma linha da lista. Clicar marca como lida e abre o link. */
export function ItemNotificacao({ n, agora, aoAbrir }: { n: NotificacaoView; agora: number; aoAbrir?: () => void }) {
  const Icone = ICONES[n.tipo];
  return (
    <Link
      href={n.link}
      onClick={() => {
        aoAbrir?.();
        if (!n.lida) void marcarComoLidas([n.id]);
      }}
      className={`flex items-start gap-3 border-b border-borda px-3 py-3 hover:bg-superficie ${n.lida ? "" : "bg-superficie/60"}`}
    >
      <span className="flex size-8 shrink-0 items-center justify-center bg-inverso text-sobre-inverso">
        <Icone size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${n.lida ? "" : "font-bold"}`}>{n.titulo}</span>
        {n.corpo && <span className="block truncate text-[13px] text-suave">{n.corpo}</span>}
        <time dateTime={n.criadoEm} title={formatarDataHora(n.criadoEm)} className="rotulo text-[10px] text-suave">
          {dataRelativa(n.criadoEm, agora)}
        </time>
      </span>
      <span className="flex w-3 shrink-0 justify-center pt-1.5">
        {!n.lida && <span role="img" aria-label="Não lida" className="size-2.5 rounded-full bg-marca" />}
      </span>
    </Link>
  );
}
