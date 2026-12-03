"use client";

import { useEffect, useState, useTransition } from "react";
import { atualizarFotoAction, usarFotoAction, type ResultadoDaFoto } from "@/app/comunidade/acoes";

const ESPERA_S = 60;
const MENSAGENS: Record<ResultadoDaFoto, { texto: string; erro: boolean }> = {
  atualizado: { texto: "Foto atualizada.", erro: false },
  igual: { texto: "Sua foto já está em dia.", erro: false },
  sem_foto: { texto: "Não encontramos foto no seu Telegram, ou ela está visível só para contatos.", erro: true },
  desativado: { texto: "A foto do Telegram está desligada. Ligue o interruptor para usá-la.", erro: true },
  sem_telegram: { texto: "Vincule seu Telegram para atualizar a foto.", erro: true },
  aguarde: { texto: "Aguarde um minuto para tentar de novo.", erro: true },
};

/** Perfil: usar a foto do Telegram nos avatares e buscá-la de novo quando mudar lá. */
export function FotoDoTelegram({ usando }: { usando: boolean }) {
  const [ligada, setLigada] = useState(usando);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const [mensagem, setMensagem] = useState<ResultadoDaFoto | null>(null);
  const [pendente, iniciar] = useTransition();
  const [foto, setFoto] = useState<string | null>(null);
  // Segundos que faltam para o botão voltar (60 s depois de cada uso).
  const [espera, setEspera] = useState(0);
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((e) => e - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const agir = (fazer: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void) => {
    setErro(null);
    setFeito(false);
    setMensagem(null);
    iniciar(async () => {
      const r = await fazer();
      if (!r.ok) setErro(r.erro ?? "Algo deu errado. Tente de novo.");
      else {
        depois?.();
        setFeito(true);
      }
    });
  };

  return (
    <section className="flex flex-col gap-3 border-2 border-borda bg-cartao p-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
        <span>
          <span className="font-bold">Usar minha foto do Telegram</span>
          <span className="block text-xs text-suave">Desligado, a foto é apagada e aparecem só as iniciais.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={ligada}
          disabled={pendente}
          onChange={(e) => {
            const novo = e.target.checked;
            agir(() => usarFotoAction(novo), () => setLigada(novo));
          }}
          className="size-6 shrink-0 accent-[var(--marca)]"
        />
      </label>
      <button
        type="button"
        disabled={pendente || !ligada || espera > 0}
        onClick={() => {
          setErro(null);
          setFeito(false);
          setMensagem(null);
          setEspera(ESPERA_S);
          iniciar(async () => {
            const r = await atualizarFotoAction();
            if (!r.ok) return setErro(r.erro);
            // A foto nova já aparece no cartão e no cabeçalho; aqui só a prévia ao lado do botão.
            if (r.avatarUrl && (r.resultado === "atualizado" || r.resultado === "igual")) setFoto(r.avatarUrl);
            setMensagem(r.resultado);
          });
        }}
        className="rotulo min-h-11 self-start border-2 border-borda-forte px-3 text-[11px] font-bold hover:border-inverso disabled:opacity-50"
      >
        {pendente ? "Buscando…" : espera > 0 ? `Atualizar foto (${espera} s)` : "Atualizar foto"}
      </button>
      <div className="flex min-h-6 items-center gap-3 empty:hidden">
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element -- bucket público já otimizado pelo bot
          <img src={foto} alt="Sua foto atual" className="size-10 rounded-full object-cover" />
        )}
        <p
          role={erro || (mensagem && MENSAGENS[mensagem].erro) ? "alert" : "status"}
          className={`text-xs font-bold empty:hidden ${erro || (mensagem && MENSAGENS[mensagem].erro) ? "text-marca-texto" : "text-verde-texto"}`}
        >
          {erro ?? (mensagem ? MENSAGENS[mensagem].texto : feito ? "Pronto." : "")}
        </p>
      </div>
    </section>
  );
}
