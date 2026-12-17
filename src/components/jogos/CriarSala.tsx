"use client";

import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/Botao";
import { criarSalaAction } from "@/app/comunidade/jogos/acoes";
import type { Pacote } from "@/lib/jogos/servidor";

const campo = "min-h-11 w-full border-2 border-borda-forte bg-cartao px-3 text-sm focus:border-inverso focus:outline-none";

/** Pacotes para maiores de 18 (marcados com "+18" no nome) começam desmarcados: quem cria a sala escolhe. */
const ehMaisDe18 = (p: Pacote) => p.nome.includes("+18");

/** Formulário de sala nova: nome, pacotes de cartas, pontos, tempo e lotação. */
export function CriarSala({ jogo, pacotes, nomePadrao }: { jogo: string; pacotes: Pacote[]; nomePadrao: string }) {
  const [nome, setNome] = useState(nomePadrao);
  const [marcados, setMarcados] = useState<string[]>(pacotes.filter((p) => !ehMaisDe18(p)).map((p) => p.slug));
  const [pontos, setPontos] = useState(7);
  const [tempo, setTempo] = useState<string>("");
  const [max, setMax] = useState(10);
  const [publica, setPublica] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const escolhidos = pacotes.filter((p) => marcados.includes(p.slug));
  const totalPautas = escolhidos.reduce((s, p) => s + p.pautas, 0);
  const totalRespostas = escolhidos.reduce((s, p) => s + p.respostas, 0);

  const alternar = (slug: string) => setMarcados((m) => (m.includes(slug) ? m.filter((s) => s !== slug) : [...m, slug]));

  const criar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await criarSalaAction({ jogo, nome, pacotes: marcados, pontosParaVencer: pontos, segundosPorRodada: tempo ? Number(tempo) : null, maxJogadores: max, publica });
      if (!r.ok) setErro(r.erro);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- carregamento completo, de propósito (largura da página no celular)
      else window.location.assign(`/comunidade/jogos/sala/${r.codigo}`);
    });
  };

  if (!pacotes.length) return <p className="border-2 border-dashed border-borda-forte p-5 text-sm">Nenhum pacote de cartas cadastrado ainda.</p>;

  return (
    <form onSubmit={criar} className="flex flex-col gap-5 border-2 border-inverso bg-cartao p-5">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Nome da sala
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} required className={campo} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Pacotes de cartas</legend>
        {pacotes.map((p) => (
          <label key={p.slug} className="flex cursor-pointer items-start gap-3 border-2 border-borda p-3 has-checked:border-inverso has-checked:bg-ouro-suave">
            <input type="checkbox" checked={marcados.includes(p.slug)} onChange={() => alternar(p.slug)} className="mt-1 size-4 accent-marca" />
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-bold">
                {p.nome.replace(/\s*\(\+18\)\s*/, "")}
                {ehMaisDe18(p) && <span className="rotulo bg-marca px-1.5 py-0.5 text-[9px] text-sobre-marca">+18</span>}
              </span>
              {p.descricao && <span className="block text-xs text-suave">{p.descricao}</span>}
              <span className="rotulo mt-1 block text-[10px] text-suave">
                {p.pautas} pautas · {p.respostas} respostas
              </span>
            </span>
          </label>
        ))}
        <p className="rotulo text-[10px] text-suave" aria-live="polite">
          No baralho: {totalPautas} pautas e {totalRespostas} respostas
        </p>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-bold">
          Pontos para vencer
          <select value={pontos} onChange={(e) => setPontos(Number(e.target.value))} className={campo}>
            {[3, 5, 7, 10, 15].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Tempo para responder
          <select value={tempo} onChange={(e) => setTempo(e.target.value)} className={campo}>
            <option value="">Sem limite</option>
            <option value="60">60 segundos</option>
            <option value="90">90 segundos</option>
            <option value="120">2 minutos</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Máximo de pessoas
          <select value={max} onChange={(e) => setMax(Number(e.target.value))} className={campo}>
            {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>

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
      <Botao type="submit" variante="destaque" disabled={enviando || !marcados.length}>
        {enviando ? "Criando…" : "Criar sala"}
      </Botao>
    </form>
  );
}
