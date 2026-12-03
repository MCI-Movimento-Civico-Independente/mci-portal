"use client";

import { useRef, useState, useTransition } from "react";
import { decidirPedidoAction } from "@/app/org/membros/acoes";
import { Avatar } from "@/components/ui/Avatar";
import type { StatusDoPedido } from "@/lib/comites/pedidos";

export type SolicitacaoView = {
  id: number;
  comite: string;
  comiteNome: string;
  status: StatusDoPedido;
  contaId: string | null;
  nome: string;
  habilidades: string;
  disponibilidade: string;
  quando: string | null;
  nivel: string | null;
  desde: string | null;
  jaEm: string[];
};

const aba = "inline-flex min-h-9 items-center gap-2 border border-borda-forte px-3 text-sm font-bold";
const SEGMENTOS: { valor: StatusDoPedido; rotulo: string }[] = [
  { valor: "pendente", rotulo: "Pendentes" },
  { valor: "aprovado", rotulo: "Aprovadas" },
  { valor: "recusado", rotulo: "Recusadas" },
];
const sigla = (nome: string) => nome.split(/\s[·-]\s/)[0].trim();

function Quem({ s, tamanho }: { s: SolicitacaoView; tamanho: "lg" | "xl" }) {
  return s.contaId ? (
    <Avatar pessoa={{ id: s.contaId, nome: s.nome }} tamanho={tamanho} />
  ) : (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full bg-sutil font-bold ${tamanho === "xl" ? "size-16 text-xl" : "size-10 text-sm"}`}>
      ?
    </span>
  );
}

/** Solicitações de entrada nos comitês: filtro por comitê e status, lista e painel da selecionada. */
export function Solicitacoes({ lista, comites, inicial }: { lista: SolicitacaoView[]; comites: { slug: string; nome: string }[]; inicial: string | null }) {
  const [comite, setComite] = useState<string | null>(inicial);
  const [status, setStatus] = useState<StatusDoPedido>("pendente");
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();
  const campoMotivo = useRef<HTMLTextAreaElement>(null);

  const doStatus = lista.filter((p) => p.status === status);
  const visiveis = doStatus.filter((p) => !comite || p.comite === comite);
  const selecionada = visiveis.find((p) => p.id === escolhida) ?? visiveis[0] ?? null;
  const contagem = (slug: string | null) => doStatus.filter((p) => !slug || p.comite === slug).length;

  // Trocar de solicitação limpa o que estava escrito.
  const selecionar = (id: number) => {
    if (id === selecionada?.id) return;
    setEscolhida(id);
    setMotivo("");
    setErro(null);
  };

  const escolherComite = (slug: string | null) => {
    setComite(slug);
    window.history.replaceState(null, "", slug ? `/org/membros/solicitacoes?comite=${slug}` : "/org/membros/solicitacoes");
  };

  const decidir = (s: SolicitacaoView, aprovar: boolean) => {
    if (!aprovar && (s.id !== selecionada?.id || motivo.trim().length < 3)) {
      // O motivo é da solicitação selecionada: outra card só seleciona e pede o motivo.
      const outra = s.id !== selecionada?.id;
      if (outra) selecionar(s.id);
      else setErro("Escreva o motivo da recusa.");
      campoMotivo.current?.focus();
      return;
    }
    setErro(null);
    iniciar(async () => {
      const r = await decidirPedidoAction(s.id, aprovar, aprovar ? undefined : motivo).catch((): { erro?: string; aviso?: string } => ({ erro: "Algo deu errado. Tente de novo." }));
      if (r.erro) setErro(r.erro);
      else {
        setMotivo("");
        setEscolhida(null);
        if (r.aviso) setAvisos((a) => [...a, r.aviso!]);
      }
    });
  };

  const botoes = (s: SolicitacaoView) => (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={pendente || !s.contaId} onClick={() => decidir(s, true)} className="min-h-11 bg-verde px-6 text-sm font-bold text-sobre-verde hover:opacity-90 disabled:opacity-50">
        Aprovar
      </button>
      <button type="button" disabled={pendente} onClick={() => decidir(s, false)} className="min-h-11 border border-marca-texto px-6 text-sm font-bold text-marca-texto hover:bg-marca-suave disabled:opacity-50">
        Recusar
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtrar por comitê" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!comite} onClick={() => escolherComite(null)} className={`${aba} ${!comite ? "border-inverso bg-inverso text-sobre-inverso" : "bg-cartao hover:border-inverso"}`}>
            Todos <span className="font-mono text-[11px] font-normal opacity-80">{contagem(null)}</span>
          </button>
          {comites.map((c) => (
            <button key={c.slug} type="button" aria-pressed={comite === c.slug} onClick={() => escolherComite(c.slug)} className={`${aba} ${comite === c.slug ? "border-inverso bg-inverso text-sobre-inverso" : "bg-cartao hover:border-inverso"}`}>
              {sigla(c.nome)} <span className="font-mono text-[11px] font-normal opacity-80">{contagem(c.slug)}</span>
            </button>
          ))}
        </nav>
        <div role="group" aria-label="Situação" className="flex border-2 border-inverso">
          {SEGMENTOS.map((g) => (
            <button key={g.valor} type="button" aria-pressed={status === g.valor} onClick={() => setStatus(g.valor)} className={`min-h-9 px-3 text-sm font-bold ${status === g.valor ? "bg-inverso text-sobre-inverso" : "hover:bg-sutil"}`}>
              {g.rotulo}
            </button>
          ))}
        </div>
      </div>

      {avisos.length > 0 && (
        <div role="status" className="flex flex-col gap-1 border-2 border-marca bg-marca-suave p-3 text-sm font-bold">
          <p>Pedido aprovado, mas atenção:</p>
          {[...new Set(avisos)].map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_21rem]">
        <ul className="flex min-w-0 flex-col gap-3">
          {visiveis.length === 0 && (
            <li className="border border-borda bg-cartao p-6 text-sm text-suave">
              {status === "pendente" ? "Nenhuma solicitação pendente" : status === "aprovado" ? "Nenhuma solicitação aprovada" : "Nenhuma solicitação recusada"}
              {comite ? " neste comitê." : "."}
            </li>
          )}
          {visiveis.map((s) => {
            const ativa = s.id === selecionada?.id;
            const jaNoComite = s.jaEm.length > 0;
            return (
              <li key={s.id} className={`flex flex-col gap-3 bg-cartao p-4 ${ativa ? "border-2 border-inverso" : "border border-borda hover:border-borda-forte"}`}>
                <button type="button" aria-pressed={ativa} onClick={() => selecionar(s.id)} className="flex items-start gap-3 text-left">
                  <Quem s={s} tamanho="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-titulo text-lg font-extrabold">{s.nome}</span>
                    <span className="rotulo block text-[10px] text-suave">{[s.nivel && `Nível ${s.nivel.split(" ·")[0]}`, s.quando].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="rotulo shrink-0 bg-bloco px-2 py-1 text-[10px] font-bold text-ouro">{sigla(s.comiteNome)}</span>
                </button>
                <p className="whitespace-pre-line break-words text-sm">{s.habilidades || <span className="text-suave">Sem habilidades informadas.</span>}</p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {s.status === "pendente" ? botoes(s) : <span className={`rotulo text-[11px] font-bold ${s.status === "aprovado" ? "text-verde-texto" : "text-marca-texto"}`}>{s.status === "aprovado" ? "Aprovada" : "Recusada"}</span>}
                  <span className={`rotulo text-[10px] ${!s.contaId ? "text-marca-texto" : jaNoComite ? "text-suave" : "text-verde-texto"}`}>
                    {!s.contaId ? "Sem conta: aprove pelo Telegram" : jaNoComite ? `Já está em: ${s.jaEm.join(", ")}` : "Telegram vinculado"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {selecionada && (
          <aside aria-label="Solicitação selecionada" className="flex flex-col gap-4 border border-borda bg-cartao p-5 lg:sticky lg:top-24">
            <p className="rotulo text-[10px] text-marca-texto">Solicitação selecionada</p>
            <div className="flex items-center gap-3">
              <Quem s={selecionada} tamanho="xl" />
              <div className="min-w-0">
                <p className="break-words font-titulo text-xl font-extrabold leading-tight">{selecionada.nome}</p>
                <p className="rotulo text-[10px] text-suave">Quer entrar em {selecionada.comiteNome}</p>
              </div>
            </div>
            <div>
              <p className="rotulo text-[10px] text-suave">Habilidades</p>
              <p className="mt-1 whitespace-pre-line break-words text-sm">{selecionada.habilidades || "—"}</p>
            </div>
            <div>
              <p className="rotulo text-[10px] text-suave">Disponibilidade</p>
              <p className="mt-1 whitespace-pre-line break-words text-sm">{selecionada.disponibilidade || "—"}</p>
            </div>
            {(selecionada.nivel || selecionada.desde) && (
              <div className="grid grid-cols-2 gap-2">
                {selecionada.nivel && (
                  <div className="bg-superficie p-3">
                    <p className="rotulo text-[9px] text-suave">Nível</p>
                    <p className="mt-1 font-impacto text-xl leading-tight">{selecionada.nivel}</p>
                  </div>
                )}
                {selecionada.desde && (
                  <div className="bg-superficie p-3">
                    <p className="rotulo text-[9px] text-suave">No MCI desde</p>
                    <p className="mt-1 font-impacto text-xl leading-tight">{selecionada.desde}</p>
                  </div>
                )}
              </div>
            )}
            {selecionada.status === "pendente" && (
              <>
                <label className="flex flex-col gap-1 text-sm font-bold">
                  Motivo (obrigatório para recusar)
                  <textarea ref={campoMotivo} value={motivo} maxLength={300} rows={3} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: o comitê está completo neste mês" className="min-h-20 border border-borda-forte bg-superficie p-2 text-sm font-normal" />
                </label>
                {botoes(selecionada)}
                {erro && (
                  <p role="alert" className="text-xs font-bold text-marca-texto">
                    {erro}
                  </p>
                )}
                <p className="text-xs text-suave">Ao aprovar, a pessoa entra no organograma, ganha XP e recebe o convite do grupo do comitê.</p>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
