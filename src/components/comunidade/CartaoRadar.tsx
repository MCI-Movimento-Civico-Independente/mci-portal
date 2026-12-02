"use client";

import { useState, useTransition } from "react";
import { votarAction } from "@/app/comunidade/acoes";
import { percentuais, type AvisoDoXp, type ItemParaCartao, type Resultado, type Voto } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

export type { ItemParaCartao };
type Falha = Extract<Resultado, { ok: false }>;

const COR_DA_ETIQUETA = {
  NOVA: "bg-ouro text-sobre-ouro",
  CORRIGIDA: "bg-inverso text-sobre-inverso",
  RESULTADO: "bg-marca text-sobre-marca",
};

/** Cartão do Radar: vota na hora, mostra o placar depois do voto e deixa trocar o voto. */
export function CartaoRadar({ item }: { item: ItemParaCartao }) {
  const [placar, setPlacar] = useState(item.placar);
  const [voto, setVoto] = useState<Voto | null>(item.meuVoto);
  const [mudando, setMudando] = useState(false);
  const [xp, setXp] = useState<AvisoDoXp | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  function votar(v: Voto) {
    if (pendente) return;
    if (v === voto) return setMudando(false);
    setFalha(null);
    iniciar(async () => {
      const r = await votarAction(item.id, v).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      setPlacar(r.placar);
      setVoto(r.meuVoto);
      setXp(r.xp);
      setMudando(false);
    });
  }

  const p = percentuais(placar);
  const botao = (v: Voto, rotulo: string, cor: string) => (
    <button
      type="button"
      onClick={() => votar(v)}
      disabled={pendente}
      aria-pressed={voto === v}
      className={`flex min-h-11 flex-1 items-center justify-center px-3 font-impacto text-lg uppercase tracking-wide disabled:opacity-60 ${cor} ${voto === v ? "outline outline-2 outline-offset-2 outline-texto" : ""}`}
    >
      {rotulo}
    </button>
  );
  const mostrandoPlacar = voto !== null && !mudando;

  return (
    <article className="flex flex-col border-2 border-borda bg-cartao">
      <div className="relative h-24 overflow-hidden border-b border-borda text-borda">
        {item.imagem_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagem de qualquer endereço, sem otimização
          <img src={item.imagem_url} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <div aria-hidden="true" className="meio-tom absolute inset-0 opacity-70" />
        )}
        {item.etiqueta && <span className={`rotulo absolute left-2 top-2 px-1.5 py-0.5 text-[10px] font-bold ${COR_DA_ETIQUETA[item.etiqueta]}`}>{item.etiqueta}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="rotulo text-[10px] text-suave">{item.meta}</p>
        <h3 className="text-base font-bold leading-snug">{item.titulo}</h3>
        <p className="line-clamp-3 text-sm text-suave">{item.resumo}</p>
        {item.fonte_url && (
          <a href={item.fonte_url} target="_blank" rel="noopener noreferrer" className="rotulo flex min-h-11 items-center self-start font-bold text-marca-texto underline underline-offset-4">
            Ler a fonte
          </a>
        )}
        <div className="mt-auto flex flex-col gap-2">
          {mostrandoPlacar ? (
            <>
              <div aria-hidden="true" className="flex h-2 w-full overflow-hidden">
                <div className="bg-absurdo" style={{ width: `${p.absurdo}%` }} />
                <div className="bg-verde" style={{ width: `${p.excelente}%` }} />
              </div>
              <p className="rotulo flex flex-wrap items-center justify-between gap-x-2 text-[10px] font-bold">
                <span>Absurdo {p.absurdo}%</span>
                <span className="text-suave">Você votou{xp && !xp.limite ? ` · +${xp.ganho} XP` : ""}</span>
                <span>{p.excelente}% Excelente</span>
              </p>
              <button type="button" onClick={() => setMudando(true)} className="rotulo flex min-h-11 items-center self-start text-[10px] font-bold text-marca-texto underline underline-offset-4">
                Mudar voto
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              {botao("absurdo", "Absurdo", "bg-absurdo text-sobre-absurdo")}
              {botao("excelente", "Excelente", "bg-verde text-sobre-verde")}
            </div>
          )}
          {xp && (xp.subiuDeNivel || xp.conquistas.length > 0 || xp.limite) && <AvisoDeXp xp={xp} />}
          {falha && <MensagemDeFalha {...falha} />}
        </div>
      </div>
    </article>
  );
}
