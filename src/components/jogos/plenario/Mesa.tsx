"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TbArrowLeft, TbCheck, TbClock, TbCopy, TbCrown, TbMaximize, TbMinimize, TbPlus, TbRobot, TbUsers, TbVolume, TbVolumeOff, TbX } from "react-icons/tb";
import { Avatar, FotosDeAvatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { jogarAction, lerVisaoAction, type Jogada } from "@/app/comunidade/jogos/acoes";
import { MAX_NOME, MIN_JOGADORES, comNome, type Visao } from "@/lib/jogos/plenario/motor";
import { REACOES, useSalaAoVivo } from "../useSalaAoVivo";
import { Maozinhas, type DonoDaMao } from "../Maozinhas";
import { PlacaDoLugar, SalaDeJogos, TampoDaMesa } from "../Ambiente";
import { definirMudo, destravarAudio, estaMudo, tocar } from "../sons";
import { CartaPauta, CartaResposta, VersoDaCarta, VersoDaPauta } from "./Cartas";
import { Carcara } from "../Carcara";

// A mesa do Plenário do Absurdo, em tela cheia: uma sala de jogos com a mesa no meio.
// Tudo o que muda o jogo vai para o servidor (jogarAction); a mesa só mostra a visão que o
// servidor devolve. As mãozinhas andam pelo canal ao vivo, sem banco.
//
// A mesa fica num "palco" de tamanho fixo (em px do palco) que a tela escala para caber. Assim a
// posição de uma mãozinha (0 a 1 no palco) aponta para o mesmo lugar da mesa em qualquer tela.
// Os controles (barra de cima, placar e a mão de cartas) ficam fora do palco, no tamanho da tela.

type Inicial = { visao: Visao; versao: number; fotos: Record<string, string> } | null;

/** Cores das mãozinhas e dos lugares, uma por jogador. */
const CORES = ["#d54a24", "#2f8f4e", "#8660c6", "#1f6690", "#b8860b", "#c9306e", "#0f7c7c", "#8a5a3b", "#55504e", "#2f4bd1"];

/** Palco: tamanho de desenho da mesa (deitada) e da tela em pé (celular). */
const PALCO = {
  deitado: { w: 1280, h: 800, mesa: { left: 90, top: 30, width: 1100, height: 700 }, inclinacao: 30, perspectiva: 1700 },
  emPe: { w: 800, h: 1180, mesa: { left: 30, top: 40, width: 740, height: 1080 }, inclinacao: 18, perspectiva: 1600 },
};

type ItemArrastado = { tipo: "mao"; id: number; texto: string } | { tipo: "resposta"; indice: number; textos: string[] };

const LIMIAR_ARRASTO = 6;

/** Sai da sala com carregamento completo, para a página voltar à largura normal do celular. */
function sairPara(url: string) {
  window.location.assign(url);
}

/** Celular: tela de toque com menos de 1024px no lado menor (notebook pequeno com mouse não conta). */
const ehCelular = () => window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 1024;
const semAssinatura = () => () => {};

/** Largura de desenho no celular: a partida é montada como numa tela de 1024px e encolhida para caber. */
const LARGURA_VIRTUAL = 1024;
const assinarTamanho = (avisar: () => void) => {
  window.addEventListener("resize", avisar);
  return () => window.removeEventListener("resize", avisar);
};
/** Fator de encolhimento da tela virtual (1 fora do celular). */
const lerEncolhimento = () => (ehCelular() && window.innerWidth < LARGURA_VIRTUAL ? window.innerWidth / LARGURA_VIRTUAL : 1);
const lerAlturaDaJanela = () => window.innerHeight;

/** No celular, cabeçalho, placar e mão ficam maiores para dar para ler. */
const AUMENTO = { cabecalho: 1.6, placar: 1.45, mao: 1.6 };

/**
 * Tamanho da carta arrastada conforme chega perto da pauta (p: 0 = onde começou, 1 = em cima da pauta).
 * Cresce até um pico no caminho e depois encolhe até "assentar" na pauta.
 */
function escalaDoArrasto(p: number) {
  const PICO = 0.55;
  if (p <= PICO) return 1 + 0.4 * Math.sin((p / PICO) * (Math.PI / 2));
  const t = (p - PICO) / (1 - PICO);
  return 1.4 - 0.75 * t * t * (3 - 2 * t);
}
const SEGUNDOS_PARA_PROXIMA = 6;

/** Pausa antes de um bot agir, para dar tempo de ver (e não parecer máquina). */
const pausaDosBots = () => 500 + Math.random() * 1100;
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const dentroDe = (c: DOMRect | undefined, x: number, y: number, folga = 0) => !!c && x >= c.left - folga && x <= c.right + folga && y >= c.top - folga && y <= c.bottom + folga;

function PilhaDeCartas() {
  return (
    <div className="relative h-[150px] w-[108px]" aria-hidden="true">
      {[4, 3, 2, 1].map((n) => (
        <div key={n} className="absolute inset-0 border-2 border-[#2A2A22]/15 bg-white" style={{ transform: `translate(${n * 2}px, ${-n * 3}px)`, boxShadow: n === 4 ? "0 18px 22px rgba(0,0,0,.55)" : undefined }} />
      ))}
      <div className="absolute inset-0">
        <VersoDaCarta />
      </div>
    </div>
  );
}

export function Mesa({ salaId, codigo, nomeDaSala, eu, meuNome, inicial, voltar = "/comunidade/jogos" }: { salaId: string; codigo: string; nomeDaSala: string; eu: string; meuNome: string; inicial: Inicial; voltar?: string }) {
  const router = useRouter();
  const [visao, setVisao] = useState<Visao | null>(inicial?.visao ?? null);
  const [fotos, setFotos] = useState<Record<string, string>>(inicial?.fotos ?? {});
  const versaoRef = useRef(inicial?.versao ?? -1);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDeEntrada, setErroDeEntrada] = useState<string | null>(null);
  const [ocupado, iniciarTransicao] = useTransition();
  const [selecao, setSelecao] = useState<number[]>([]);
  const [arrasto, setArrasto] = useState<(ItemArrastado & { x: number; y: number }) | null>(null);
  const [sobreAPauta, setSobreAPauta] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [placarAberto, setPlacarAberto] = useState(false);
  const [nomeLivre, setNomeLivre] = useState("");
  const telaRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<HTMLDivElement>(null);
  const pautaRef = useRef<HTMLDivElement>(null);
  const cartasDaMaoRef = useRef<HTMLUListElement>(null);
  const fantasmaRef = useRef<HTMLDivElement>(null);
  const arrastoRef = useRef<ItemArrastado | null>(null);
  const lugaresRef = useRef<Record<string, { x: number; y: number }>>({});
  const visaoRef = useRef(visao);
  useEffect(() => {
    visaoRef.current = visao;
  }, [visao]);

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

  /** Jogada automática (próxima rodada, bots): sem mensagem de erro, porque outra tela pode ter feito antes. */
  const jogarEmSilencio = useCallback(
    async (jogada: Jogada) => {
      const r = await jogarAction(salaId, jogada);
      if (r.ok) aplicarResposta(r);
      else void atualizar();
    },
    [salaId, aplicarResposta, atualizar],
  );

  // Some o aviso de erro depois de um tempo.
  useEffect(() => {
    if (!erro) return;
    const t = setTimeout(() => setErro(null), 5000);
    return () => clearTimeout(t);
  }, [erro]);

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

  const temVisao = !!visao;
  // Reações (emojis que aparecem num canto qualquer da tela e somem em poucos segundos).
  const [reacoes, setReacoes] = useState<{ chave: number; emoji: string; nome: string; cor: string; x: number; y: number }[]>([]);
  const proximaReacao = useRef(0);
  const mostrarReacao = useCallback(
    (id: string, emoji: string) => {
      const v = visaoRef.current;
      const i = Math.max(0, v?.jogadores.findIndex((j) => j.id === id) ?? 0);
      const j = v?.jogadores[i];
      const nome = id === eu ? "Você" : j ? (j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0]) : "Alguém";
      const chave = ++proximaReacao.current;
      const nova = { chave, emoji, nome, cor: CORES[i % CORES.length], x: 8 + Math.random() * 78, y: 18 + Math.random() * 52 };
      setReacoes((r) => [...r.slice(-11), nova]);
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

  // Sem o canal ao vivo (rede ruim), a mesa ainda se atualiza sozinha.
  useEffect(() => {
    if (!temVisao) return;
    const relogio = setInterval(() => document.visibilityState === "visible" && void atualizar(), conectado ? 20_000 : 4_000);
    return () => clearInterval(relogio);
  }, [temVisao, conectado, atualizar]);

  const celular = useSyncExternalStore(semAssinatura, ehCelular, () => false);
  // No celular, em vez de mexer no zoom do navegador (que cada navegador trata de um jeito e às vezes
  // ignora), a partida inteira é desenhada numa "tela" de 1024px de largura e encolhida com transform.
  const encolhimento = useSyncExternalStore(assinarTamanho, lerEncolhimento, () => 1);
  const alturaDaJanela = useSyncExternalStore(assinarTamanho, lerAlturaDaJanela, () => 800);
  const encolhimentoRef = useRef(encolhimento);
  useEffect(() => {
    encolhimentoRef.current = encolhimento;
  }, [encolhimento]);
  const topo = celular ? Math.round(56 * AUMENTO.cabecalho) : 56;
  // Altura da mão no celular: carta de 160px aumentada, mais as margens.
  const alturaDaMao = Math.round((160 + 20) * AUMENTO.mao);

  // ---------- Palco: escala para caber na tela ----------

  const [palco, setPalco] = useState({ escala: 0.5, emPe: false });
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const medir = () => {
      // Tamanho de layout (sem o encolhimento do celular).
      const width = area.offsetWidth;
      const height = area.offsetHeight;
      const emPe = width < height * 0.85;
      const p = emPe ? PALCO.emPe : PALCO.deitado;
      setPalco({ escala: Math.max(0.2, Math.min(width / p.w, height / p.h)), emPe });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(area);
    return () => ro.disconnect();
  }, [temVisao]);
  const desenho = palco.emPe ? PALCO.emPe : PALCO.deitado;

  /** Centro de um retângulo da tela em coordenadas do palco (0 a 1). */
  const noPalco = useCallback((c: DOMRect | undefined) => {
    const p = palcoRef.current?.getBoundingClientRect();
    if (!c || !p) return null;
    return { x: (c.left + c.width / 2 - p.left) / p.width, y: (c.top + c.height / 2 - p.top) / p.height };
  }, []);

  // Onde fica cada lugar (para as mãos de quem mexe nas próprias cartas e para os bots).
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
  }, [visao, palco, noPalco]);

  // Minha mãozinha: manda a posição no palco enquanto o ponteiro se mexe.
  useEffect(() => {
    if (!temVisao) return;
    const mover = (ev: PointerEvent) => {
      const c = palcoRef.current?.getBoundingClientRect();
      if (!c) return;
      const x = (ev.clientX - c.left) / c.width;
      const y = (ev.clientY - c.top) / c.height;
      const segurando = !!arrastoRef.current;
      const naMao = !segurando && dentroDe(cartasDaMaoRef.current?.getBoundingClientRect(), ev.clientX, ev.clientY);
      if (!naMao && (x < -0.03 || x > 1.03 || y < -0.03 || y > 1.06)) moverCursor(null);
      else moverCursor({ x, y, segurando, naMao });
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

  // ---------- Relógios ----------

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
  const vencedora = rodada?.respostas.find((r) => r.vencedora);

  // Limpa a seleção quando a rodada muda.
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
      void jogarEmSilencio({ tipo: "avancar" });
    }
  }, [fase, souRelator, restante, numero, jogarEmSilencio]);

  // Resultado: a próxima rodada começa sozinha. Quem criou a sala puxa; se essa tela sumiu,
  // qualquer outra pessoa puxa um pouco depois (o servidor aceita só a primeira).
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
  }, [fase, numero, souAnfitriao, jogarEmSilencio]);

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
    const jogaram = (v: Visao) => v.jogadores.filter((j) => j.jogou).length;
    const viradas = (v: Visao) => v.rodada?.respostas.filter((r) => r.textos).length ?? 0;
    const pessoas = (v: Visao) => v.jogadores.filter((j) => j.ativo).length;
    if (visao.fase === "fim" && a.fase !== "fim") tocar("fanfarra");
    else if (visao.fase === "resultado" && a.fase !== "resultado") tocar(visao.rodada?.respostas.find((r) => r.vencedora)?.autor === eu ? "minhaVitoria" : "ponto");
    else if (visao.fase === "respondendo" && visao.rodada?.numero !== a.rodada?.numero) tocar("embaralhar");
    else if (visao.fase === "respondendo" && jogaram(visao) > jogaram(a)) tocar("carta");
    else if (visao.fase === "julgando" && a.fase === "respondendo") tocar("embaralhar", 0.6);
    else if (visao.fase === "julgando" && viradas(visao) > viradas(a)) tocar("virar");
    else if (pessoas(visao) > pessoas(a)) tocar("entrou");
  }, [visao, eu]);

  const jaJoguei = !!visao?.minhaJogada;
  useEffect(() => {
    if (fase === "respondendo" && restante !== null && restante > 0 && restante <= 5 && !souRelator && !jaJoguei) tocar("tique");
  }, [fase, restante, souRelator, jaJoguei]);

  // ---------- Jogar ----------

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
  // A carta arrastada anda mexendo direto no transform (sem redesenhar a mesa a cada movimento).

  const comecarArrasto = (ev: React.PointerEvent, item: ItemArrastado) => {
    if (ev.button !== 0) return;
    destravarAudio();
    const inicio = { x: ev.clientX, y: ev.clientY };
    let ativo = false;
    let sobreAntes = false;
    const pauta = pautaRef.current?.getBoundingClientRect();
    const alvo = pauta ? { x: pauta.left + pauta.width / 2, y: pauta.top + pauta.height / 2 } : null;
    const distanciaInicial = alvo ? Math.max(1, Math.hypot(inicio.x - alvo.x, inicio.y - alvo.y)) : 1;
    const mover = (e: PointerEvent) => {
      if (!ativo) {
        if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < LIMIAR_ARRASTO) return;
        ativo = true;
        arrastoRef.current = item;
        setArrasto({ ...item, x: e.clientX / encolhimentoRef.current, y: e.clientY / encolhimentoRef.current });
      }
      if (fantasmaRef.current) {
        const p = alvo ? Math.min(1, Math.max(0, 1 - Math.hypot(e.clientX - alvo.x, e.clientY - alvo.y) / distanciaInicial)) : 0;
        const k = encolhimentoRef.current;
        fantasmaRef.current.style.transform = `translate3d(${e.clientX / k}px, ${e.clientY / k}px, 0) scale(${escalaDoArrasto(p).toFixed(3)})`;
      }
      const sobre = dentroDe(pautaRef.current?.getBoundingClientRect(), e.clientX, e.clientY, 30);
      if (sobre !== sobreAntes) {
        sobreAntes = sobre;
        setSobreAPauta(sobre);
      }
    };
    const terminar = (e: PointerEvent | null) => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      arrastoRef.current = null;
      setArrasto(null);
      setSobreAPauta(false);
      if (!e || !ativo || !dentroDe(pautaRef.current?.getBoundingClientRect(), e.clientX, e.clientY, 30)) return;
      tocar("carta", 0.7);
      if (item.tipo === "mao") colocarNaPauta(item.id, true);
      else jogar({ tipo: "escolher", indice: item.indice });
    };
    const soltar = (e: PointerEvent) => terminar(e);
    const cancelar = () => terminar(null);
    window.addEventListener("pointermove", mover, { passive: true });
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
      await navigator.clipboard.writeText(`${window.location.origin}/jogar/${codigo}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  // Tela cheia do navegador (precisa de um toque: o navegador não deixa abrir sozinho).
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

  // ---------- Bots ----------
  // A tela de quem criou a sala faz os bots jogarem, um passo por vez, e mexe as mãozinhas deles
  // (os outros veem pelo canal ao vivo, como a mão de qualquer pessoa).

  const idsDosBots = useMemo(() => (visao?.jogadores ?? []).filter((j) => j.ativo && j.bot).map((j) => j.id), [visao?.jogadores]);
  const chaveDosBots = souAnfitriao ? idsDosBots.join(",") : "";
  const botsOcupados = useRef(new Set<string>());

  // Mãos dos bots paradas perto do lugar de cada um, mexendo de leve.
  useEffect(() => {
    if (!chaveDosBots) return;
    const ids = chaveDosBots.split(",");
    const relogio = setInterval(() => {
      for (const id of ids) {
        if (botsOcupados.current.has(id) || Math.random() < 0.35) continue;
        const lugar = lugaresRef.current[id];
        if (!lugar) continue;
        const x = lugar.x + (0.5 - lugar.x) * 0.3 + (Math.random() - 0.5) * 0.06;
        const y = lugar.y + (0.5 - lugar.y) * 0.3 + (Math.random() - 0.5) * 0.06;
        moverCursor({ x, y, segurando: false }, id);
      }
    }, 900);
    return () => {
      clearInterval(relogio);
      for (const id of ids) moverCursor(null, id);
    };
  }, [chaveDosBots, moverCursor]);

  const vezDosBots = !!visao?.vezDosBots && souAnfitriao;
  const versaoDosBots = visao ? `${visao.fase}:${numero}:${rodada?.respostas.length ?? 0}:${rodada?.respostas.filter((r) => r.textos).length ?? 0}:${visao.jogadores.filter((j) => j.jogou).length}` : "";
  useEffect(() => {
    if (!vezDosBots) return;
    let vivo = true;
    const pausa = pausaDosBots();
    const t = setTimeout(
      async () => {
        const v = visaoRef.current;
        const r = v?.rodada;
        if (!v || !r) return;
        // Quem age agora (a mesma regra do servidor) e para onde a mão dele vai.
        let alvo: { id: string; x: number; y: number; segurando: boolean } | null = null;
        const pauta = noPalco(pautaRef.current?.getBoundingClientRect());
        if (v.fase === "respondendo") {
          const bot = v.jogadores.find((j) => j.ativo && j.bot && j.id !== r.relator && !j.jogou);
          if (bot && pauta) alvo = { id: bot.id, ...pauta, segurando: true };
        } else if (v.fase === "julgando") {
          const falta = r.respostas.find((x) => !x.textos);
          const pos = falta ? noPalco(palcoRef.current?.querySelector(`[data-resposta="${falta.indice}"]`)?.getBoundingClientRect()) : pauta;
          if (pos) alvo = { id: r.relator, ...pos, segurando: !falta };
        }
        if (alvo) {
          botsOcupados.current.add(alvo.id);
          moverCursor({ x: alvo.x, y: alvo.y, segurando: alvo.segurando }, alvo.id);
          await esperar(750);
        }
        if (vivo) await jogarEmSilencio({ tipo: "bots" });
        if (alvo) {
          moverCursor({ x: alvo.x, y: alvo.y, segurando: false }, alvo.id);
          botsOcupados.current.delete(alvo.id);
        }
      },
      pausa,
    );
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [vezDosBots, versaoDosBots, noPalco, moverCursor, jogarEmSilencio]);

  // Quem é cada mãozinha (os outros jogadores ativos).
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
  const nomeDe = (id: string | null) => visao.jogadores.find((j) => j.id === id)?.nome ?? "Alguém";
  const textoDaCarta = (id: number) => visao.mao.find((c) => c.id === id)?.texto ?? visao.minhaJogada?.find((c) => c.id === id)?.texto ?? "";
  const todasViradas = !!rodada && rodada.respostas.length > 0 && rodada.respostas.every((r) => r.textos);
  const respostasNaMesa = !!rodada && (fase === "julgando" || fase === "resultado" || fase === "fim");

  // Lugares em volta da mesa: eu embaixo, os outros seguindo a ordem de entrada.
  const minhaPosicao = Math.max(0, ativos.findIndex((j) => j.id === eu));
  const lugares = ativos.map((j, i) => {
    const angulo = Math.PI / 2 + (2 * Math.PI * (i - minhaPosicao)) / Math.max(ativos.length, 1);
    return {
      j,
      x: 50 + (palco.emPe ? 38 : 45) * Math.cos(angulo),
      y: 50 + 45.5 * Math.sin(angulo),
      // Onde a carta jogada fica: na frente do lugar, a caminho do centro.
      cx: 50 + 35 * Math.cos(angulo),
      cy: 50 + 33 * Math.sin(angulo),
      giro: (angulo * 180) / Math.PI - 90,
    };
  });

  // O que aparece nas lacunas da pauta.
  const naPauta: (string | null)[] | null =
    vencedora?.textos ?? (visao.minhaJogada ? visao.minhaJogada.map((c) => c.texto) : selecao.length ? selecao.map(textoDaCarta) : null);

  let aviso: string;
  if (fase === "nomeando") aviso = souRelator ? "Esta pauta pede um nome. Escolha alguém da mesa ou escreva outro." : `${nomeDe(rodada?.relator ?? null)} está escolhendo um nome para a pauta.`;
  else if (fase === "saguao") aviso = ativos.length < MIN_JOGADORES ? `Esperando gente: precisa de pelo menos ${MIN_JOGADORES} pessoas.` : souAnfitriao ? "Todo mundo pronto? Comece a partida." : `Esperando ${nomeDe(visao.anfitriao)} começar.`;
  else if (fase === "respondendo")
    aviso = souRelator
      ? "Você é o relator desta rodada. Espere as respostas."
      : visao.minhaJogada
        ? "Resposta enviada. Esperando os outros."
        : lacunas > 1
          ? `Arraste ${lacunas} cartas até a pauta, na ordem das lacunas.`
          : "Arraste uma carta da sua mão até a pauta.";
  else if (fase === "julgando") aviso = souRelator ? (todasViradas ? "Arraste a melhor resposta até a pauta." : "Toque nas cartas para virar as respostas.") : `${nomeDe(rodada?.relator ?? null)} está lendo as respostas.`;
  else if (fase === "resultado") aviso = `${vencedora?.autor === eu ? "Você" : nomeDe(vencedora?.autor ?? null)} levou a rodada!`;
  else aviso = visao.campeao ? `${nomeDe(visao.campeao)} venceu o plenário!` : "Partida encerrada.";

  const mostrarMao = visao.mao.length > 0 && fase !== "saguao" && fase !== "fim";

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
              {j.relator && <span className="rotulo bg-ouro px-1.5 py-0.5 text-[9px] text-[#000001]">Relator</span>}
              {j.jogou && <TbCheck className="text-[#7ee29a]" aria-label="já respondeu" />}
              {j.id === visao.anfitriao && <TbCrown className="text-ouro" aria-label="criou a sala" />}
              {j.bot && <TbRobot className="text-white/70" aria-label="bot" />}
              <span className="font-impacto text-xl leading-none" aria-label={`${j.pontos} pontos`}>
                {j.pontos}
              </span>
              {j.bot && souAnfitriao && (
                <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "removerBot", id: j.id })} aria-label={`Tirar ${j.nome}`} className="-mr-1 flex size-8 items-center justify-center text-white/60 hover:text-white">
                  <TbX aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      {souAnfitriao && ativos.length < visao.config.maxJogadores && (
        <li>
          <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "adicionarBot" })} className="rotulo flex min-h-10 w-full items-center justify-center gap-1 border-2 border-dashed border-white/40 text-[11px] font-bold text-white hover:border-white">
            <TbPlus aria-hidden="true" /> Bot
          </button>
        </li>
      )}
    </ul>
  );

  const botaoDaBarra = "flex min-h-10 min-w-10 items-center justify-center gap-1 px-2 text-[11px] font-bold hover:bg-white/15";

  return (
    <FotosDeAvatar value={fotos}>
      {/* A partida ocupa a tela inteira, por cima do menu do portal. */}
      <div ref={telaRef} onPointerDownCapture={destravarAudio} className="fixed inset-0 z-50 select-none overflow-hidden bg-[#1a0f09] text-white [touch-action:manipulation]">
        <div
          className="@container absolute left-0 top-0 origin-top-left"
          style={encolhimento === 1 ? { width: "100%", height: "100%" } : { width: LARGURA_VIRTUAL, height: alturaDaJanela / encolhimento, transform: `scale(${encolhimento})` }}
        >
        <SalaDeJogos leve={celular} />

        {/* Barra de cima */}
        <header style={celular ? { zoom: AUMENTO.cabecalho } : undefined} className="absolute inset-x-0 top-0 z-40 flex h-14 items-center gap-1 bg-black/60 px-2 @min-[640px]:gap-2 @min-[640px]:px-3">
          <button type="button" onClick={() => jogar({ tipo: "sair" }, () => sairPara(voltar))} className={`rotulo ${botaoDaBarra}`} aria-label="Sair da sala">
            <TbArrowLeft size={18} aria-hidden="true" /> <span className="hidden @min-[640px]:inline">Sair</span>
          </button>
          <h1 className="min-w-0 truncate font-impacto text-lg uppercase leading-none @min-[640px]:text-2xl">{nomeDaSala}</h1>
          <button type="button" onClick={copiarLink} className={`rotulo border border-white/30 ${botaoDaBarra}`}>
            <TbCopy aria-hidden="true" /> {copiado ? "Copiado!" : codigo}
          </button>
          {restante !== null && fase === "respondendo" && (
            <span className={`rotulo flex min-h-10 items-center gap-1 px-2 text-[12px] font-bold ${restante <= 10 ? "bg-marca text-[#000001]" : "bg-ouro text-[#000001]"}`} aria-live="off">
              <TbClock aria-hidden="true" /> {restante}s
            </span>
          )}
          <span className="rotulo ml-auto hidden text-[10px] text-white/70 @min-[768px]:inline">
            Meta {visao.config.pontosParaVencer} pts{rodada ? ` · Rodada ${rodada.numero}` : ""}
          </span>
          <button type="button" onClick={() => setPlacarAberto((a) => !a)} className={`rotulo ml-auto @min-[768px]:ml-0 @min-[1024px]:hidden ${botaoDaBarra}`} aria-expanded={placarAberto} aria-label="Jogadores">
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

        {/* Aviso da vez e erros */}
        <div style={{ top: topo + 8 }} className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-3">
          <p role="status" className={`max-w-xl px-4 py-2 text-center text-sm font-bold shadow-[0_6px_16px_rgba(0,0,0,.4)] ${fase === "resultado" ? "bg-ouro text-[#000001]" : "bg-[#000001]/80 text-white"}`}>
            {fase === "resultado" && "★ "}
            {aviso}
            {fase === "resultado" && contagem !== null && <span className="font-normal"> Próxima rodada em {contagem}s.</span>}
          </p>
          {fase === "nomeando" && souRelator && (
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                if (nomeLivre.trim()) jogar({ tipo: "nomear", nome: nomeLivre }, () => setNomeLivre(""));
              }}
              className="pointer-events-auto flex w-full max-w-md flex-col gap-2 border-2 border-ouro bg-[#000001]/90 p-3 text-white shadow-[0_10px_24px_rgba(0,0,0,.5)]"
            >
              <p className="rotulo text-[11px] text-ouro">Quem entra na pauta?</p>
              <div className="flex flex-wrap gap-1.5">
                {ativos.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    disabled={ocupado}
                    onClick={() => jogar({ tipo: "nomear", nome: j.nome })}
                    className="flex min-h-9 items-center gap-1.5 border-2 border-white/25 bg-white/10 px-2 text-sm font-bold transition-colors hover:border-ouro hover:bg-ouro hover:text-[#000001]"
                  >
                    <span className="size-2.5 shrink-0" style={{ background: corDe(j.id) }} aria-hidden="true" />
                    {j.id === eu ? `${j.nome} (você)` : j.nome}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <label htmlFor="nome-livre" className="sr-only">
                  Outro nome
                </label>
                <input
                  id="nome-livre"
                  value={nomeLivre}
                  onChange={(ev) => setNomeLivre(ev.target.value)}
                  maxLength={MAX_NOME}
                  placeholder="Ou escreva outro nome"
                  className="min-h-9 min-w-0 flex-1 border-2 border-white/25 bg-white px-2 text-sm text-[#000001] outline-none focus:border-ouro"
                />
                <button type="submit" disabled={ocupado || !nomeLivre.trim()} className="min-h-9 shrink-0 bg-ouro px-3 text-sm font-bold text-[#000001] disabled:opacity-50">
                  Usar
                </button>
              </div>
            </form>
          )}
          {(fase === "nomeando" || fase === "respondendo" || fase === "julgando") && souAnfitriao && !(fase === "nomeando" && souRelator) && (
            <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "avancar" })} className="rotulo pointer-events-auto -mt-1 min-h-8 px-2 text-[10px] text-white/70 underline hover:text-white">
              {fase === "nomeando" ? "Sortear um nome" : fase === "respondendo" ? "Não esperar mais" : "Relator sumiu? Pular rodada"}
            </button>
          )}
          {erro && (
            <p role="alert" className="pointer-events-auto max-w-xl border-2 border-[#000001] bg-marca px-4 py-2 text-sm font-bold text-[#000001]">
              {erro}
            </p>
          )}
        </div>

        {/* Placar (sempre à direita na tela grande; no celular, no botão de jogadores) */}
        <aside
          style={{ top: topo + 8, ...(celular ? { zoom: AUMENTO.placar } : {}), maxHeight: (alturaDaJanela / encolhimento - topo - 24) / (celular ? AUMENTO.placar : 1) }}
          className={`absolute right-2 z-30 w-64 overflow-y-auto @min-[1024px]:block ${placarAberto ? "block" : "hidden"}`}
        >
          {placar}
        </aside>

        {/* A área da mesa: o palco escala para caber */}
        <div
          ref={areaRef}
          style={{ top: topo, ...(celular && mostrarMao ? { bottom: alturaDaMao } : {}) }}
          className={`absolute inset-x-0 isolate z-0 ${mostrarMao ? "bottom-[150px] @min-[640px]:bottom-6" : "bottom-0"}`}
        >
          <div
            ref={palcoRef}
            className="absolute left-1/2 top-1/2"
            style={{ width: desenho.w, height: desenho.h, transform: `translate(-50%, -50%) scale(${palco.escala})`, perspective: celular ? undefined : desenho.perspectiva }}
          >
            {/* No celular a mesa é plana (vista de cima): o 3D estourava a memória de vídeo e a tela ficava sem desenhar. */}
            <div className={`absolute ${celular ? "" : "[transform-style:preserve-3d]"}`} style={{ ...desenho.mesa, transform: celular ? undefined : `rotateX(${desenho.inclinacao}deg)` }}>
              <TampoDaMesa rotulo="Plenário do Absurdo" leve={celular}>
                {/* Cartas jogadas, viradas para baixo, na frente de cada lugar */}
                {fase === "respondendo" &&
                  lugares
                    .filter(({ j }) => j.jogou)
                    .map(({ j, cx, cy, giro }) => (
                      <div key={`c-${j.id}`} className="absolute animate-[cair-na-mesa_.3s_ease-out]" style={{ left: `${cx}%`, top: `${cy}%`, transform: `translate(-50%, -50%) rotate(${giro + (j.id.length % 2 ? 6 : -5)}deg)` }}>
                        <div className="shadow-[0_10px_14px_rgba(0,0,0,.5)]">
                          {j.id === eu && visao.minhaJogada ? <CartaResposta texto={visao.minhaJogada[0].texto} tamanho="mesa" /> : <VersoDaCarta quantidade={lacunas} />}
                        </div>
                      </div>
                    ))}

                {/* Lugares na borda */}
                {lugares.map(({ j, x, y }) => (
                  <div key={j.id} data-lugar={j.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                    <PlacaDoLugar cor={corDe(j.id)}>
                      <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="lg" />
                      {j.bot && <TbRobot aria-label="bot" />}
                      <span>{j.id === eu ? "Você" : j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0]}</span>
                      <span className="font-impacto text-2xl leading-none" aria-label={`${j.pontos} pontos`}>
                        {j.pontos}
                      </span>
                      {j.relator && <span className="rotulo bg-black/45 px-1.5 py-0.5 text-[10px]">Relator</span>}
                    </PlacaDoLugar>
                  </div>
                ))}

                {/* Centro: o baralho, a pauta e as respostas */}
                <div className={`absolute inset-[15%] flex items-center justify-center gap-10 ${palco.emPe ? "flex-col" : ""}`}>
                  {!respostasNaMesa && <PilhaDeCartas />}
                  <div ref={pautaRef} className="shrink-0 shadow-[0_18px_26px_rgba(0,0,0,.55)]">
                    {rodada && fase === "nomeando" && !souRelator ? (
                      <VersoDaPauta texto="Escolhendo um nome…" />
                    ) : rodada && fase === "nomeando" ? (
                      <CartaPauta texto={nomeLivre.trim() ? comNome(rodada.pauta.texto, nomeLivre.trim()) : rodada.pauta.texto} />
                    ) : rodada ? (
                      <CartaPauta texto={rodada.pauta.texto} respostas={naPauta} alvo={sobreAPauta} rotulo={lacunas > 1 ? `Escolha ${lacunas}` : undefined} />
                    ) : (
                      <div className="flex h-[280px] w-[200px] flex-col items-center justify-center gap-3 bg-[#2A2A22] p-4 text-center text-[#ECEEF3]">
                        <Carcara className="w-24" />
                        <span className="font-impacto text-3xl uppercase leading-none">Plenário do Absurdo</span>
                        <span className="text-[14px] text-[#C7AC00]">
                          {ativos.length} de {visao.config.maxJogadores} pessoas
                        </span>
                      </div>
                    )}
                  </div>

                  {respostasNaMesa && (
                    <ul className="flex max-w-[640px] flex-wrap content-center justify-center gap-x-4 gap-y-3" aria-label="Respostas na mesa">
                      {rodada.respostas.map((r) => {
                        const podeVirar = fase === "julgando" && souRelator && !r.textos;
                        const podeEscolher = fase === "julgando" && souRelator && todasViradas && !!r.textos;
                        return (
                          <li key={r.indice} data-resposta={r.indice} className="flex flex-col items-center gap-1.5">
                            {r.textos ? (
                              <div
                                onPointerDown={podeEscolher ? (ev) => comecarArrasto(ev, { tipo: "resposta", indice: r.indice, textos: r.textos! }) : undefined}
                                className={`flex animate-[virar-carta_.35s_ease-out] gap-1 shadow-[0_10px_16px_rgba(0,0,0,.5)] ${podeEscolher ? "cursor-grab touch-none hover:-translate-y-1" : ""} ${arrasto?.tipo === "resposta" && arrasto.indice === r.indice ? "opacity-30" : ""}`}
                              >
                                {r.textos.map((t, i) => (
                                  <CartaResposta key={i} texto={t} destaque={r.vencedora} tamanho="mesa" />
                                ))}
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!podeVirar || ocupado}
                                onClick={() => jogar({ tipo: "revelar", indice: r.indice })}
                                aria-label={podeVirar ? "Virar esta resposta" : "Resposta virada para baixo"}
                                className={`shadow-[0_10px_16px_rgba(0,0,0,.5)] transition-transform ${podeVirar ? "cursor-pointer hover:-translate-y-1.5" : "cursor-default"}`}
                              >
                                <VersoDaCarta quantidade={lacunas} />
                              </button>
                            )}
                            {r.autor && (
                              <span className={`px-2 py-0.5 text-[13px] font-bold ${r.vencedora ? "bg-ouro text-[#000001]" : "bg-black/55 text-white"}`}>
                                {r.vencedora ? "★ " : ""}
                                {nomeDe(r.autor)}
                              </span>
                            )}
                            {podeEscolher && (
                              <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "escolher", indice: r.indice })} className="rotulo min-h-9 bg-ouro px-3 text-[12px] font-bold text-[#000001]">
                                Aprovar
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </TampoDaMesa>
            </div>

            {/* Mãozinhas dos outros jogadores, por cima da mesa */}
            <Maozinhas maos={maos} donos={donos} lugaresRef={lugaresRef} />
          </div>
        </div>

        {/* Saguão e fim de jogo: um quadro por cima da mesa */}
        {(fase === "saguao" || fase === "fim") && (
          <div className="absolute inset-x-0 top-1/2 z-30 mx-auto flex w-[26rem] max-w-[92%] -translate-y-1/2 flex-col items-start gap-3 border-2 border-[#000001] bg-[#ecddd9] p-5 text-[#000001] shadow-[0_24px_60px_rgba(0,0,0,.6)]">
            {fase === "saguao" ? (
              <>
                <p className="font-impacto text-3xl uppercase leading-none">{ativos.length < MIN_JOGADORES ? "Chame a turma" : "Mesa pronta"}</p>
                <p className="text-sm">
                  Mande o link da sala ou o código <strong>{codigo}</strong>. {ativos.length} de {visao.config.maxJogadores} lugares ocupados.
                  {souAnfitriao && " Para testar sozinho, ponha bots na mesa."}
                </p>
                <p className="text-xs text-[#5e5452]">
                  Pacotes: {visao.config.pacotes.length} · Tempo: {visao.config.segundosPorRodada ? `${visao.config.segundosPorRodada}s por rodada` : "sem limite"} · Meta: {visao.config.pontosParaVencer} pontos
                </p>
                {souAnfitriao && (
                  <div className="flex flex-wrap gap-2">
                    <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                      Começar partida
                    </Botao>
                    {ativos.length < visao.config.maxJogadores && (
                      <Botao variante="secundario" className="border-[#000001]! text-[#000001]! hover:bg-[#000001]! hover:text-[#ecddd9]!" disabled={ocupado} onClick={() => jogar({ tipo: "adicionarBot" })}>
                        <TbRobot aria-hidden="true" /> Pôr um bot
                      </Botao>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="font-impacto text-3xl uppercase leading-none">{visao.campeao ? `${visao.campeao === eu ? "Você" : nomeDe(visao.campeao)} venceu!` : "Fim de jogo"}</p>
                <ol className="w-full text-sm">
                  {[...ativos]
                    .sort((a, b) => b.pontos - a.pontos)
                    .map((j, i) => (
                      <li key={j.id} className="flex justify-between border-b border-[#000001]/15 py-1">
                        <span>
                          {i + 1}. {j.nome}
                        </span>
                        <strong>
                          {j.pontos} {j.pontos === 1 ? "ponto" : "pontos"}
                        </strong>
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
            )}
          </div>
        )}

        {/* Minha mão de cartas e os botões da rodada */}
        {mostrarMao && (
          <section aria-label="Sua mão" className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2">
            <div className="pointer-events-auto flex flex-wrap justify-center gap-2 px-2">
              {possoResponder && selecao.length > 0 && (
                <>
                  {selecao.length === lacunas && (
                    <Botao variante="destaque" disabled={ocupado} onClick={() => enviarSelecao(selecao)}>
                      Enviar resposta
                    </Botao>
                  )}
                  <Botao variante="secundario" className="border-[#000001]! bg-[#ecddd9]! text-[#000001]!" onClick={() => setSelecao([])}>
                    Limpar
                  </Botao>
                </>
              )}
              {fase === "respondendo" && visao.minhaJogada && (
                <Botao variante="secundario" className="border-[#000001]! bg-[#ecddd9]! text-[#000001]!" disabled={ocupado} onClick={() => jogar({ tipo: "recolher" })}>
                  Recolher minha carta
                </Botao>
              )}
            </div>
            <ul
              ref={cartasDaMaoRef}
              style={celular ? { zoom: AUMENTO.mao } : undefined}
              className={`pointer-events-auto flex gap-2 overflow-x-auto bg-black/55 px-3 pb-3 pt-2 ${celular ? "w-full max-w-full" : "w-full @min-[640px]:w-auto @min-[640px]:justify-center @min-[640px]:gap-0 @min-[640px]:overflow-visible @min-[640px]:bg-transparent @min-[640px]:p-0 @min-[640px]:[&>li+li]:-ml-5"}`}
            >
              {visao.mao.map((c, i) => {
                const marcada = selecao.indexOf(c.id);
                const podeMexer = possoResponder && !ocupado;
                const meio = (visao.mao.length - 1) / 2;
                return (
                  <li key={c.id} className={`shrink-0 hover:z-10 ${celular ? "" : "@min-[640px]:[transform:rotate(var(--giro))_translateY(var(--desce))]"}`} style={{ "--giro": `${(i - meio) * 2.2}deg`, "--desce": `${Math.abs(i - meio) * 5}px` } as React.CSSProperties}>
                    <button
                      type="button"
                      disabled={!podeMexer}
                      onPointerDown={podeMexer ? (ev) => comecarArrasto(ev, { tipo: "mao", id: c.id, texto: c.texto }) : undefined}
                      onClick={() => {
                        if (ignorarClique.current || !podeMexer) return;
                        tocar("carta", 0.4);
                        colocarNaPauta(c.id, false);
                      }}
                      aria-pressed={marcada >= 0}
                      aria-label={`${c.texto}${marcada >= 0 ? ` (escolhida, lacuna ${marcada + 1})` : ""}`}
                      className={`relative block transition-transform duration-150 disabled:cursor-default ${
                        celular
                          ? `${podeMexer ? "cursor-grab touch-pan-x" : ""} ${marcada >= 0 ? "-translate-y-2" : ""}`
                          : `@min-[640px]:translate-y-[38%] @min-[640px]:[@media(max-height:560px)]:translate-y-[62%] ${podeMexer ? "cursor-grab touch-pan-x @min-[640px]:touch-none @min-[640px]:hover:translate-y-0" : "@min-[640px]:hover:translate-y-[20%]"} ${marcada >= 0 ? "-translate-y-2 @min-[640px]:translate-y-[5%]" : ""}`
                      } ${arrasto?.tipo === "mao" && arrasto.id === c.id ? "opacity-30" : ""}`}
                    >
                      <span className="block shadow-[0_10px_18px_rgba(0,0,0,.55)]">
                        <CartaResposta texto={c.texto} destaque={marcada >= 0} />
                      </span>
                      {marcada >= 0 && lacunas > 1 && <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-marca text-xs font-bold text-[#000001]">{marcada + 1}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Barra de reações */}
        <div className="absolute left-2 top-1/2 z-40 flex -translate-y-1/2 flex-col gap-1 bg-black/55 p-1" role="group" aria-label="Reagir">
          {REACOES.map((emoji) => (
            <button key={emoji} type="button" onClick={() => enviarReacao(emoji)} className="flex size-11 items-center justify-center text-2xl transition-transform hover:scale-125 active:scale-90" aria-label={`Reagir com ${emoji}`}>
              {emoji}
            </button>
          ))}
        </div>

        {/* Reações de todo mundo */}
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

        {/* A carta que estou arrastando */}
        {arrasto && (
          <div ref={fantasmaRef} className="pointer-events-none absolute left-0 top-0 z-50 origin-top-left will-change-transform" style={{ transform: `translate3d(${arrasto.x}px, ${arrasto.y}px, 0)` }}>
            <div style={celular ? { zoom: AUMENTO.mao } : undefined} className="-translate-x-1/2 -translate-y-1/2 rotate-3 drop-shadow-[0_18px_18px_rgba(0,0,0,.5)]">
              {arrasto.tipo === "mao" ? (
                <CartaResposta texto={arrasto.texto} destaque />
              ) : (
                <div className="flex gap-1">
                  {arrasto.textos.map((t, i) => (
                    <CartaResposta key={i} texto={t} destaque />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <p className={`rotulo pointer-events-none absolute left-3 z-30 text-[10px] text-white/60 ${mostrarMao ? "bottom-[156px] @min-[640px]:bottom-2" : "bottom-2"}`} style={celular && mostrarMao ? { bottom: alturaDaMao + 6 } : undefined}>{conectado ? "● Ao vivo" : "○ Reconectando…"}</p>
        </div>
      </div>
    </FotosDeAvatar>
  );
}
