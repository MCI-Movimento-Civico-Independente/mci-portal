"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TbArrowLeft, TbCheck, TbCopy, TbCrown, TbEye, TbGavel, TbMaximize, TbMinimize, TbRobot, TbUsers, TbVolume, TbVolumeOff, TbX } from "react-icons/tb";
import { Avatar, FotosDeAvatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { jogarJabutiAction, lerVisaoJabutiAction, type JogadaJabuti } from "@/app/comunidade/jogos/acoes-jabuti";
import { MIN_JOGADORES, REJEICOES_PARA_TRAVAR, type Lado, type Visao } from "@/lib/jogos/jabuti/motor";
import { REACOES, useSalaAoVivo } from "../useSalaAoVivo";
import { Maozinhas, type DonoDaMao } from "../Maozinhas";
import { FELTROS, PlacaDoLugar, SalaDeJogos, TampoDaMesa } from "../Ambiente";
import { definirMudo, destravarAudio, estaMudo, tocar } from "../sons";
import { Jabuti } from "./Jabuti";

// A mesa do Emenda Jabuti: a mesma sala de jogos do Plenário, com feltro azul.
// O servidor guarda os papéis; esta tela só mostra a visão de quem está nela.
// Na mesa ficam os lugares (com a presidência, a comissão e os votos), o placar dos 5 projetos
// e o projeto da vez. As decisões (montar comissão, votar) ficam no painel de baixo.

type Inicial = { visao: Visao; versao: number; fotos: Record<string, string> } | null;

const CORES = ["#d54a24", "#2f8f4e", "#8660c6", "#1f6690", "#b8860b", "#c9306e", "#0f7c7c", "#8a5a3b", "#55504e", "#2f4bd1"];

const PALCO = {
  deitado: { w: 1280, h: 800, mesa: { left: 90, top: 30, width: 1100, height: 700 }, inclinacao: 30, perspectiva: 1700 },
  emPe: { w: 800, h: 1180, mesa: { left: 30, top: 40, width: 740, height: 1080 }, inclinacao: 18, perspectiva: 1600 },
};

const SEGUNDOS_PARA_PROXIMO = 7;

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
/** No celular, cabeçalho e painel ficam maiores para dar para ler e tocar. */
const AUMENTO = { cabecalho: 1.6, painel: 1.5, placar: 1.45 };

const pausaDosBots = () => 700 + Math.random() * 1300;

const NOME_DO_LADO: Record<Lado, string> = { limpo: "Mandato Limpo", oculto: "Bancada Oculta" };

const COR_SIM = "#2f8f4e";
const COR_NAO = "#c9300a";

export function MesaJabuti({ salaId, codigo, nomeDaSala, eu, meuNome, inicial, voltar = "/comunidade/jogos" }: { salaId: string; codigo: string; nomeDaSala: string; eu: string; meuNome: string; inicial: Inicial; voltar?: string }) {
  const router = useRouter();
  const [visao, setVisao] = useState<Visao | null>(inicial?.visao ?? null);
  const [fotos, setFotos] = useState<Record<string, string>>(inicial?.fotos ?? {});
  const versaoRef = useRef(inicial?.versao ?? -1);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDeEntrada, setErroDeEntrada] = useState<string | null>(null);
  const [ocupado, iniciarTransicao] = useTransition();
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [copiado, setCopiado] = useState(false);
  const [placarAberto, setPlacarAberto] = useState(false);
  const [papelAberto, setPapelAberto] = useState(false);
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
      const r = await lerVisaoJabutiAction(salaId);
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
    (jogada: JogadaJabuti, depois?: () => void) => {
      setErro(null);
      iniciarTransicao(async () => {
        const r = await jogarJabutiAction(salaId, jogada);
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
    async (jogada: JogadaJabuti) => {
      const r = await jogarJabutiAction(salaId, jogada);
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
    jogarJabutiAction(salaId, { tipo: "entrar" }).then((r) => {
      if (r.ok) aplicarResposta(r);
      else setErroDeEntrada(r.erro);
    });
  }, [inicial, salaId, aplicarResposta]);

  const temVisao = !!visao;

  // Reações
  const visaoRef = useRef(visao);
  useEffect(() => {
    visaoRef.current = visao;
  }, [visao]);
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

  // ---------- Palco ----------

  const [palco, setPalco] = useState({ escala: 0.5, emPe: false });
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const medir = () => {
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
  }, [visao, palco, noPalco]);

  // Minha mãozinha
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

  const fase = visao?.fase;
  const souAnfitriao = visao?.anfitriao === eu;
  const presidente = visao?.jogadores.find((j) => j.presidente) ?? null;
  const souPresidente = presidente?.id === eu;
  const euNaPartida = !!visao?.jogadores.find((j) => j.id === eu)?.naPartida && fase !== "saguao";
  const chaveDaRodada = visao ? `${visao.partida}:${visao.projeto}:${visao.rejeicoes}:${fase}` : "";

  // Limpa a escolha da comissão a cada rodada nova.
  const [rodadaDaEscolha, setRodadaDaEscolha] = useState(chaveDaRodada);
  if (rodadaDaEscolha !== chaveDaRodada) {
    setRodadaDaEscolha(chaveDaRodada);
    setEscolhidos([]);
  }

  // Papel secreto: abre sozinho no começo de cada partida.
  const papelVisto = useRef(inicial?.visao.partida ?? 0);
  useEffect(() => {
    if (!visao || !visao.meuLado || visao.partida === papelVisto.current || fase === "saguao") return;
    papelVisto.current = visao.partida;
    const t = setTimeout(() => setPapelAberto(true), 0);
    return () => clearTimeout(t);
  }, [visao, fase]);

  // Resultado: o próximo projeto começa sozinho.
  const [contagem, setContagem] = useState<number | null>(null);
  const numeroDoProjeto = visao?.projeto ?? 0;
  useEffect(() => {
    if (fase !== "resultado") return;
    const inicio = Date.now();
    const tique = () => setContagem(Math.max(0, Math.ceil((inicio + SEGUNDOS_PARA_PROXIMO * 1000 - Date.now()) / 1000)));
    const primeiro = setTimeout(tique, 0);
    const relogio = setInterval(tique, 250);
    const proximo = setTimeout(() => void jogarEmSilencio({ tipo: "proximo" }), (souAnfitriao ? SEGUNDOS_PARA_PROXIMO : SEGUNDOS_PARA_PROXIMO * 2 + Math.random() * 3) * 1000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(relogio);
      clearTimeout(proximo);
      setContagem(null);
    };
  }, [fase, numeroDoProjeto, souAnfitriao, jogarEmSilencio]);

  // Bots: só a tela de quem criou a sala move.
  const vezDosBots = !!visao?.vezDosBots && souAnfitriao;
  const versaoDosBots = visao ? `${chaveDaRodada}:${visao.jogadores.filter((j) => j.votou).length}` : "";
  useEffect(() => {
    if (!vezDosBots) return;
    const t = setTimeout(() => void jogarEmSilencio({ tipo: "bots" }), pausaDosBots());
    return () => clearTimeout(t);
  }, [vezDosBots, versaoDosBots, jogarEmSilencio]);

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
    const votaram = (v: Visao) => v.jogadores.filter((j) => j.votou).length;
    const pessoas = (v: Visao) => v.jogadores.filter((j) => j.ativo).length;
    if (visao.fase === "fim" && a.fase !== "fim") tocar("fanfarra");
    else if (visao.fase === "resultado" && a.fase !== "resultado") tocar(visao.placar.at(-1) === "ok" ? "ponto" : "virar");
    else if (visao.fase === "comissao" && visao.partida !== a.partida) tocar("embaralhar");
    else if (visao.ultimaVotacao && visao.ultimaVotacao !== a.ultimaVotacao && (a.fase === "votacao")) tocar("embaralhar", 0.7);
    else if (votaram(visao) > votaram(a)) tocar("carta", 0.6);
    else if (visao.fase === "votacao" && a.fase === "comissao") tocar("virar");
    else if (pessoas(visao) > pessoas(a)) tocar("entrou");
  }, [visao]);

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
  const jogando = ativos.filter((j) => j.naPartida || fase === "saguao" || fase === "fim");
  const corDe = (id: string) => CORES[Math.max(0, visao.jogadores.findIndex((j) => j.id === id)) % CORES.length];
  const nomeDe = (id: string | null) => (id === eu ? "Você" : (visao.jogadores.find((j) => j.id === id)?.nome ?? "Alguém"));
  const curto = (j: { id: string; nome: string; bot: boolean }) => (j.id === eu ? "Você" : j.bot ? j.nome.replace(/^Bot /, "") : j.nome.split(" ")[0]);
  const ultimo = visao.resultados.at(-1) ?? null;
  const votosVisiveis = visao.ultimaVotacao && (fase === "projeto" || fase === "comissao") ? visao.ultimaVotacao : null;
  const euNaComissao = visao.comissao.includes(eu);
  const faltamVotos = jogando.filter((j) => j.naPartida && !j.votou).length;

  // Lugares: eu embaixo, os outros na ordem da mesa.
  const naMesa = fase === "saguao" ? ativos : ativos.filter((j) => j.naPartida || j.id === eu);
  const minhaPosicao = Math.max(0, naMesa.findIndex((j) => j.id === eu));
  const lugares = naMesa.map((j, i) => {
    const angulo = Math.PI / 2 + (2 * Math.PI * (i - minhaPosicao)) / Math.max(naMesa.length, 1);
    return { j, x: 50 + (palco.emPe ? 38 : 45) * Math.cos(angulo), y: 50 + 45.5 * Math.sin(angulo) };
  });

  const alternarEscolhido = (id: string) => {
    if (!(fase === "comissao" && souPresidente)) return;
    tocar("carta", 0.4);
    setEscolhidos((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= visao.tamanhoDaComissao ? s : [...s, id]));
  };

  let aviso: string;
  if (fase === "saguao") aviso = ativos.length < MIN_JOGADORES ? `Esperando gente: precisa de pelo menos ${MIN_JOGADORES} pessoas.` : souAnfitriao ? "Todo mundo na chamada? Abra a sessão." : `Esperando ${nomeDe(visao.anfitriao)} abrir a sessão.`;
  else if (fase === "comissao")
    aviso = souPresidente ? `Você preside. Escolha ${visao.tamanhoDaComissao} pessoas para a comissão.` : `${nomeDe(presidente?.id ?? null)} está montando a comissão.`;
  else if (fase === "votacao") aviso = visao.meuVoto !== null || !euNaPartida ? `Esperando ${faltamVotos} ${faltamVotos === 1 ? "voto" : "votos"}.` : "Todo mundo vota: aprovar ou rejeitar esta comissão?";
  else if (fase === "projeto") aviso = euNaComissao && visao.meuVotoNoProjeto === null ? "Você está na comissão. Vote o projeto em segredo." : "A comissão está votando o projeto em segredo.";
  else if (fase === "resultado") aviso = ultimo?.caiu ? `${ultimo.jabutis} ${ultimo.jabutis === 1 ? "jabuti" : "jabutis"} na votação. O projeto caiu!` : "Nenhum jabuti. Projeto aprovado!";
  else aviso = visao.motivo ?? "Sessão encerrada.";

  const placarDosJogadores = (
    <ul className="flex flex-col gap-1" aria-label="Jogadores">
      {ativos.map((j) => {
        const estaOnline = online.has(j.id) || j.id === eu || j.bot;
        return (
          <li key={j.id} className={`flex min-h-10 items-center gap-2 bg-black/55 py-1 pl-1 pr-2 text-white ${estaOnline ? "" : "opacity-50"}`} style={{ boxShadow: `inset 4px 0 0 ${corDe(j.id)}` }}>
            <span className="ml-1.5">
              <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="md" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-bold">
              {j.nome}
              {j.id === eu && <span className="font-normal text-white/60"> (você)</span>}
              {fase !== "saguao" && fase !== "fim" && !j.naPartida && <span className="font-normal text-white/60"> · assiste</span>}
            </span>
            {j.presidente && <TbGavel className="text-ouro" aria-label="preside" />}
            {j.votou && <TbCheck className="text-[#7ee29a]" aria-label="já votou" />}
            {j.lado === "oculto" && j.id !== eu && <Jabuti className="h-4 w-5" titulo="Bancada Oculta" />}
            {j.id === visao.anfitriao && <TbCrown className="text-ouro" aria-label="criou a sala" />}
            {j.bot && <TbRobot className="text-white/70" aria-label="bot" />}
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

  const botaoDaBarra = "flex min-h-10 min-w-10 items-center justify-center gap-1 px-2 text-[11px] font-bold hover:bg-white/15";
  const botaoGrande = "flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 border-2 border-[#000001] font-impacto text-2xl uppercase leading-none text-white shadow-[0_6px_0_#000001] transition-transform active:translate-y-1 active:shadow-none disabled:opacity-50";

  // Painel de baixo: a decisão da vez.
  let painel: React.ReactNode = null;
  if (fase === "comissao" && souPresidente) {
    const faltam = visao.tamanhoDaComissao - escolhidos.length;
    painel = (
      <>
        <p className="text-sm font-bold">Toque nos lugares da mesa ou nos nomes para montar a comissão ({escolhidos.length} de {visao.tamanhoDaComissao}).</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {jogando.map((j) => {
            const marcado = escolhidos.includes(j.id);
            return (
              <button key={j.id} type="button" onClick={() => alternarEscolhido(j.id)} aria-pressed={marcado} className={`flex min-h-10 items-center gap-1.5 border-2 py-1 pl-1 pr-3 text-sm font-bold ${marcado ? "border-ouro bg-ouro text-[#000001]" : "border-white/30 bg-black/40 text-white"}`}>
                <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="sm" />
                {curto(j)}
              </button>
            );
          })}
        </div>
        <Botao variante="destaque" disabled={ocupado || faltam !== 0} onClick={() => jogar({ tipo: "propor", membros: escolhidos })}>
          {faltam === 0 ? "Propor comissão" : `Propor comissão · ${faltam === 1 ? "falta 1" : `faltam ${faltam}`}`}
        </Botao>
      </>
    );
  } else if (fase === "votacao" && euNaPartida && visao.meuVoto === null) {
    painel = (
      <div className="flex w-full max-w-md gap-3">
        <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "votar", aprovar: true })} className={botaoGrande} style={{ background: COR_SIM }}>
          <TbCheck size={22} aria-hidden="true" /> Aprovar
        </button>
        <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "votar", aprovar: false })} className={botaoGrande} style={{ background: COR_NAO }}>
          <TbX size={22} aria-hidden="true" /> Rejeitar
        </button>
      </div>
    );
  } else if (fase === "projeto" && euNaComissao && visao.meuVotoNoProjeto === null) {
    painel = (
      <>
        <p className="rotulo text-[11px] text-ouro">{"// voto secreto · ninguém vê o seu"}</p>
        <div className="flex w-full max-w-md gap-3">
          <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "votarProjeto", aprovar: true })} className={botaoGrande} style={{ background: COR_SIM }}>
            <TbCheck size={22} aria-hidden="true" /> Aprovar
          </button>
          {visao.meuLado === "oculto" && (
            <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "votarProjeto", aprovar: false })} className={botaoGrande} style={{ background: "#e83c11" }}>
              <Jabuti className="h-6 w-8" corpo="#ffffff" /> Jabuti
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <FotosDeAvatar value={fotos}>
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
            <Jabuti className="hidden h-6 w-8 shrink-0 @min-[640px]:block" />
            <h1 className="min-w-0 truncate font-impacto text-lg uppercase leading-none @min-[640px]:text-2xl">{nomeDaSala}</h1>
            <button type="button" onClick={copiarLink} className={`rotulo border border-white/30 ${botaoDaBarra}`}>
              <TbCopy aria-hidden="true" /> {copiado ? "Copiado!" : codigo}
            </button>
            {visao.meuLado && (
              <button type="button" onClick={() => setPapelAberto(true)} className={`rotulo border border-ouro/60 text-ouro ${botaoDaBarra}`}>
                <TbEye aria-hidden="true" /> Meu papel
              </button>
            )}
            <span className={`rotulo ml-auto hidden whitespace-nowrap text-[10px] text-white/70 ${celular ? "" : "@min-[768px]:inline"}`}>{fase !== "saguao" && fase !== "fim" ? `Projeto ${visao.projeto + 1} de 5` : `${ativos.length} de ${visao.config.maxJogadores} lugares`}</span>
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

          {/* Aviso da vez e erros */}
          <div style={{ top: topo + 8 }} className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-3">
            <p role="status" className={`max-w-xl px-4 py-2 text-center text-sm font-bold shadow-[0_6px_16px_rgba(0,0,0,.4)] ${fase === "resultado" ? (ultimo?.caiu ? "bg-marca text-[#000001]" : "bg-ouro text-[#000001]") : "bg-[#000001]/80 text-white"}`}>
              {aviso}
              {fase === "resultado" && contagem !== null && <span className="font-normal"> Próximo projeto em {contagem}s.</span>}
            </p>
            {fase === "comissao" && souAnfitriao && !souPresidente && !presidente?.bot && (
              <button type="button" disabled={ocupado} onClick={() => jogar({ tipo: "pularPresidencia" })} className="rotulo pointer-events-auto -mt-1 min-h-8 px-2 text-[10px] text-white/70 underline hover:text-white">
                Presidente sumiu? Passar a vez
              </button>
            )}
            {erro && (
              <p role="alert" className="pointer-events-auto max-w-xl border-2 border-[#000001] bg-marca px-4 py-2 text-sm font-bold text-[#000001]">
                {erro}
              </p>
            )}
          </div>

          {/* Jogadores à direita (no celular, no botão de jogadores) */}
          <aside
            style={{ top: topo + 8, ...(celular ? { zoom: AUMENTO.placar } : {}), maxHeight: (alturaDaJanela / encolhimento - topo - 24) / (celular ? AUMENTO.placar : 1) }}
            className={`absolute right-2 z-30 w-64 overflow-y-auto ${celular ? "" : "@min-[1024px]:block"} ${placarAberto ? "block" : "hidden"}`}
          >
            {placarDosJogadores}
          </aside>

          {/* A mesa */}
          <div ref={areaRef} style={{ top: topo, bottom: painel ? (celular ? 230 : 150) : 0 }} className="absolute inset-x-0 isolate z-0">
            <div
              ref={palcoRef}
              className="absolute left-1/2 top-1/2"
              style={{ width: desenho.w, height: desenho.h, transform: `translate(-50%, -50%) scale(${palco.escala})`, perspective: celular ? undefined : desenho.perspectiva }}
            >
              <div className={`absolute ${celular ? "" : "[transform-style:preserve-3d]"}`} style={{ ...desenho.mesa, transform: celular ? undefined : `rotateX(${desenho.inclinacao}deg)` }}>
                <TampoDaMesa rotulo="Emenda Jabuti" leve={celular} feltro={FELTROS.azul}>
                  {/* Lugares na borda */}
                  {lugares.map(({ j, x, y }) => {
                    const voto = votosVisiveis && j.id in votosVisiveis.votos ? votosVisiveis.votos[j.id] : null;
                    const naComissao = j.naComissao || (fase === "comissao" && escolhidos.includes(j.id));
                    const clicavel = fase === "comissao" && souPresidente;
                    return (
                      <div key={j.id} data-lugar={j.id} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1" style={{ left: `${x}%`, top: `${y}%` }}>
                        <button type="button" disabled={!clicavel} onClick={() => alternarEscolhido(j.id)} aria-pressed={clicavel ? naComissao : undefined} className={`block ${clicavel ? "cursor-pointer" : "cursor-default"} ${naComissao ? "outline-4 outline-offset-2 outline-ouro" : ""}`}>
                          <PlacaDoLugar cor={corDe(j.id)}>
                            <Avatar pessoa={{ id: j.id, nome: j.nome }} tamanho="lg" />
                            {j.bot && <TbRobot aria-label="bot" />}
                            <span>{curto(j)}</span>
                            {j.presidente && <TbGavel className="text-[22px]" aria-label="preside" />}
                            {j.lado === "oculto" && j.id !== eu && <Jabuti className="h-5 w-6" titulo="Bancada Oculta" />}
                            {j.votou && <TbCheck className="text-[22px]" aria-label="já votou" />}
                          </PlacaDoLugar>
                        </button>
                        <span className="flex gap-1">
                          {j.presidente && <span className="rotulo bg-ouro px-1.5 py-0.5 text-[11px] font-bold text-[#000001]">Preside</span>}
                          {naComissao && <span className="rotulo bg-[#ECEEF3] px-1.5 py-0.5 text-[11px] font-bold text-[#000001]">Comissão</span>}
                          {voto !== null && (
                            <span className="rotulo px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: voto ? COR_SIM : COR_NAO }}>
                              {voto ? "Sim" : "Não"}
                            </span>
                          )}
                          {fase === "fim" && j.lado && (
                            <span className={`rotulo px-1.5 py-0.5 text-[11px] font-bold ${j.lado === "oculto" ? "bg-marca text-[#000001]" : "bg-[#ECEEF3] text-[#000001]"}`}>{NOME_DO_LADO[j.lado]}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}

                  {/* Centro: placar dos projetos, rejeições e o projeto da vez */}
                  <div className="absolute inset-[22%] flex flex-col items-center justify-center gap-5">
                    <div className="flex gap-3" aria-label="Placar dos projetos">
                      {[0, 1, 2, 3, 4].map((i) => {
                        const p = visao.placar[i];
                        const agora = !p && i === visao.projeto && fase !== "saguao" && fase !== "fim";
                        return (
                          <span
                            key={i}
                            className={`flex size-16 flex-col items-center justify-center border-[3px] font-impacto text-3xl leading-none shadow-[0_8px_12px_rgba(0,0,0,.45)] ${p === "ok" ? "border-[#000001] bg-ouro text-[#000001]" : p === "caiu" ? "border-[#000001] bg-marca text-[#000001]" : agora ? "border-white bg-white/15 text-white" : "border-white/30 bg-black/20 text-white/50"}`}
                            aria-label={`Projeto ${i + 1}: ${p === "ok" ? "aprovado" : p === "caiu" ? "derrubado" : agora ? "em votação" : "pendente"}`}
                          >
                            {p === "caiu" ? <Jabuti className="h-7 w-9" corpo="#000001" casco="#e83c11" /> : i + 1}
                          </span>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2" aria-label={`Rejeições seguidas: ${visao.rejeicoes} de ${REJEICOES_PARA_TRAVAR}`}>
                      <span className="rotulo text-[13px] text-white/70">Rejeições</span>
                      {Array.from({ length: REJEICOES_PARA_TRAVAR }, (_, i) => (
                        <span key={i} className={`size-4 rounded-full border-2 ${i < visao.rejeicoes ? "border-marca bg-marca" : "border-white/40"}`} />
                      ))}
                    </div>
                    {fase === "saguao" || fase === "fim" ? (
                      <div className="flex flex-col items-center gap-2 bg-[#2A2A22] px-8 py-5 text-center text-[#ECEEF3] shadow-[0_18px_26px_rgba(0,0,0,.55)]">
                        <Jabuti className="h-16 w-20" />
                        <span className="font-impacto text-4xl uppercase leading-none">Emenda Jabuti</span>
                      </div>
                    ) : (
                      <div className={`flex w-[340px] flex-col gap-2 border-2 border-[#ECEEF3] bg-[#ECEEF3] p-4 text-[#19191b] shadow-[0_18px_26px_rgba(0,0,0,.55)] ${fase === "resultado" ? "animate-[virar-carta_.35s_ease-out]" : ""}`}>
                        <span className="rotulo text-[12px] text-[#5a5a60]">
                          PL {visao.projeto + 1} · comissão de {visao.tamanhoDaComissao}
                          {visao.jabutisParaCair > 1 ? " · cai com 2 jabutis" : ""}
                        </span>
                        <strong className="font-impacto text-3xl uppercase leading-[1.02]">{fase === "resultado" && ultimo ? ultimo.titulo : visao.titulo}</strong>
                        {fase === "resultado" && ultimo && (
                          <span className={`rotulo self-start px-2 py-1 text-[14px] font-bold ${ultimo.caiu ? "bg-marca text-[#000001]" : "bg-ouro text-[#000001]"}`}>
                            {ultimo.caiu ? `Caiu · ${ultimo.jabutis} ${ultimo.jabutis === 1 ? "jabuti" : "jabutis"}` : "Aprovado"}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </TampoDaMesa>
              </div>
              <Maozinhas maos={maos} donos={donos} lugaresRef={lugaresRef} />
            </div>
          </div>

          {/* Saguão e fim: um quadro por cima da mesa */}
          {(fase === "saguao" || fase === "fim") && (
            <div style={celular ? { zoom: AUMENTO.painel } : undefined} className="absolute inset-x-0 top-1/2 z-30 mx-auto flex w-[26rem] max-w-[92%] -translate-y-1/2 flex-col items-start gap-3 border-2 border-[#000001] bg-[#ecddd9] p-5 text-[#000001] shadow-[0_24px_60px_rgba(0,0,0,.6)]">
              {fase === "saguao" ? (
                <>
                  <p className="font-impacto text-3xl uppercase leading-none">{ativos.length < MIN_JOGADORES ? "Chame a turma" : "Sessão pronta"}</p>
                  <p className="text-sm">
                    Mande o link ou o código <strong>{codigo}</strong>. {ativos.length} de {visao.config.maxJogadores} lugares ocupados.
                    {souAnfitriao && " Para testar sozinho, ponha bots na mesa."}
                  </p>
                  <p className="text-xs text-[#5e5452]">Abram uma chamada no WhatsApp, Meet ou Discord: a conversa é metade do jogo.</p>
                  {souAnfitriao && (
                    <div className="flex flex-wrap gap-2">
                      <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                        Abrir a sessão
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
                  <p className="font-impacto text-3xl uppercase leading-none">{visao.vencedor ? `${visao.vencedor === "limpo" ? "Mandatos Limpos" : "Bancada Oculta"} venceu!` : "Sessão suspensa"}</p>
                  {visao.meuLado && visao.vencedor && <p className="text-sm font-bold">{visao.meuLado === visao.vencedor ? "Você ganhou." : "Você perdeu."}</p>}
                  <p className="text-sm">{visao.motivo}</p>
                  <ul className="w-full text-sm">
                    {jogando
                      .filter((j) => j.lado)
                      .sort((a, b) => (a.lado === b.lado ? 0 : a.lado === "oculto" ? -1 : 1))
                      .map((j) => (
                        <li key={j.id} className="flex justify-between border-b border-[#000001]/15 py-1">
                          <span>{j.nome}</span>
                          <strong className={j.lado === "oculto" ? "text-[#c9300a]" : ""}>{NOME_DO_LADO[j.lado!]}</strong>
                        </li>
                      ))}
                  </ul>
                  {souAnfitriao ? (
                    <Botao variante="destaque" disabled={ocupado || ativos.length < MIN_JOGADORES} onClick={() => jogar({ tipo: "iniciar" })}>
                      Jogar de novo
                    </Botao>
                  ) : (
                    <p className="text-xs text-[#5e5452]">Esperando {nomeDe(visao.anfitriao)} abrir outra sessão.</p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Papel secreto */}
          {papelAberto && visao.meuLado && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Seu papel secreto">
              <div style={celular ? { zoom: AUMENTO.painel } : undefined} className={`flex w-[24rem] max-w-full flex-col gap-3 border-2 p-6 shadow-[0_24px_60px_rgba(0,0,0,.6)] ${visao.meuLado === "oculto" ? "border-marca bg-[#19191b] text-[#ECEEF3]" : "border-[#ECEEF3] bg-[#ECEEF3] text-[#19191b]"}`}>
                <span className={`rotulo text-[11px] ${visao.meuLado === "oculto" ? "text-marca" : "text-[#5a5a60]"}`}>{visao.meuLado === "oculto" ? "// minoria infiltrada · só você vê" : "// maioria · só você vê"}</span>
                {visao.meuLado === "oculto" ? <Jabuti className="h-16 w-20" /> : <TbCheck size={56} aria-hidden="true" />}
                <p className="font-impacto text-4xl uppercase leading-none">{NOME_DO_LADO[visao.meuLado]}</p>
                <p className="text-sm">
                  {visao.meuLado === "oculto"
                    ? "Derrube 3 projetos com jabutis sem ser descoberto. Na comissão, você pode votar Aprovar ou Jabuti."
                    : "Aprove 3 projetos limpos. Descubra quem são os infiltrados pelos votos e pela conversa. Na comissão, você só pode aprovar."}
                </p>
                {visao.meuLado === "oculto" && (
                  <p className="text-sm">
                    <strong>Seus colegas de bancada: </strong>
                    {visao.jogadores
                      .filter((j) => j.lado === "oculto" && j.id !== eu)
                      .map((j) => j.nome)
                      .join(", ") || "nenhum"}
                  </p>
                )}
                <Botao variante="destaque" onClick={() => setPapelAberto(false)}>
                  Esconder e continuar
                </Botao>
              </div>
            </div>
          )}

          {/* Painel da decisão */}
          {painel && (
            <section aria-label="Sua decisão" style={celular ? { zoom: AUMENTO.painel } : undefined} className="absolute inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 bg-black/65 px-3 pb-4 pt-3">
              {painel}
            </section>
          )}

          {/* Reações */}
          <div className="absolute left-2 top-1/2 z-40 flex -translate-y-1/2 flex-col gap-1 bg-black/55 p-1" role="group" aria-label="Reagir">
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

          {!painel && (
            <p className="rotulo pointer-events-none absolute bottom-2 left-3 z-30 text-[10px] text-white/60">{conectado ? "● Ao vivo" : "○ Reconectando…"}</p>
          )}
        </div>
      </div>
    </FotosDeAvatar>
  );
}
