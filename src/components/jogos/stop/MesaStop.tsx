"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TbArrowLeft, TbCheck, TbClock, TbCopy, TbCrown, TbHandStop, TbMaximize, TbMinimize, TbRobot, TbUsers, TbVolume, TbVolumeOff, TbX } from "react-icons/tb";
import { Avatar, FotosDeAvatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { jogarStopAction, lerVisaoStopAction, type JogadaStop } from "@/app/comunidade/jogos/acoes-stop";
import { comecaCom, MIN_JOGADORES, normalizar, respostaValida, TAMANHO_DA_RESPOSTA, type Visao } from "@/lib/jogos/stop/motor";
import { REACOES, useSalaAoVivo } from "../useSalaAoVivo";
import { Maozinhas, type DonoDaMao } from "../Maozinhas";
import { FELTROS, PlacaDoLugar, SalaDeJogos, TampoDaMesa } from "../Ambiente";
import { definirMudo, destravarAudio, estaMudo, tocar } from "../sons";

// A mesa do Stop: a mesma sala de jogos, com feltro roxo. Na mesa, a letra da rodada e os lugares
// (com os pontos). Ao lado (ou embaixo, no celular), a folha: os temas para preencher e,
// depois do STOP, as respostas de todo mundo para anular as que não valem.

type Inicial = { visao: Visao; versao: number; fotos: Record<string, string> } | null;

const CORES = ["#d54a24", "#2f8f4e", "#8660c6", "#1f6690", "#b8860b", "#c9306e", "#0f7c7c", "#8a5a3b", "#55504e", "#2f4bd1"];

/** Palco da mesa (só a mesa; a folha fica fora dele). */
const PALCO = { w: 900, h: 700, mesa: { left: 40, top: 30, width: 820, height: 640 }, inclinacao: 24, perspectiva: 1600 };

const SEGUNDOS_PARA_PROXIMA = 8;

function sairPara(url: string) {
  window.location.assign(url);
}

const ehCelular = () => window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 1024;
const semAssinatura = () => () => {};
const LARGURA_VIRTUAL = 1024;
const assinarTamanho = (avisar: () => void) => {
  window.addEventListener("resize", avisar);
  return () => window.removeEventListener("resize", avisar);
};
const lerEncolhimento = () => (ehCelular() && window.innerWidth < LARGURA_VIRTUAL ? window.innerWidth / LARGURA_VIRTUAL : 1);
const lerAlturaDaJanela = () => window.innerHeight;
const AUMENTO = { cabecalho: 1.6, folha: 1.6, placar: 1.45 };

export function MesaStop({ salaId, codigo, nomeDaSala, eu, meuNome, inicial, voltar = "/comunidade/jogos" }: { salaId: string; codigo: string; nomeDaSala: string; eu: string; meuNome: string; inicial: Inicial; voltar?: string }) {
  const router = useRouter();
  const [visao, setVisao] = useState<Visao | null>(inicial?.visao ?? null);
  const [fotos, setFotos] = useState<Record<string, string>>(inicial?.fotos ?? {});
  const versaoRef = useRef(inicial?.versao ?? -1);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDeEntrada, setErroDeEntrada] = useState<string | null>(null);
  const [ocupado, iniciarTransicao] = useTransition();
  const [copiado, setCopiado] = useState(false);
  const [placarAberto, setPlacarAberto] = useState(false);
  const telaRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<HTMLDivElement>(null);
  const lugaresRef = useRef<Record<string, { x: number; y: number }>>({});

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
      const r = await lerVisaoStopAction(salaId);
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
    (jogada: JogadaStop, depois?: () => void) => {
      setErro(null);
      iniciarTransicao(async () => {
        const r = await jogarStopAction(salaId, jogada);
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

  const jogarEmSilencio = useCallback(
    async (jogada: JogadaStop) => {
      const r = await jogarStopAction(salaId, jogada);
      if (r.ok) aplicarResposta(r);
      else void atualizar();
    },
    [salaId, aplicarResposta, atualizar],
  );

  useEffect(() => {
    if (!erro) return;
    const t = setTimeout(() => setErro(null), 5000);
    return () => clearTimeout(t);
  }, [erro]);

  const entrou = useRef(false);
  useEffect(() => {
    if (inicial || entrou.current) return;
    entrou.current = true;
    jogarStopAction(salaId, { tipo: "entrar" }).then((r) => {
      if (r.ok) aplicarResposta(r);
      else setErroDeEntrada(r.erro);
    });
  }, [inicial, salaId, aplicarResposta]);

  const temVisao = !!visao;
  const visaoRef = useRef(visao);
  useEffect(() => {
    visaoRef.current = visao;
  }, [visao]);

  // Reações
  const [reacoes, setReacoes] = useState<{ chave: number; emoji: string; nome: string; cor: string; x: number; y: number }[]>([]);
  const proximaReacao = useRef(0);
  const mostrarReacao = useCallback(
    (id: string, emoji: string) => {
      const v = visaoRef.current;
      const i = Math.max(0, v?.jogadores.findIndex((j) => j.id === id) ?? 0);
      const j = v?.jogadores[i];
      const nome = id === eu ? "Você" : j ? (j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0]) : "Alguém";
      const chave = ++proximaReacao.current;
      setReacoes((r) => [...r.slice(-11), { chave, emoji, nome, cor: CORES[i % CORES.length], x: 8 + Math.random() * 78, y: 18 + Math.random() * 52 }]);
      setTimeout(() => setReacoes((r) => r.filter((x) => x.chave !== chave)), 3200);
    },
    [eu],
  );

  const { online, maos, conectado, moverCursor, reagir } = useSalaAoVivo({
    salaId,
    eu,
    nome: meuNome,
    ligado: temVisao,
    aoMudarEstado: (versao) => {
      if (versao > versaoRef.current) void atualizar();
    },
    aoReagir: mostrarReacao,
  });
  const enviarReacao = (emoji: string) => {
    if (reagir(emoji)) mostrarReacao(eu, emoji);
  };

  useEffect(() => {
    if (!temVisao) return;
    const relogio = setInterval(() => document.visibilityState === "visible" && void atualizar(), conectado ? 20_000 : 4_000);
    return () => clearInterval(relogio);
  }, [temVisao, conectado, atualizar]);

  const celular = useSyncExternalStore(semAssinatura, ehCelular, () => false);
  const encolhimento = useSyncExternalStore(assinarTamanho, lerEncolhimento, () => 1);
  const alturaDaJanela = useSyncExternalStore(assinarTamanho, lerAlturaDaJanela, () => 800);
  const topo = celular ? Math.round(56 * AUMENTO.cabecalho) : 56;

  // ---------- Palco da mesa ----------

  const [escala, setEscala] = useState(0.5);
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const medir = () => setEscala(Math.max(0.15, Math.min(area.offsetWidth / PALCO.w, area.offsetHeight / PALCO.h)));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(area);
    return () => ro.disconnect();
  }, [temVisao]);

  const noPalco = useCallback((c: DOMRect | undefined) => {
    const p = palcoRef.current?.getBoundingClientRect();
    if (!c || !p) return null;
    return { x: (c.left + c.width / 2 - p.left) / p.width, y: (c.top + c.height / 2 - p.top) / p.height };
  }, []);

  useEffect(() => {
    const p = palcoRef.current;
    if (!p) return;
    const t = setTimeout(() => {
      const lugares: Record<string, { x: number; y: number }> = {};
      p.querySelectorAll<HTMLElement>("[data-lugar]").forEach((el) => {
        const pos = noPalco(el.getBoundingClientRect());
        if (pos) lugares[el.dataset.lugar!] = pos;
      });
      lugaresRef.current = lugares;
    }, 50);
    return () => clearTimeout(t);
  }, [visao, escala, noPalco]);

  useEffect(() => {
    if (!temVisao) return;
    const mover = (ev: PointerEvent) => {
      const c = palcoRef.current?.getBoundingClientRect();
      if (!c) return;
      const x = (ev.clientX - c.left) / c.width;
      const y = (ev.clientY - c.top) / c.height;
      if (x < -0.03 || x > 1.03 || y < -0.03 || y > 1.06) moverCursor(null);
      else moverCursor({ x, y, segurando: false });
    };
    const sair = () => moverCursor(null);
    window.addEventListener("pointermove", mover, { passive: true });
    document.addEventListener("pointerleave", sair);
    window.addEventListener("blur", sair);
    return () => {
      window.removeEventListener("pointermove", mover);
      document.removeEventListener("pointerleave", sair);
      window.removeEventListener("blur", sair);
    };
  }, [temVisao, moverCursor]);

  // ---------- Rodada ----------

  const fase = visao?.fase;
  const rodada = visao?.rodada ?? null;
  const souAnfitriao = visao?.anfitriao === eu;
  const chaveDaRodada = visao && rodada ? `${visao.partida}:${rodada.numero}` : "";

  // Minha folha (local enquanto escrevo; volta da folha guardada no servidor se a página recarregar).
  const [folha, setFolha] = useState<string[]>(() => rodada?.minhaFolha ?? []);
  const [rodadaDaFolha, setRodadaDaFolha] = useState(chaveDaRodada);
  if (rodadaDaFolha !== chaveDaRodada) {
    setRodadaDaFolha(chaveDaRodada);
    setFolha(rodada?.minhaFolha ?? rodada?.temas.map(() => "") ?? []);
  }
  const folhaRef = useRef(folha);
  useEffect(() => {
    folhaRef.current = folha;
  }, [folha]);

  // Relógio
  const [agora, setAgora] = useState<number | null>(null);
  const prazo = rodada?.prazo ?? null;
  useEffect(() => {
    if (!prazo) return;
    const tique = () => setAgora(Date.now());
    const primeiro = setTimeout(tique, 0);
    const t = setInterval(tique, 500);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, [prazo]);
  const restante = prazo && agora ? Math.max(0, Math.ceil((prazo - agora) / 1000)) : null;

  // Guarda um rascunho da folha de vez em quando (se a rede cair, o que foi escrito não se perde).
  const ultimaEnviada = useRef("");
  useEffect(() => {
    if (fase !== "escrevendo") return;
    const t = setInterval(() => {
      const atual = JSON.stringify(folhaRef.current);
      if (atual === ultimaEnviada.current || !folhaRef.current.some(Boolean)) return;
      ultimaEnviada.current = atual;
      void jogarStopAction(salaId, { tipo: "entregar", respostas: folhaRef.current });
    }, 15_000);
    return () => clearInterval(t);
  }, [fase, chaveDaRodada, salaId]);

  // STOP de alguém (ou tempo acabando): entrego a folha na hora.
  const entregueNa = useRef("");
  useEffect(() => {
    if (fase !== "entregando" || entregueNa.current === chaveDaRodada || rodada?.quemParou === eu) return;
    entregueNa.current = chaveDaRodada;
    void jogarEmSilencio({ tipo: "entregar", respostas: folhaRef.current });
  }, [fase, chaveDaRodada, rodada?.quemParou, eu, jogarEmSilencio]);

  // Tempo esgotado: quem criou a sala leva a partida adiante; se a tela dele sumiu, os outros, um pouco depois.
  useEffect(() => {
    if (!prazo || (fase !== "escrevendo" && fase !== "entregando" && fase !== "votacao")) return;
    const folga = souAnfitriao ? 400 : 3000 + Math.random() * 2000;
    const t = setTimeout(() => void jogarEmSilencio({ tipo: "avancar" }), Math.max(0, prazo - Date.now()) + folga);
    return () => clearTimeout(t);
  }, [fase, prazo, souAnfitriao, jogarEmSilencio]);

  // Resultado: a próxima rodada começa sozinha.
  const [contagem, setContagem] = useState<number | null>(null);
  useEffect(() => {
    if (fase !== "resultado") return;
    const inicio = Date.now();
    const tique = () => setContagem(Math.max(0, Math.ceil((inicio + SEGUNDOS_PARA_PROXIMA * 1000 - Date.now()) / 1000)));
    const primeiro = setTimeout(tique, 0);
    const relogio = setInterval(tique, 250);
    const proxima = setTimeout(() => void jogarEmSilencio({ tipo: "proxima" }), (souAnfitriao ? SEGUNDOS_PARA_PROXIMA : SEGUNDOS_PARA_PROXIMA * 2 + Math.random() * 3) * 1000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(relogio);
      clearTimeout(proxima);
      setContagem(null);
    };
  }, [fase, chaveDaRodada, souAnfitriao, jogarEmSilencio]);

  // ---------- Sons ----------

  const [mudo, setMudo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMudo(estaMudo()), 0);
    return () => clearTimeout(t);
  }, []);
  const alternarSom = () => {
    destravarAudio();
    definirMudo(!mudo);
    setMudo(!mudo);
    if (mudo) tocar("virar");
  };
  const anterior = useRef<Visao | null>(null);
  useEffect(() => {
    const a = anterior.current;
    anterior.current = visao;
    if (!a || !visao) return;
    if (visao.fase === "fim" && a.fase !== "fim") tocar("fanfarra");
    else if (visao.fase === "resultado" && a.fase !== "resultado") tocar("ponto");
    else if (visao.fase === "escrevendo" && visao.rodada?.numero !== a.rodada?.numero) tocar("embaralhar");
    else if (visao.fase === "entregando" && a.fase === "escrevendo") tocar("minhaVitoria");
    else if (visao.fase === "votacao" && a.fase !== "votacao") tocar("virar");
    else if (visao.jogadores.filter((j) => j.ativo).length > a.jogadores.filter((j) => j.ativo).length) tocar("entrou");
  }, [visao]);
  useEffect(() => {
    if (fase === "escrevendo" && restante !== null && restante > 0 && restante <= 5) tocar("tique");
  }, [fase, restante]);

  // ---------- Barra ----------

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/jogar/${codigo}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };
  const [telaCheia, setTelaCheia] = useState(false);
  const [podeTelaCheia, setPodeTelaCheia] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPodeTelaCheia(!!document.documentElement.requestFullscreen), 0);
    const mudou = () => setTelaCheia(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", mudou);
    return () => {
      clearTimeout(t);
      document.removeEventListener("fullscreenchange", mudou);
    };
  }, []);
  const alternarTelaCheia = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void telaRef.current?.requestFullscreen().catch(() => undefined);
  };

  const listaDeJogadores = visao?.jogadores;
  const donos = useMemo(() => {
    const d: Record<string, DonoDaMao> = {};
    (listaDeJogadores ?? []).forEach((j, i) => {
      if (j.ativo && j.id !== eu) d[j.id] = { nome: j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0], cor: CORES[i % CORES.length] };
    });
    return d;
  }, [listaDeJogadores, eu]);

  // ---------- Telas ----------

  if (erroDeEntrada) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 border-2 border-marca bg-marca-suave p-5 text-sm">
        <p className="font-bold">{erroDeEntrada}</p>
        <Botao href={voltar} variante="secundario">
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
  const nomeDe = (id: string | null) => (id === eu ? "Você" : (visao.jogadores.find((j) => j.id === id)?.nome ?? "Alguém"));
  const curto = (j: { id: string; nome: string; bot: boolean }) => (j.id === eu ? "Você" : j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0]);
  const emPe = celular;
  const letra = rodada?.letra ?? null;
  const tudoPreenchido = !!rodada && folha.length === rodada.temas.length && folha.every((f) => f.trim());
  const pontosDaRodada = (id: string) => (rodada?.pontos?.[id] ?? []).reduce((s, p) => s + p, 0);
  const euPronto = !!visao.jogadores.find((j) => j.id === eu)?.pronto;

  const minhaPosicao = Math.max(0, ativos.findIndex((j) => j.id === eu));
  const lugares = ativos.map((j, i) => {
    const angulo = Math.PI / 2 + (2 * Math.PI * (i - minhaPosicao)) / Math.max(ativos.length, 1);
    return { j, x: 50 + 42 * Math.cos(angulo), y: 50 + 45 * Math.sin(angulo) };
  });

  let aviso: string;
  if (fase === "saguao") aviso = ativos.length < MIN_JOGADORES ? `Esperando gente: precisa de pelo menos ${MIN_JOGADORES} pessoas.` : souAnfitriao ? "Todo mundo pronto? Comece a partida." : `Esperando ${nomeDe(visao.anfitriao)} começar.`;
  else if (fase === "escrevendo") aviso = `Letra ${letra}. Preencha tudo e peça STOP!`;
  else if (fase === "entregando") aviso = rodada?.quemParou ? `${nomeDe(rodada.quemParou)} pediu STOP! Recolhendo as folhas…` : "Tempo esgotado! Recolhendo as folhas…";
  else if (fase === "votacao") aviso = euPronto ? `Esperando ${ativos.filter((j) => !j.pronto).length} pessoas terminarem este tema.` : `Conferindo ${rodada?.temas[rodada.temaAtual] ?? ""}: anule as respostas que não valem.`;
  else if (fase === "resultado") aviso = `Fim da rodada ${rodada?.numero}.`;
  else aviso = visao.campeao ? `${nomeDe(visao.campeao)} venceu o Stop!` : "Partida encerrada.";

  const placar = (
    <ul className="flex flex-col gap-1" aria-label="Jogadores">
      {[...ativos]
        .sort((a, b) => b.pontos - a.pontos)
        .map((j) => {
          const estaOnline = online.has(j.id) || j.id === eu || j.bot;
          return (
            <li key={j.id} className={`flex min-h-10 items-center gap-2 bg-black/55 py-1 pl-1 pr-2 text-white ${estaOnline ? "" : "opacity-50"}`} style={{ boxShadow: `inset 4px 0 0 ${corDe(j.id)}` }}>
              <span className="ml-1.5">
                <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="md" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {j.nome}
                {j.id === eu && <span className="font-normal text-white/60"> (você)</span>}
              </span>
              {fase === "votacao" && j.pronto && <TbCheck className="text-[#7ee29a]" aria-label="terminou de conferir" />}
              {j.id === visao.anfitriao && <TbCrown className="text-ouro" aria-label="criou a sala" />}
              {j.bot && <TbRobot className="text-white/70" aria-label="bot" />}
              <span className="font-impacto text-xl leading-none" aria-label={`${j.pontos} pontos`}>
                {j.pontos}
              </span>
              {j.bot && souAnfitriao && (fase === "saguao" || fase === "fim") && (
                <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "removerBot", id: j.id })} aria-label={`Tirar ${j.nome}`} className="-mr-1 flex size-8 items-center justify-center text-white/60 hover:text-white">
                  <TbX aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
    </ul>
  );

  // ---------- A folha ----------

  const respostasDosOutros = (t: number) =>
    ativos
      .filter((j) => rodada?.folhas?.[j.id])
      .map((j) => {
        const texto = rodada!.folhas![j.id][t] ?? "";
        const chave = `${t}:${j.id}`;
        const contra = rodada!.anuladas[chave] ?? [];
        const vazia = !texto;
        const letraErrada = !vazia && !comecaCom(texto, rodada!.letra);
        const anuleiEu = contra.includes(eu);
        const valida = rodada!.folhas ? respostaValida(visao, { ...rodada!, respostas: rodada!.folhas, prontos: [], pontos: null }, t, j.id) : false;
        const repetida = valida && ativos.some((o) => o.id !== j.id && rodada!.folhas![o.id]?.[t] && normalizar(rodada!.folhas![o.id][t]) === normalizar(texto));
        return { j, texto, contra, vazia, letraErrada, anuleiEu, valida, repetida, pts: rodada!.pontos?.[j.id]?.[t] ?? null };
      });

  let folhaConteudo: React.ReactNode;
  if (fase === "saguao" || fase === "fim" || !rodada) {
    folhaConteudo = (
      <div className="flex flex-col gap-3">
        {fase === "fim" ? (
          <>
            <p className="font-impacto text-4xl uppercase leading-none">{visao.campeao ? `${nomeDe(visao.campeao)} venceu!` : "Fim de jogo"}</p>
            <ol className="text-sm">
              {[...ativos]
                .sort((a, b) => b.pontos - a.pontos)
                .map((j, i) => (
                  <li key={j.id} className="flex justify-between border-b border-[#000001]/15 py-1.5">
                    <span>
                      {i + 1}. {j.nome}
                    </span>
                    <strong>{j.pontos} pontos</strong>
                  </li>
                ))}
            </ol>
            {souAnfitriao ? (
              <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                Jogar de novo
              </Botao>
            ) : (
              <p className="text-xs text-[#5e5452]">Esperando {nomeDe(visao.anfitriao)} começar outra.</p>
            )}
          </>
        ) : (
          <>
            <p className="font-impacto text-4xl uppercase leading-none">{ativos.length < MIN_JOGADORES ? "Chame a turma" : "Mesa pronta"}</p>
            <p className="text-sm">
              Mande o link ou o código <strong>{codigo}</strong>. {ativos.length} de {visao.config.maxJogadores} lugares ocupados.
            </p>
            <p className="text-xs text-[#5e5452]">
              {visao.config.rodadas} rodadas · {visao.config.segundosPorRodada}s para escrever · {visao.config.segundosDeVotacao}s para conferir ·{" "}
              {visao.config.modoDosTemas === "sorteio" ? `${visao.config.quantosTemas} temas sorteados por rodada` : `${visao.config.temas.length} temas`} · letras: {visao.config.letras.join(" ")}
            </p>
            <div className="flex flex-wrap gap-1">
              {visao.config.temas.map((t) => (
                <span key={t} className="border border-[#000001]/30 px-2 py-0.5 text-xs font-bold">
                  {t}
                </span>
              ))}
            </div>
            {souAnfitriao && (
              <div className="flex flex-wrap gap-2">
                <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                  Começar partida
                </Botao>
                {ativos.length < visao.config.maxJogadores && (
                  <Botao variante="secundario" className="border-[#000001]! text-[#000001]! hover:bg-[#000001]! hover:text-[#f4efe3]!" disabled={ocupado} onClick={() => jogar({ tipo: "adicionarBot" })}>
                    <TbRobot aria-hidden="true" /> Pôr um bot
                  </Botao>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  } else if (fase === "escrevendo" || fase === "entregando") {
    const travada = fase === "entregando";
    folhaConteudo = (
      <form
        className="flex flex-col gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (tudoPreenchido && !travada) jogar({ tipo: "parar", respostas: folha });
        }}
      >
        {rodada.temas.map((t, i) => {
          const v = folha[i] ?? "";
          const errada = !!v.trim() && !comecaCom(v, rodada.letra);
          return (
            <label key={`${t}-${i}`} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-2 border-b border-[#1f6690]/25 pb-1.5">
              <span className="truncate text-sm font-bold">{t}</span>
              <input
                value={v}
                disabled={travada}
                maxLength={TAMANHO_DA_RESPOSTA}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                onChange={(e) => {
                  const nova = [...folha];
                  nova[i] = e.target.value;
                  setFolha(nova);
                }}
                placeholder={`${rodada.letra}…`}
                className={`min-h-10 w-full border-2 bg-white/70 px-2 font-mono text-[15px] focus:bg-white focus:outline-none ${errada ? "border-marca" : "border-[#000001]/25 focus:border-[#000001]"}`}
                aria-invalid={errada || undefined}
              />
            </label>
          );
        })}
        <button
          type="submit"
          disabled={!tudoPreenchido || travada || ocupado}
          className="mt-2 flex min-h-14 items-center justify-center gap-2 border-2 border-[#000001] bg-marca font-impacto text-3xl uppercase text-[#000001] shadow-[0_5px_0_#000001] transition-transform active:translate-y-1 active:shadow-none disabled:bg-[#d8cfc0] disabled:text-[#7a7060] disabled:shadow-none"
        >
          <TbHandStop aria-hidden="true" /> {travada ? "Stop!" : tudoPreenchido ? "Stop!" : "Preencha tudo para pedir Stop"}
        </button>
      </form>
    );
  } else {
    // Votação, resultado
    folhaConteudo = (
      <div className="flex flex-col gap-4">
        {fase === "resultado" && (
          <ol className="text-sm">
            {[...ativos]
              .sort((a, b) => b.pontos - a.pontos)
              .map((j) => (
                <li key={j.id} className="flex justify-between border-b border-[#000001]/15 py-1">
                  <span>{j.nome}</span>
                  <span>
                    <span className="text-[#2f8f4e]">+{pontosDaRodada(j.id)}</span> · <strong>{j.pontos}</strong>
                  </span>
                </li>
              ))}
          </ol>
        )}
        {rodada.temas.map((t, i) => (fase === "votacao" && i !== rodada.temaAtual ? null : (
          <section key={`${t}-${i}`} className="flex flex-col gap-1">
            {fase === "votacao" ? (
              <div className="flex flex-col gap-1">
                <span className="rotulo text-[11px] text-[#5e5452]">
                  Tema {i + 1} de {rodada.temas.length}
                </span>
                <h3 className="font-impacto text-3xl uppercase leading-none">
                  {t} · {rodada.letra}
                </h3>
                <div className="flex gap-1" aria-hidden="true">
                  {rodada.temas.map((_, k) => (
                    <span key={k} className={`h-1.5 flex-1 ${k < i ? "bg-[#000001]" : k === i ? "bg-marca" : "bg-[#000001]/15"}`} />
                  ))}
                </div>
              </div>
            ) : (
              <h3 className="rotulo text-[12px] text-[#5e5452]">
                {t} · {rodada.letra}
              </h3>
            )}
            <ul className="flex flex-col gap-1">
              {respostasDosOutros(i).map(({ j, texto, contra, vazia, letraErrada, anuleiEu, valida, repetida, pts }) => (
                <li key={j.id} className={`flex min-h-10 items-center gap-2 border-l-4 bg-white/60 py-1 pl-2 pr-1 text-sm ${valida ? "" : "opacity-60"}`} style={{ borderColor: corDe(j.id) }}>
                  <span className="w-16 shrink-0 truncate text-xs font-bold">{curto(j)}</span>
                  <span className={`min-w-0 flex-1 truncate font-mono text-[15px] ${valida ? "" : "line-through"}`}>{vazia ? "—" : texto}</span>
                  {letraErrada && <span className="rotulo text-[9px] text-[#c9300a]">outra letra</span>}
                  {repetida && fase === "votacao" && <span className="rotulo text-[9px] text-[#5e5452]">repetida · vale 5</span>}
                  {contra.length > 0 && <span className="rotulo text-[9px] text-[#c9300a]">{contra.length}× anulada</span>}
                  {pts !== null && <span className={`font-impacto text-lg leading-none ${pts ? "text-[#2f8f4e]" : "text-[#7a7060]"}`}>{pts}</span>}
                  {fase === "votacao" && j.id !== eu && !vazia && !letraErrada && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => jogar({ tipo: "anular", tema: i, autor: j.id })}
                      aria-pressed={anuleiEu}
                      className={`rotulo min-h-9 shrink-0 border-2 px-2 text-[10px] font-bold ${anuleiEu ? "border-[#c9300a] bg-[#c9300a] text-white" : "border-[#000001]/40 text-[#000001]"}`}
                    >
                      {anuleiEu ? "Anulei" : "Anular"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )))}
        {fase === "votacao" && (
          <Botao variante="destaque" disabled={ocupado || euPronto} onClick={() => jogar({ tipo: "pronto", tema: rodada.temaAtual })}>
            {euPronto ? "Esperando os outros…" : rodada.temaAtual + 1 < rodada.temas.length ? "Próximo tema" : "Terminar conferência"}
          </Botao>
        )}
      </div>
    );
  }

  const botaoDaBarra = "flex min-h-10 min-w-10 items-center justify-center gap-1 px-2 text-[11px] font-bold hover:bg-white/15";
  const altura = alturaDaJanela / encolhimento;

  return (
    <FotosDeAvatar value={fotos}>
      <div ref={telaRef} onPointerDownCapture={destravarAudio} className="fixed inset-0 z-50 select-none overflow-hidden bg-[#1a0f09] text-white [touch-action:manipulation]">
        <div
          className="@container absolute left-0 top-0 origin-top-left"
          style={encolhimento === 1 ? { width: "100%", height: "100%" } : { width: LARGURA_VIRTUAL, height: altura, transform: `scale(${encolhimento})` }}
        >
          <SalaDeJogos leve={celular} />

          <header style={celular ? { zoom: AUMENTO.cabecalho } : undefined} className="absolute inset-x-0 top-0 z-40 flex h-14 items-center gap-1 bg-black/60 px-2 @min-[640px]:gap-2 @min-[640px]:px-3">
            <button type="button" onClick={() => jogar({ tipo: "sair" }, () => sairPara(voltar))} className={`rotulo ${botaoDaBarra}`} aria-label="Sair da sala">
              <TbArrowLeft size={18} aria-hidden="true" /> <span className="hidden @min-[640px]:inline">Sair</span>
            </button>
            <h1 className="min-w-0 truncate font-impacto text-lg uppercase leading-none @min-[640px]:text-2xl">{nomeDaSala}</h1>
            <button type="button" onClick={copiarLink} className={`rotulo border border-white/30 ${botaoDaBarra}`}>
              <TbCopy aria-hidden="true" /> {copiado ? "Copiado!" : codigo}
            </button>
            {restante !== null && (fase === "escrevendo" || fase === "votacao") && (
              <span className={`rotulo flex min-h-10 items-center gap-1 px-2 text-[12px] font-bold ${restante <= 10 ? "bg-marca text-[#000001]" : "bg-ouro text-[#000001]"}`} aria-live="off">
                <TbClock aria-hidden="true" /> {restante}s
              </span>
            )}
            <span className={`rotulo ml-auto hidden whitespace-nowrap text-[10px] text-white/70 ${celular ? "" : "@min-[768px]:inline"}`}>{rodada ? `Rodada ${rodada.numero} de ${visao.config.rodadas}` : `${ativos.length} de ${visao.config.maxJogadores} lugares`}</span>
            <button type="button" onClick={() => setPlacarAberto((a) => !a)} className={`rotulo ml-auto ${celular ? "" : "@min-[768px]:ml-0 @min-[1024px]:hidden"} ${botaoDaBarra}`} aria-expanded={placarAberto} aria-label="Jogadores">
              <TbUsers size={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={alternarSom} className={botaoDaBarra} aria-pressed={!mudo} aria-label={mudo ? "Ligar o som" : "Desligar o som"}>
              {mudo ? <TbVolumeOff size={18} aria-hidden="true" /> : <TbVolume size={18} aria-hidden="true" />}
            </button>
            {podeTelaCheia && (
              <button type="button" onClick={alternarTelaCheia} className={botaoDaBarra} aria-pressed={telaCheia} aria-label={telaCheia ? "Sair da tela cheia" : "Tela cheia"}>
                {telaCheia ? <TbMinimize size={18} aria-hidden="true" /> : <TbMaximize size={18} aria-hidden="true" />}
              </button>
            )}
          </header>

          <div style={{ top: topo + 8 }} className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-3">
            <p role="status" className={`max-w-xl px-4 py-2 text-center text-sm font-bold shadow-[0_6px_16px_rgba(0,0,0,.4)] ${fase === "entregando" ? "bg-marca text-[#000001]" : fase === "resultado" ? "bg-ouro text-[#000001]" : "bg-[#000001]/80 text-white"}`}>
              {aviso}
              {fase === "resultado" && contagem !== null && <span className="font-normal"> Próxima em {contagem}s.</span>}
            </p>
            {erro && (
              <p role="alert" className="pointer-events-auto max-w-xl border-2 border-[#000001] bg-marca px-4 py-2 text-sm font-bold text-[#000001]">
                {erro}
              </p>
            )}
          </div>

          <aside
            style={{ top: topo + 8, ...(celular ? { zoom: AUMENTO.placar } : {}), maxHeight: (altura - topo - 24) / (celular ? AUMENTO.placar : 1) }}
            className={`absolute right-2 z-40 w-64 overflow-y-auto ${placarAberto ? "block" : "hidden"}`}
          >
            {placar}
          </aside>

          {/* Mesa (em cima no celular, à esquerda no computador) */}
          <div ref={areaRef} style={emPe ? { top: topo + 40, height: altura * 0.3 } : { top: topo + 40, bottom: 0, right: 470 }} className="absolute inset-x-0 isolate z-0">
            <div
              ref={palcoRef}
              className="absolute left-1/2 top-1/2"
              style={{ width: PALCO.w, height: PALCO.h, transform: `translate(-50%, -50%) scale(${escala})`, perspective: celular ? undefined : PALCO.perspectiva }}
            >
              <div className={`absolute ${celular ? "" : "[transform-style:preserve-3d]"}`} style={{ ...PALCO.mesa, transform: celular ? undefined : `rotateX(${PALCO.inclinacao}deg)` }}>
                <TampoDaMesa rotulo="Stop" leve={celular} feltro={FELTROS.roxo}>
                  {lugares.map(({ j, x, y }) => (
                    <div key={j.id} data-lugar={j.id} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1" style={{ left: `${x}%`, top: `${y}%` }}>
                      <PlacaDoLugar cor={corDe(j.id)}>
                        <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="lg" />
                        {j.bot && <TbRobot aria-label="bot" />}
                        <span>{curto(j)}</span>
                        <span className="font-impacto text-2xl leading-none" aria-label={`${j.pontos} pontos`}>
                          {j.pontos}
                        </span>
                        {fase === "votacao" && j.pronto && <TbCheck className="text-[22px]" aria-label="terminou de conferir" />}
                      </PlacaDoLugar>
                      {rodada?.quemParou === j.id && (fase === "entregando" || fase === "votacao") && <span className="rotulo bg-marca px-1.5 py-0.5 text-[12px] font-bold text-[#000001]">Pediu Stop</span>}
                      {(fase === "resultado" || fase === "fim") && rodada?.pontos && <span className="rotulo bg-ouro px-1.5 py-0.5 text-[12px] font-bold text-[#000001]">+{pontosDaRodada(j.id)}</span>}
                    </div>
                  ))}
                  <div className="absolute inset-[24%] flex flex-col items-center justify-center gap-3">
                    <div className={`flex size-48 items-center justify-center border-4 border-[#000001] bg-[#f4efe3] font-impacto text-[140px] leading-none text-[#000001] shadow-[0_20px_30px_rgba(0,0,0,.55)] ${fase === "escrevendo" ? "animate-[virar-carta_.45s_ease-out]" : ""}`} key={chaveDaRodada} aria-label={letra ? `Letra ${letra}` : "Stop"}>
                      {letra ?? "?"}
                    </div>
                    {rodada && <span className="rotulo bg-black/45 px-2 py-1 text-[14px] text-white/85">Rodada {rodada.numero} de {visao.config.rodadas}</span>}
                  </div>
                </TampoDaMesa>
              </div>
              <Maozinhas maos={maos} donos={donos} lugaresRef={lugaresRef} />
            </div>
          </div>

          {/* A folha */}
          <section
            aria-label="Sua folha"
            style={
              emPe
                ? { top: (topo + 40 + altura * 0.3 + 8) / AUMENTO.folha, left: 8 / AUMENTO.folha, right: 8 / AUMENTO.folha, bottom: 8 / AUMENTO.folha, zoom: AUMENTO.folha }
                : { top: topo + 56, right: 12, bottom: 12, width: 450 }
            }
            className="absolute z-30 flex flex-col overflow-hidden border-2 border-[#000001] bg-[#f4efe3] text-[#000001] shadow-[0_24px_60px_rgba(0,0,0,.6)] [touch-action:pan-y]"
          >
            <div className="flex items-center gap-3 border-b-2 border-[#000001] bg-[#ece3d1] px-4 py-2">
              <span className="flex size-10 items-center justify-center bg-[#000001] font-impacto text-3xl text-[#f4efe3]">{letra ?? "?"}</span>
              <span className="font-impacto text-2xl uppercase leading-none">{fase === "votacao" ? "Conferir respostas" : fase === "resultado" ? "Pontos da rodada" : fase === "saguao" ? "Sala de espera" : fase === "fim" ? "Placar final" : "Sua folha"}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-[repeating-linear-gradient(180deg,transparent_0_43px,rgba(31,102,144,.12)_43px_44px)] p-4 select-text">{folhaConteudo}</div>
          </section>

          {/* Reações */}
          <div style={celular ? { top: topo + 48 } : undefined} className={`absolute left-2 z-40 flex flex-row gap-1 bg-black/55 p-1 ${celular ? "" : "bottom-7"}`} role="group" aria-label="Reagir">
            {REACOES.map((emoji) => (
              <button key={emoji} type="button" onClick={() => enviarReacao(emoji)} className="flex size-11 items-center justify-center text-2xl transition-transform hover:scale-125 active:scale-90" aria-label={`Reagir com ${emoji}`}>
                {emoji}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden" aria-live="polite">
            {reacoes.map((r) => (
              <div key={r.chave} className="absolute flex animate-[reacao-sobe_3.2s_ease-out_forwards] flex-col items-center" style={{ left: `${r.x}%`, top: `${r.y}%` }}>
                <span className="text-6xl drop-shadow-[0_6px_8px_rgba(0,0,0,.45)]">{r.emoji}</span>
                <span className="mt-1 px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: r.cor }}>
                  {r.nome}
                </span>
              </div>
            ))}
          </div>

          {!celular && <p className="rotulo pointer-events-none absolute bottom-2 left-3 z-30 text-[10px] text-white/60">{conectado ? "● Ao vivo" : "○ Reconectando…"}</p>}
        </div>
      </div>
    </FotosDeAvatar>
  );
}
