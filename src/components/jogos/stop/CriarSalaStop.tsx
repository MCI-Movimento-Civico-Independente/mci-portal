"use client";

import { useState, useTransition } from "react";
import { TbPlus, TbX } from "react-icons/tb";
import { Botao } from "@/components/ui/Botao";
import { criarSalaStopAction } from "@/app/comunidade/jogos/acoes-stop";
import { LETRAS, LETRAS_DIFICEIS, MAX_TEMAS, MIN_TEMAS, TEMAS_PADRAO } from "@/lib/jogos/stop/motor";

const campo = "min-h-11 w-full border-2 border-borda-forte bg-cartao px-3 text-sm focus:border-inverso focus:outline-none";
const chip = "flex min-h-10 items-center gap-1 border-2 px-3 text-sm font-bold";

/** Formulário de sala nova do Stop: temas (escolhidos ou sorteados, e os próprios), letras, tempos. */
export function CriarSalaStop({ nomePadrao }: { nomePadrao: string }) {
  const [nome, setNome] = useState(nomePadrao);
  const [modo, setModo] = useState<"fixos" | "sorteio">("fixos");
  const [lista, setLista] = useState<string[]>(TEMAS_PADRAO);
  const [marcados, setMarcados] = useState<string[]>(TEMAS_PADRAO.slice(0, 8));
  const [novoTema, setNovoTema] = useState("");
  const [quantos, setQuantos] = useState(8);
  const [letras, setLetras] = useState<string[]>(LETRAS.filter((l) => !LETRAS_DIFICEIS.includes(l)));
  const [rodadas, setRodadas] = useState(5);
  const [tempo, setTempo] = useState(90);
  const [votacao, setVotacao] = useState(60);
  const [max, setMax] = useState(10);
  const [publica, setPublica] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const alternar = (t: string) => setMarcados((m) => (m.includes(t) ? m.filter((x) => x !== t) : [...m, t]));
  const alternarLetra = (l: string) => setLetras((s) => (s.includes(l) ? s.filter((x) => x !== l) : [...s, l]));
  const adicionarTema = () => {
    const t = novoTema.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!t) return;
    if (!lista.some((x) => x.toLowerCase() === t.toLowerCase())) setLista((l) => [...l, t]);
    setMarcados((m) => (m.some((x) => x.toLowerCase() === t.toLowerCase()) ? m : [...m, t]));
    setNovoTema("");
  };
  const tirarTema = (t: string) => {
    setLista((l) => l.filter((x) => x !== t));
    setMarcados((m) => m.filter((x) => x !== t));
  };
  const proprios = lista.filter((t) => !TEMAS_PADRAO.includes(t));

  const criar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await criarSalaStopAction({
        nome,
        publica,
        config: { maxJogadores: max, rodadas, segundosPorRodada: tempo, segundosDeVotacao: votacao, modoDosTemas: modo, temas: marcados, quantosTemas: quantos, letras },
      });
      if (!r.ok) setErro(r.erro);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- carregamento completo, de propósito (largura da página no celular)
      else window.location.assign(`/comunidade/jogos/sala/${r.codigo}`);
    });
  };

  const temasOk = modo === "fixos" ? marcados.length >= MIN_TEMAS && marcados.length <= MAX_TEMAS : marcados.length >= quantos;

  return (
    <form onSubmit={criar} className="flex flex-col gap-5 border-2 border-inverso bg-cartao p-5">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Nome da sala
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} required className={campo} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Temas</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["fixos", "Eu escolho", "Os mesmos temas em toda rodada."],
              ["sorteio", "Sortear", "A cada rodada, sorteia da lista marcada."],
            ] as const
          ).map(([v, t, d]) => (
            <label key={v} className="flex cursor-pointer flex-col gap-0.5 border-2 border-borda p-3 text-sm has-checked:border-inverso has-checked:bg-ouro-suave">
              <span className="flex items-center gap-2 font-bold">
                <input type="radio" name="modo" checked={modo === v} onChange={() => setModo(v)} className="size-4 accent-marca" />
                {t}
              </span>
              <span className="text-xs text-suave">{d}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {lista.map((t) => {
            const on = marcados.includes(t);
            return (
              <span key={t} className={`${chip} ${on ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte"}`}>
                <button type="button" onClick={() => alternar(t)} aria-pressed={on} className="min-h-9">
                  {t}
                </button>
                {proprios.includes(t) && (
                  <button type="button" onClick={() => tirarTema(t)} aria-label={`Tirar o tema ${t}`} className="-mr-1 flex size-7 items-center justify-center">
                    <TbX aria-hidden="true" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            value={novoTema}
            onChange={(e) => setNovoTema(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionarTema();
              }
            }}
            maxLength={40}
            placeholder="Tema seu, ex.: Coisa que tem na geladeira"
            className={campo}
            aria-label="Novo tema"
          />
          <Botao type="button" variante="secundario" onClick={adicionarTema}>
            <TbPlus aria-hidden="true" /> Pôr
          </Botao>
        </div>
        {modo === "sorteio" && (
          <label className="flex items-center gap-2 text-sm font-bold">
            Temas por rodada
            <select value={quantos} onChange={(e) => setQuantos(Number(e.target.value))} className={`${campo} w-24`}>
              {Array.from({ length: MAX_TEMAS - MIN_TEMAS + 1 }, (_, i) => i + MIN_TEMAS).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <p className="rotulo text-[10px] text-suave" aria-live="polite">
          {modo === "fixos" ? `${marcados.length} temas marcados (de ${MIN_TEMAS} a ${MAX_TEMAS})` : `Sorteio entre ${marcados.length} temas marcados`}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Letras da partida</legend>
        <div className="flex flex-wrap gap-1">
          {LETRAS.map((l) => {
            const on = letras.includes(l);
            return (
              <button key={l} type="button" onClick={() => alternarLetra(l)} aria-pressed={on} aria-label={`Letra ${l}${on ? "" : " (fora)"}`} className={`size-10 border-2 font-impacto text-xl ${on ? "border-inverso bg-inverso text-sobre-inverso" : "border-borda-forte text-suave line-through"}`}>
                {l}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-suave">Toque para tirar letras difíceis. K, Q, W, X, Y e Z começam fora.</p>
      </fieldset>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm font-bold">
          Rodadas
          <select value={rodadas} onChange={(e) => setRodadas(Number(e.target.value))} className={campo}>
            {[3, 5, 7, 10].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Tempo da rodada
          <select value={tempo} onChange={(e) => setTempo(Number(e.target.value))} className={campo}>
            {[60, 90, 120, 180].map((n) => (
              <option key={n} value={n}>{n < 120 ? `${n} s` : `${n / 60} min`}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Tempo de votação
          <select value={votacao} onChange={(e) => setVotacao(Number(e.target.value))} className={campo}>
            {[30, 60, 90, 120].map((n) => (
              <option key={n} value={n}>{n < 120 ? `${n} s` : "2 min"}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Pessoas
          <select value={max} onChange={(e) => setMax(Number(e.target.value))} className={campo}>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>até {n}</option>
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
      <Botao type="submit" variante="destaque" disabled={enviando || !temasOk || letras.length < rodadas}>
        {enviando ? "Criando…" : "Criar sala"}
      </Botao>
    </form>
  );
}
