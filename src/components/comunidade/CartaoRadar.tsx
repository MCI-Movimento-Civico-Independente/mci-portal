"use client";

import { useState, useTransition } from "react";
import { votarAction } from "@/app/comunidade/acoes";
import { percentuais, totalDeVotos, type AvisoDoXp, type Placar, type Resultado, type Voto } from "@/lib/comunidade/tipos";
import { AvisoDeXp, MensagemDeFalha } from "./Falhas";

export type ItemParaCartao = {
  id: number;
  titulo: string;
  resumo: string;
  fonte_url: string | null;
  imagem_url: string | null;
  placar: Placar;
  meuVoto: Voto | null;
};

type Falha = Extract<Resultado, { ok: false }>;

/** Cartão do Radar: vota na hora, mostra o placar depois do voto e deixa trocar o voto. */
export function CartaoRadar({ item }: { item: ItemParaCartao }) {
  const [placar, setPlacar] = useState(item.placar);
  const [voto, setVoto] = useState<Voto | null>(item.meuVoto);
  const [xp, setXp] = useState<AvisoDoXp | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pendente, iniciar] = useTransition();

  function votar(v: Voto) {
    if (pendente || v === voto) return;
    setFalha(null);
    iniciar(async () => {
      const r = await votarAction(item.id, v).catch((): Resultado<never> => ({ ok: false, erro: "Algo deu errado. Tente de novo." }));
      if (!r.ok) return setFalha(r);
      setPlacar(r.placar);
      setVoto(r.meuVoto);
      setXp(r.xp);
    });
  }

  const p = percentuais(placar);
  const botao = (v: Voto, rotulo: string, cor: string) => (
    <button
      type="button"
      onClick={() => votar(v)}
      disabled={pendente}
      aria-pressed={voto === v}
      className={`rotulo flex min-h-12 flex-1 items-center justify-center border-2 px-3 font-bold disabled:opacity-60 ${
        voto === v ? `${cor} border-inverso` : "border-inverso bg-transparent hover:bg-inverso hover:text-sobre-inverso"
      }`}
    >
      {rotulo}
    </button>
  );

  return (
    <article className="flex flex-col gap-3 border-2 border-borda bg-superficie p-4 md:p-5">
      {item.imagem_url && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem de qualquer endereço, sem otimização
        <img src={item.imagem_url} alt="" loading="lazy" className="h-36 w-full border border-borda object-cover" />
      )}
      <h3 className="font-impacto text-2xl uppercase leading-tight">{item.titulo}</h3>
      <p className="text-sm text-suave">{item.resumo}</p>
      {item.fonte_url && (
        <a href={item.fonte_url} target="_blank" rel="noopener noreferrer" className="rotulo self-start font-bold text-marca-texto underline underline-offset-4">
          Ler a fonte
        </a>
      )}
      <div className="flex gap-2">
        {botao("absurdo", "Absurdo", "bg-absurdo text-sobre-absurdo")}
        {botao("excelente", "Excelente", "bg-verde text-sobre-verde")}
      </div>
      {voto !== null && (
        <div>
          <div aria-hidden="true" className="flex h-3 w-full overflow-hidden border border-borda-forte">
            <div className="bg-absurdo" style={{ width: `${p.absurdo}%` }} />
            <div className="bg-verde" style={{ width: `${p.excelente}%` }} />
          </div>
          <p className="rotulo mt-1.5 flex flex-wrap justify-between gap-x-3 text-suave">
            <span>Absurdo {p.absurdo}%</span>
            <span>{totalDeVotos(p.total)}</span>
            <span>Excelente {p.excelente}%</span>
          </p>
          <AvisoDeXp xp={xp} />
          <p className="mt-1 text-xs text-suave">Mudou de ideia? Toque no outro botão.</p>
        </div>
      )}
      {falha && <MensagemDeFalha {...falha} />}
    </article>
  );
}
