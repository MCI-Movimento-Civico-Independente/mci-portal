import type { ReactNode } from "react";
import { Botao } from "@/components/ui/Botao";
import type { MotivoDeFalha } from "@/lib/comunidade/tipos";

/** Botão que leva ao login do Telegram no modo "vincular" (POST, como o login). Funciona em servidor e cliente. */
export function BotaoVincularTelegram({ next = "/comunidade", className = "", variante = "botao" }: { next?: string; className?: string; variante?: "botao" | "link" }) {
  return (
    <form action="/auth/telegram/iniciar" method="post" className={className}>
      <input type="hidden" name="modo" value="vincular" />
      <input type="hidden" name="next" value={next} />
      {variante === "link" ? (
        <button type="submit" className="rotulo flex min-h-11 items-center text-[11px] font-bold text-marca-texto underline underline-offset-4">
          Vincular
        </button>
      ) : (
        <Botao type="submit" variante="destaque">
          Vincular Telegram
        </Botao>
      )}
    </form>
  );
}

/** Falha de uma ação: a mensagem, e o que fazer (vincular o Telegram, entrar no grupo). */
export function MensagemDeFalha({ erro, motivo, grupoUrl, next }: { erro: string; motivo?: MotivoDeFalha; grupoUrl?: string | null; next?: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border-2 border-marca bg-marca-suave p-4 text-sm">
      <p className="font-bold">{motivo === "sem_telegram" ? "Vincule seu Telegram para fazer isso." : erro}</p>
      {motivo === "sem_telegram" && erro && erro !== "Vincule seu Telegram para fazer isso." && <p>{erro}</p>}
      {motivo === "sem_telegram" && <BotaoVincularTelegram next={next} />}
      {motivo === "fora_do_grupo" && grupoUrl && (
        <Botao href={grupoUrl} variante="destaque">
          Abrir o grupo no Telegram
        </Botao>
      )}
    </div>
  );
}

/** Esqueleto de uma lista que está carregando. */
export function Carregando({ linhas = 3, rotulo = "Carregando…" }: { linhas?: number; rotulo?: string }) {
  return (
    <div role="status" aria-label={rotulo} className="flex flex-col gap-3">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="h-24 animate-pulse border-2 border-borda bg-sutil" />
      ))}
      <span className="sr-only">{rotulo}</span>
    </div>
  );
}

/** Quando uma lista não carrega: mensagem simples, sem detalhe técnico. */
export function ErroDaSecao({ children }: { children?: ReactNode }) {
  return (
    <div role="alert" className="border-2 border-dashed border-borda-forte p-5 text-sm">
      <p className="font-bold">Não deu para carregar agora.</p>
      <p className="mt-1 text-suave">{children ?? "Atualize a página em alguns instantes. Se continuar, avise a coordenação."}</p>
    </div>
  );
}

/** Quando não há nada para mostrar. */
export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="border-2 border-dashed border-borda-forte p-5 text-sm">
      <p className="font-bold">{titulo}</p>
      {children && <p className="mt-1 text-suave">{children}</p>}
    </div>
  );
}

/** Título de seção no estilo cartaz: Anton em caixa alta, o rótulo mono ao lado e uma ação à direita. */
export function TituloDeSecao({ rotulo, titulo, acao }: { rotulo?: string; titulo: string; acao?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 className="font-impacto text-3xl uppercase leading-none">{titulo}</h2>
        {rotulo && <span className="rotulo text-[11px] text-suave">{rotulo}</span>}
      </div>
      {acao}
    </div>
  );
}

/** Aviso de XP ganho ("+2 XP", nível novo, conquistas). */
export function AvisoDeXp({ xp }: { xp: { ganho: number; subiuDeNivel: boolean; nivel: number; conquistas: string[]; limite: boolean } | null }) {
  if (!xp) return null;
  return (
    <p role="status" className="rotulo font-bold text-verde-texto">
      {xp.limite ? "Limite diário de XP atingido" : `+${xp.ganho} XP`}
      {xp.subiuDeNivel && ` · Nível ${xp.nivel}!`}
      {xp.conquistas.length > 0 && ` · Conquista: ${xp.conquistas.join(", ")}`}
    </p>
  );
}
