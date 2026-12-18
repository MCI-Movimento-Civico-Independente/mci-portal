"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/Botao";
import { criarSalaJabutiAction } from "@/app/comunidade/jogos/acoes-jabuti";

const campo = "min-h-11 w-full border-2 border-borda-forte bg-cartao px-3 text-sm focus:border-inverso focus:outline-none";

/** Formulário de sessão nova do Emenda Jabuti: nome, lotação e se aparece na lista. */
export function CriarSalaJabuti({ nomePadrao }: { nomePadrao: string }) {
  const [nome, setNome] = useState(nomePadrao);
  const [max, setMax] = useState(10);
  const [publica, setPublica] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const criar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await criarSalaJabutiAction({ nome, maxJogadores: max, publica });
      if (!r.ok) setErro(r.erro);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- carregamento completo, de propósito (largura da página no celular)
      else window.location.assign(`/comunidade/jogos/sala/${r.codigo}`);
    });
  };

  return (
    <form onSubmit={criar} className="flex flex-col gap-5 border-2 border-inverso bg-cartao p-5">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Nome da sessão
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} required className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Máximo de pessoas
        <select value={max} onChange={(e) => setMax(Number(e.target.value))} className={campo}>
          {[5, 6, 7, 8, 9, 10].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <p className="text-xs text-suave">A partir de 5 pessoas (bots contam). Com 5 ou 6, são 2 da Bancada Oculta; de 7 a 9, são 3; com 10, são 4.</p>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={!publica} onChange={(e) => setPublica(!e.target.checked)} className="mt-1 size-4 accent-marca" />
        <span>
          <span className="block font-bold">Só por link</span>
          <span className="block text-xs text-suave">A sala não aparece na lista; entra quem receber o link ou o código.</span>
        </span>
      </label>
      {erro && (
        <p role="alert" className="border-2 border-marca bg-marca-suave p-3 text-sm font-bold">
          {erro}
        </p>
      )}
      <Botao type="submit" variante="destaque" disabled={enviando}>
        {enviando ? "Criando…" : "Criar sessão"}
      </Botao>
    </form>
  );
}
