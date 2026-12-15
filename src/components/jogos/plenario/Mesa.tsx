"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TbCheck, TbClock, TbCopy, TbCrown, TbHandGrab, TbLogout, TbPointerFilled } from "react-icons/tb";
import { Avatar, FotosDeAvatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { jogarAction, lerVisaoAction, type Jogada } from "@/app/comunidade/jogos/acoes";
import { MIN_JOGADORES, type Visao } from "@/lib/jogos/plenario/motor";
import { useSalaAoVivo } from "../useSalaAoVivo";
import { CartaPauta, CartaResposta, VersoDaCarta } from "./Cartas";

// A mesa do Plenário do Absurdo. Tudo o que muda o jogo vai para o servidor (jogarAction); a mesa
// só mostra a visão que o servidor devolve. As mãozinhas andam pelo canal ao vivo, sem banco.

type Inicial = { visao: Visao; versao: number; fotos: Record<string, string> } | null;

/** Cores das mãozinhas, uma por lugar na mesa. */
const CORES = ["#d54a24", "#237a3b", "#8660c6", "#1f6690", "#b8860b", "#c9306e", "#0f7c7c", "#6e4429", "#55504e", "#2f4bd1"];

type ItemArrastado = { tipo: "mao"; id: number; texto: string } | { tipo: "resposta"; indice: number; textos: string[] };
type Arrasto = ItemArrastado & { x: number; y: number };

const LIMIAR_ARRASTO = 6;

export function Mesa({ salaId, codigo, nomeDaSala, eu, meuNome, inicial }: { salaId: string; codigo: string; nomeDaSala: string; eu: string; meuNome: string; inicial: Inicial }) {
  const router = useRouter();
  const [visao, setVisao] = useState<Visao | null>(inicial?.visao ?? null);
  const [fotos, setFotos] = useState<Record<string, string>>(inicial?.fotos ?? {});
  const versaoRef = useRef(inicial?.versao ?? -1);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDeEntrada, setErroDeEntrada] = useState<string | null>(null);
  const [ocupado, iniciarTransicao] = useTransition();
  const [selecao, setSelecao] = useState<number[]>([]);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [sobreAPauta, setSobreAPauta] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const mesaRef = useRef<HTMLDivElement>(null);
  const pautaRef = useRef<HTMLDivElement>(null);
  const arrastoRef = useRef<Arrasto | null>(null);

  const aplicarResposta = useCallback((r: { visao: Visao; versao: number; fotos: Record<string, string> }) => {
    if (r.versao < versaoRef.current) return;
    versaoRef.current = r.versao;
    setVisao(r.visao);
    setFotos(r.fotos);
  }, []);

  const buscando = useRef(false);
  const atualizar = useCallback(async () => {
    if (buscando.current) return;
    buscando.current = true;
    try {
      const r = await lerVisaoAction(salaId);
      if (r.ok) {
        if (r.status === "encerrada" || !r.visao.jogadores.some((j) => j.id === eu && j.ativo)) {
          router.refresh();
          return;
        }
        aplicarResposta(r);
      }
    } finally {
      buscando.current = false;
    }
  }, [salaId, eu, aplicarResposta, router]);

  const jogar = useCallback(
    (jogada: Jogada, depois?: () => void) => {
      setErro(null);
      iniciarTransicao(async () => {
        const r = await jogarAction(salaId, jogada);
        if (!r.ok) {
          setErro(r.erro);
          void atualizar();
          return;
        }
        aplicarResposta(r);
        depois?.();
      });
    },
    [salaId, aplicarResposta, atualizar],
  );

  // Entrar na sala ao abrir o link.
  const entrou = useRef(false);
  useEffect(() => {
    if (inicial || entrou.current) return;
    entrou.current = true;
    jogarAction(salaId, { tipo: "entrar" }).then((r) => {
      if (r.ok) aplicarResposta(r);
      else setErroDeEntrada(r.erro);
    });
  }, [inicial, salaId, aplicarResposta]);

  const { online, cursores, conectado, moverCursor } = useSalaAoVivo({
    salaId,
    eu,
    nome: meuNome,
    ligado: !!visao,
    aoMudarEstado: (versao) => {
      if (versao > versaoRef.current) void atualizar();
    },
  });

  // Sem o canal ao vivo (rede ruim), a mesa ainda se atualiza sozinha.
  useEffect(() => {
    if (!visao) return;
    const relogio = setInterval(() => document.visibilityState === "visible" && void atualizar(), conectado ? 20_000 : 4_000);
    return () => clearInterval(relogio);
  }, [visao, conectado, atualizar]);

  // Minha mãozinha: manda a posição relativa à mesa enquanto o ponteiro se mexe.
  useEffect(() => {
    if (!visao) return;
    const mover = (ev: PointerEvent) => {
      const caixa = mesaRef.current?.getBoundingClientRect();
      if (!caixa) return;
      const x = (ev.clientX - caixa.left) / caixa.width;
      const y = (ev.clientY - caixa.top) / caixa.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) moverCursor(null);
      else moverCursor({ x, y, segurando: !!arrastoRef.current });
    };
    const sair = () => moverCursor(null);
    window.addEventListener("pointermove", mover);
    document.addEventListener("pointerleave", sair);
    window.addEventListener("blur", sair);
    return () => {
      window.removeEventListener("pointermove", mover);
      document.removeEventListener("pointerleave", sair);
      window.removeEventListener("blur", sair);
    };
  }, [visao, moverCursor]);

  // Relógio da rodada.
  // Relógio só no navegador (no servidor a hora mudaria entre renderizações).
  const [agora, setAgora] = useState<number | null>(null);
  const prazo = visao?.rodada?.prazo ?? null;
  useEffect(() => {
    if (!prazo) return;
    const tique = () => setAgora(Date.now());
    const primeiro = setTimeout(tique, 0);
    const t = setInterval(tique, 1000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, [prazo]);
  const restante = prazo && agora ? Math.max(0, Math.ceil((prazo - agora) / 1000)) : null;

  const fase = visao?.fase;
  const rodada = visao?.rodada ?? null;
  const souRelator = !!rodada && rodada.relator === eu;
  const souAnfitriao = visao?.anfitriao === eu;
  const lacunas = rodada?.pauta.lacunas ?? 1;
  const possoResponder = fase === "respondendo" && !souRelator && !visao?.minhaJogada;
  const numero = rodada?.numero ?? 0;

  // Limpa a seleção quando a rodada muda ou quando a jogada foi aceita.
  const [rodadaDaSelecao, setRodadaDaSelecao] = useState(numero);
  if (rodadaDaSelecao !== numero) {
    setRodadaDaSelecao(numero);
    setSelecao([]);
  }

  // Tempo esgotado: o relator (um só, para não repetir) leva a mesa adiante.
  const avancouNa = useRef(0);
  useEffect(() => {
    if (fase === "respondendo" && souRelator && restante === 0 && avancouNa.current !== numero) {
      avancouNa.current = numero;
      jogar({ tipo: "avancar" });
    }
  }, [fase, souRelator, restante, numero, jogar]);

  // Resultado: depois de alguns segundos, quem criou a sala puxa a próxima rodada.
  const proximaNa = useRef(0);
  useEffect(() => {
    if (fase !== "resultado" || !souAnfitriao || proximaNa.current === numero) return;
    const t = setTimeout(() => {
      proximaNa.current = numero;
      jogar({ tipo: "proxima" });
    }, 8000);
    return () => clearTimeout(t);
  }, [fase, souAnfitriao, numero, jogar]);

  const enviarSelecao = useCallback(
    (cartas: number[]) => {
      jogar({ tipo: "jogar", cartas }, () => setSelecao([]));
    },
    [jogar],
  );

  const colocarNaPauta = useCallback(
    (id: number, enviarSeCompleto: boolean) => {
      setSelecao((s) => {
        if (s.includes(id)) return s.filter((c) => c !== id);
        const nova = [...s, id].slice(-lacunas);
        if (enviarSeCompleto && nova.length === lacunas) setTimeout(() => enviarSelecao(nova), 0);
        return nova;
      });
    },
    [lacunas, enviarSelecao],
  );

  // ---------- Arrastar (mouse e dedo) ----------

  const sobre = (x: number, y: number) => {
    const c = pautaRef.current?.getBoundingClientRect();
    return !!c && x >= c.left - 24 && x <= c.right + 24 && y >= c.top - 24 && y <= c.bottom + 24;
  };

  const comecarArrasto = (ev: React.PointerEvent, item: ItemArrastado) => {
    if (ev.button !== 0) return;
    const inicio = { x: ev.clientX, y: ev.clientY };
    let ativo = false;
    const mover = (e: PointerEvent) => {
      if (!ativo && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < LIMIAR_ARRASTO) return;
      ativo = true;
      const a: Arrasto = { ...item, x: e.clientX, y: e.clientY };
      arrastoRef.current = a;
      setArrasto(a);
      setSobreAPauta(sobre(e.clientX, e.clientY));
    };
    const soltar = (e: PointerEvent) => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      const a = arrastoRef.current;
      arrastoRef.current = null;
      setArrasto(null);
      setSobreAPauta(false);
      if (!ativo || !a || !sobre(e.clientX, e.clientY)) return;
      if (a.tipo === "mao") colocarNaPauta(a.id, true);
      else jogar({ tipo: "escolher", indice: a.indice });
    };
    const cancelar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      arrastoRef.current = null;
      setArrasto(null);
      setSobreAPauta(false);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
  };

  // Um clique que terminou um arrasto não deve contar como toque.
  const ignorarClique = useRef(false);
  useEffect(() => {
    if (arrasto) ignorarClique.current = true;
    else {
      const t = setTimeout(() => (ignorarClique.current = false), 50);
      return () => clearTimeout(t);
    }
  }, [arrasto]);

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/comunidade/jogos/sala/${codigo}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  // ---------- Telas ----------

  if (erroDeEntrada) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 border-2 border-marca bg-marca-suave p-5 text-sm">
        <p className="font-bold">{erroDeEntrada}</p>
        <Botao href="/comunidade/jogos" variante="secundario">
          Ver outras salas
        </Botao>
      </div>
    );
  }
  if (!visao) {
    return (
      <div role="status" className="border-2 border-borda bg-cartao p-8 text-center text-sm">
        Entrando na sala…
      </div>
    );
  }

  const ativos = visao.jogadores.filter((j) => j.ativo);
  const corDe = (id: string) => CORES[Math.max(0, visao.jogadores.findIndex((j) => j.id === id)) % CORES.length];
  const nomeDe = (id: string | null) => visao.jogadores.find((j) => j.id === id)?.nome ?? "Alguém";
  const textoDaCarta = (id: number) => visao.mao.find((c) => c.id === id)?.texto ?? visao.minhaJogada?.find((c) => c.id === id)?.texto ?? "";
  const vencedora = rodada?.respostas.find((r) => r.vencedora);
  const todasViradas = !!rodada && rodada.respostas.length > 0 && rodada.respostas.every((r) => r.textos);

  // O que aparece nas lacunas da pauta.
  const naPauta: (string | null)[] | null =
    vencedora?.textos ??
    (visao.minhaJogada ? visao.minhaJogada.map((c) => c.texto) : selecao.length ? selecao.map(textoDaCarta) : null);

  let aviso: string;
  if (fase === "saguao") aviso = ativos.length < MIN_JOGADORES ? `Esperando gente: precisa de pelo menos ${MIN_JOGADORES} pessoas.` : souAnfitriao ? "Todo mundo pronto? Comece a partida." : `Esperando ${nomeDe(visao.anfitriao)} começar.`;
  else if (fase === "respondendo")
    aviso = souRelator
      ? "Você é o relator desta rodada. Espere as respostas."
      : visao.minhaJogada
        ? "Resposta enviada. Esperando os outros."
        : lacunas > 1
          ? `Arraste ${lacunas} cartas até a pauta, na ordem das lacunas.`
          : "Arraste uma carta da sua mão até a pauta.";
  else if (fase === "julgando") aviso = souRelator ? (todasViradas ? "Arraste a melhor resposta até a pauta (ou toque em Aprovar)." : "Toque nas cartas para virar as respostas.") : `${nomeDe(rodada?.relator ?? null)} está lendo as respostas.`;
  else if (fase === "resultado") aviso = `${nomeDe(vencedora?.autor ?? null)} levou a rodada!`;
  else aviso = visao.campeao ? `${nomeDe(visao.campeao)} venceu o plenário!` : "Partida encerrada.";

  return (
    <FotosDeAvatar value={fotos}>
      <div ref={mesaRef} className="relative flex flex-col gap-4">
        {/* Cabeçalho da sala */}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-impacto text-3xl uppercase leading-none">{nomeDaSala}</h1>
          <button type="button" onClick={copiarLink} className="rotulo flex min-h-11 items-center gap-1 border-2 border-borda-forte px-3 text-[11px] font-bold hover:border-inverso">
            <TbCopy aria-hidden="true" /> {copiado ? "Link copiado!" : `Código ${codigo}`}
          </button>
          {restante !== null && fase === "respondendo" && (
            <span className={`rotulo flex min-h-11 items-center gap-1 px-3 text-[11px] font-bold ${restante <= 10 ? "bg-marca text-sobre-marca" : "bg-ouro text-sobre-ouro"}`} aria-live="off">
              <TbClock aria-hidden="true" /> {restante}s
            </span>
          )}
          <span className="rotulo ml-auto text-[10px] text-suave">
            Meta: {visao.config.pontosParaVencer} pontos{rodada ? ` · Rodada ${rodada.numero}` : ""}
          </span>
          <button
            type="button"
            onClick={() => jogar({ tipo: "sair" }, () => router.push("/comunidade/jogos"))}
            className="rotulo flex min-h-11 items-center gap-1 px-2 text-[11px] font-bold text-marca-texto hover:underline"
          >
            <TbLogout aria-hidden="true" /> Sair
          </button>
        </div>

        {/* Jogadores */}
        <ul className="flex flex-wrap gap-2" aria-label="Jogadores">
          {ativos.map((j) => {
            const estaOnline = online.has(j.id) || j.id === eu;
            return (
              <li key={j.id} className={`flex min-h-11 items-center gap-2 border-2 bg-cartao py-1 pl-1 pr-3 ${j.relator ? "border-inverso" : "border-borda"} ${estaOnline ? "" : "opacity-50"}`}>
                <span className="relative">
                  <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="md" />
                  <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border border-cartao" style={{ background: corDe(j.id) }} aria-hidden="true" />
                </span>
                <span className="text-sm font-bold">
                  {j.nome}
                  {j.id === eu && <span className="font-normal text-suave"> (você)</span>}
                </span>
                <span className="font-impacto text-lg leading-none" aria-label={`${j.pontos} pontos`}>
                  {j.pontos}
                </span>
                {j.relator && <span className="rotulo bg-inverso px-1.5 py-0.5 text-[9px] text-sobre-inverso">Relator</span>}
                {j.jogou && <TbCheck className="text-verde-texto" aria-label="já respondeu" />}
                {j.id === visao.anfitriao && <TbCrown className="text-suave" aria-label="criou a sala" />}
              </li>
            );
          })}
        </ul>

        <p role="status" className="border-l-4 border-marca pl-3 text-sm font-bold">
          {aviso}
        </p>
        {erro && (
          <p role="alert" className="border-2 border-marca bg-marca-suave p-3 text-sm font-bold">
            {erro}
          </p>
        )}

        {/* A mesa */}
        <div className="flex min-h-[22rem] flex-col gap-6 border-2 border-borda-forte bg-sutil p-4 md:flex-row md:items-start md:p-6">
          <div ref={pautaRef} className="flex shrink-0 flex-col items-center gap-3 self-center md:self-start">
            {rodada ? (
              <CartaPauta texto={rodada.pauta.texto} respostas={naPauta} alvo={sobreAPauta} rotulo={lacunas > 1 ? `Escolha ${lacunas}` : undefined} />
            ) : (
              <div className="flex h-64 w-48 flex-col items-center justify-center gap-2 border-2 border-dashed border-borda-forte p-4 text-center sm:h-72 sm:w-56">
                <span className="font-impacto text-3xl uppercase leading-none">Plenário do Absurdo</span>
                <span className="text-xs text-suave">{ativos.length} de {visao.config.maxJogadores} pessoas</span>
              </div>
            )}
            {possoResponder && selecao.length > 0 && (
              <div className="flex gap-2">
                {selecao.length === lacunas && (
                  <Botao variante="destaque" disabled={ocupado} onClick={() => enviarSelecao(selecao)}>
                    Enviar
                  </Botao>
                )}
                <Botao variante="secundario" onClick={() => setSelecao([])}>
                  Limpar
                </Botao>
              </div>
            )}
            {fase === "respondendo" && visao.minhaJogada && (
              <Botao variante="secundario" disabled={ocupado} onClick={() => jogar({ tipo: "recolher" })}>
                Recolher minha carta
              </Botao>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {fase === "saguao" && (
              <div className="flex flex-col items-start gap-3 text-sm">
                <p>Chame a turma: mande o link da sala ou o código <strong>{codigo}</strong>.</p>
                <p className="text-suave">Pacotes: {visao.config.pacotes.length} · Tempo: {visao.config.segundosPorRodada ? `${visao.config.segundosPorRodada}s por rodada` : "sem limite"}</p>
                {souAnfitriao && (
                  <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                    Começar partida
                  </Botao>
                )}
              </div>
            )}

            {rodada && fase !== "saguao" && (
              <ul className="flex flex-wrap gap-3" aria-label="Respostas na mesa">
                {rodada.respostas.length === 0 && fase === "respondendo" && <li className="text-sm text-suave">Ninguém respondeu ainda.</li>}
                {rodada.respostas.map((r) => {
                  const podeVirar = fase === "julgando" && souRelator && !r.textos;
                  const podeEscolher = fase === "julgando" && souRelator && todasViradas && !!r.textos;
                  return (
                    <li key={r.indice} className="flex flex-col items-center gap-1">
                      {r.textos ? (
                        <div
                          onPointerDown={podeEscolher ? (ev) => comecarArrasto(ev, { tipo: "resposta", indice: r.indice, textos: r.textos! }) : undefined}
                          className={`flex animate-[virar-carta_.35s_ease-out] gap-1 ${podeEscolher ? "cursor-grab touch-none" : ""} ${arrasto?.tipo === "resposta" && arrasto.indice === r.indice ? "opacity-30" : ""}`}
                        >
                          {r.textos.map((t, i) => (
                            <CartaResposta key={i} texto={t} destaque={r.vencedora} pequena />
                          ))}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!podeVirar || ocupado}
                          onClick={() => jogar({ tipo: "revelar", indice: r.indice })}
                          aria-label={podeVirar ? "Virar esta resposta" : "Resposta virada para baixo"}
                          className={podeVirar ? "cursor-pointer hover:-translate-y-1" : "cursor-default"}
                        >
                          <VersoDaCarta pequena quantidade={lacunas} />
                        </button>
                      )}
                      {r.autor && <span className={`rotulo text-[10px] ${r.vencedora ? "font-bold text-marca-texto" : "text-suave"}`}>{r.vencedora ? "★ " : ""}{nomeDe(r.autor)}</span>}
                      {podeEscolher && (
                        <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "escolher", indice: r.indice })} className="rotulo min-h-11 text-[11px] font-bold text-marca-texto underline">
                          Aprovar
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {fase === "resultado" && (
              <div className="flex flex-wrap items-center gap-3">
                <Botao variante="primario" disabled={ocupado} onClick={() => jogar({ tipo: "proxima" })}>
                  Próxima rodada
                </Botao>
                <span className="text-xs text-suave">A próxima rodada começa sozinha em instantes.</span>
              </div>
            )}

            {fase === "fim" && (
              <div className="flex flex-col items-start gap-3 border-2 border-inverso bg-ouro-suave p-4">
                <p className="font-impacto text-2xl uppercase">{visao.campeao ? `${nomeDe(visao.campeao)} venceu!` : "Fim de jogo"}</p>
                <ol className="text-sm">
                  {[...ativos].sort((a, b) => b.pontos - a.pontos).map((j) => (
                    <li key={j.id}>
                      {j.nome}: {j.pontos} {j.pontos === 1 ? "ponto" : "pontos"}
                    </li>
                  ))}
                </ol>
                {souAnfitriao ? (
                  <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                    Jogar de novo
                  </Botao>
                ) : (
                  <p className="text-xs text-suave">Esperando {nomeDe(visao.anfitriao)} começar outra.</p>
                )}
              </div>
            )}

            {(fase === "respondendo" || fase === "julgando") && souAnfitriao && (
              <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "avancar" })} className="rotulo self-start text-[10px] text-suave underline">
                {fase === "respondendo" ? "Não esperar mais e ir para o julgamento" : "Relator sumiu? Pular para a próxima rodada"}
              </button>
            )}
          </div>
        </div>

        {/* Minha mão */}
        {visao.mao.length > 0 && fase !== "saguao" && (
          <section aria-label="Sua mão" className="flex flex-col gap-2">
            <h2 className="rotulo text-[11px] text-suave">Sua mão{souRelator && fase === "respondendo" ? " · nesta rodada você julga" : ""}</h2>
            <ul className="flex flex-wrap gap-1.5">
              {visao.mao.map((c, i) => {
                const marcada = selecao.indexOf(c.id);
                const podeMexer = possoResponder && !ocupado;
                return (
                  <li key={c.id} style={{ transform: `rotate(${((i % 5) - 2) * 0.8}deg)` }}>
                    <button
                      type="button"
                      disabled={!podeMexer}
                      onPointerDown={podeMexer ? (ev) => comecarArrasto(ev, { tipo: "mao", id: c.id, texto: c.texto }) : undefined}
                      onClick={() => {
                        if (ignorarClique.current || !podeMexer) return;
                        colocarNaPauta(c.id, false);
                      }}
                      aria-pressed={marcada >= 0}
                      aria-label={`${c.texto}${marcada >= 0 ? ` (escolhida, lacuna ${marcada + 1})` : ""}`}
                      className={`relative block transition-transform disabled:cursor-default ${podeMexer ? "cursor-grab touch-none hover:-translate-y-2" : ""} ${marcada >= 0 ? "-translate-y-3" : ""} ${
                        arrasto?.tipo === "mao" && arrasto.id === c.id ? "opacity-30" : ""
                      }`}
                    >
                      <CartaResposta texto={c.texto} destaque={marcada >= 0} />
                      {marcada >= 0 && lacunas > 1 && <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-marca text-xs font-bold text-sobre-marca">{marcada + 1}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Mãozinhas dos outros jogadores */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Object.entries(cursores).map(([id, c]) => {
            const j = visao.jogadores.find((p) => p.id === id && p.ativo);
            if (!j) return null;
            const cor = corDe(id);
            return (
              <div key={id} className="absolute left-0 top-0 transition-[left,top] duration-75 ease-linear" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}>
                {c.segurando ? (
                  <div className="relative -translate-x-1/2 -translate-y-1/2">
                    <div className="h-16 w-12 -rotate-6 border-2 border-[#000001] bg-marca" />
                    <TbHandGrab size={26} className="absolute -bottom-2 -right-3" style={{ color: cor }} />
                  </div>
                ) : (
                  <TbPointerFilled size={22} style={{ color: cor }} className="drop-shadow-[0_0_1px_#fff]" />
                )}
                <span className="ml-4 block whitespace-nowrap px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: cor }}>
                  {j.nome.split(" ")[0]}
                </span>
              </div>
            );
          })}
        </div>

        {/* A carta que estou arrastando */}
        {arrasto && (
          <div className="pointer-events-none fixed left-0 top-0 z-50 -translate-x-1/2 -translate-y-1/2 rotate-3" style={{ left: arrasto.x, top: arrasto.y }}>
            {arrasto.tipo === "mao" ? (
              <CartaResposta texto={arrasto.texto} destaque />
            ) : (
              <div className="flex gap-1">
                {arrasto.textos.map((t, i) => (
                  <CartaResposta key={i} texto={t} destaque pequena />
                ))}
              </div>
            )}
          </div>
        )}

        <p className="rotulo text-[10px] text-suave">
          {conectado ? "Ao vivo" : "Reconectando…"} · <Link href="/comunidade/jogos" className="underline">Outras salas</Link>
        </p>
      </div>
    </FotosDeAvatar>
  );
}
