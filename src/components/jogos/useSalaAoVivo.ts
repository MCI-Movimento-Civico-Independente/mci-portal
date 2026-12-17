"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { canalDaSala } from "@/lib/jogos/catalogo";

// Canal ao vivo de uma sala: quem está online (presence), as mãozinhas de cada um (broadcast,
// sem passar pelo banco) e o aviso do servidor de que o estado do jogo mudou.
//
// As mãozinhas não passam pelo estado do React: ficam num quadro (Map) que a camada das mãos lê
// a cada quadro de animação. Assim a mesa não se redesenha 20 vezes por segundo por jogador.

/** Posição de uma mão. x e y vão de 0 a 1 no palco da mesa; naMao = a pessoa está mexendo nas próprias cartas. */
export type Cursor = { x: number; y: number; segurando: boolean; naMao: boolean; visto: number };
export type PosicaoDaMao = { x: number; y: number; segurando: boolean; naMao?: boolean } | null;

export type QuadroDeMaos = {
  mapa: Map<string, Cursor>;
  /** Avisa quando entra ou sai alguém (para a camada criar ou remover a mão). */
  ouvir: (fn: () => void) => () => void;
};

const INTERVALO_CURSOR_MS = 50; // até 20 posições por segundo
const CURSOR_SOME_MS = 6000;

/** Reações que dá para mandar na mesa. Quem recebe só aceita estas. */
export const REACOES = ["😂", "😱", "🤨", "🤔", "🫢", "👀", "👍", "👎"] as const;

export function useSalaAoVivo({
  salaId,
  eu,
  nome,
  ligado,
  aoMudarEstado,
  aoReagir,
}: {
  salaId: string;
  eu: string;
  nome: string;
  ligado: boolean;
  aoMudarEstado: (versao: number) => void;
  aoReagir?: (id: string, emoji: string) => void;
}) {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [conectado, setConectado] = useState(false);
  const canalRef = useRef<RealtimeChannel | null>(null);
  const envios = useRef(new Map<string, { ultimo: number; pendente: ReturnType<typeof setTimeout> | null }>());
  const aoMudar = useRef(aoMudarEstado);
  const aoReagirRef = useRef(aoReagir);
  useEffect(() => {
    aoMudar.current = aoMudarEstado;
    aoReagirRef.current = aoReagir;
  }, [aoMudarEstado, aoReagir]);

  const [quadro] = useState<QuadroDeMaos & { avisar: () => void }>(() => {
    const ouvintes = new Set<() => void>();
    return {
      mapa: new Map(),
      ouvir: (fn) => {
        ouvintes.add(fn);
        return () => ouvintes.delete(fn);
      },
      avisar: () => ouvintes.forEach((fn) => fn()),
    };
  });

  /** Põe (ou tira) uma mão no quadro local. */
  const registrar = useCallback(
    (id: string, pos: PosicaoDaMao) => {
      const tinha = quadro.mapa.has(id);
      if (!pos) {
        if (tinha) {
          quadro.mapa.delete(id);
          quadro.avisar();
        }
        return;
      }
      quadro.mapa.set(id, { x: pos.x, y: pos.y, segurando: pos.segurando, naMao: !!pos.naMao, visto: Date.now() });
      if (!tinha) quadro.avisar();
    },
    [quadro],
  );

  useEffect(() => {
    if (!ligado) return;
    const supabase = createClient();
    let ativo = true;
    const canal = supabase.channel(canalDaSala(salaId), {
      config: { private: true, broadcast: { self: false }, presence: { key: eu } },
    });
    canal
      .on("broadcast", { event: "estado" }, ({ payload }) => aoMudar.current(Number(payload?.versao) || 0))
      .on("broadcast", { event: "cursor" }, ({ payload }) => {
        const id = String(payload?.id ?? "");
        if (!id || id === eu) return;
        if (payload.fora) return registrar(id, null);
        const x = Number(payload.x);
        const y = Number(payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        registrar(id, { x, y, segurando: !!payload.s, naMao: !!payload.m });
      })
      .on("broadcast", { event: "reacao" }, ({ payload }) => {
        const id = String(payload?.id ?? "");
        const emoji = String(payload?.e ?? "");
        if (!id || id === eu || !(REACOES as readonly string[]).includes(emoji)) return;
        aoReagirRef.current?.(id, emoji);
      })
      .on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(canal.presenceState()))));

    supabase.realtime.setAuth().finally(() => {
      if (!ativo) return;
      canal.subscribe((status) => {
        setConectado(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") canal.track({ nome });
      });
    });
    canalRef.current = canal;

    // Mão parada há muito tempo some (a pessoa saiu da aba, por exemplo). Bots são locais e não somem.
    const limpeza = setInterval(() => {
      const limite = Date.now() - CURSOR_SOME_MS;
      let mudou = false;
      for (const [id, c] of quadro.mapa) {
        if (c.visto < limite && !id.startsWith("bot-")) {
          quadro.mapa.delete(id);
          mudou = true;
        }
      }
      if (mudou) quadro.avisar();
    }, 2000);

    const pendentes = envios.current;
    return () => {
      ativo = false;
      clearInterval(limpeza);
      for (const e of pendentes.values()) if (e.pendente) clearTimeout(e.pendente);
      pendentes.clear();
      canalRef.current = null;
      supabase.removeChannel(canal);
    };
  }, [salaId, eu, nome, ligado, quadro, registrar]);

  /**
   * Manda a posição de uma mão (a minha, ou a de um bot, que a tela de quem criou a sala move).
   * Limita a ~20 por segundo por mão, sempre mandando a última posição.
   */
  const moverCursor = useCallback(
    (pos: PosicaoDaMao, id: string = eu) => {
      if (id !== eu) registrar(id, pos);
      const canal = canalRef.current;
      // Só pelo WebSocket: sem conexão, a mão não vai (o envio por HTTP seria pesado demais para isso).
      if (!canal || canal.state !== "joined") return;
      let e = envios.current.get(id);
      if (!e) {
        e = { ultimo: 0, pendente: null };
        envios.current.set(id, e);
      }
      const reg = e;
      const enviar = () => {
        reg.ultimo = Date.now();
        reg.pendente = null;
        canal.send({
          type: "broadcast",
          event: "cursor",
          payload: pos ? { id, x: +pos.x.toFixed(4), y: +pos.y.toFixed(4), s: pos.segurando ? 1 : 0, m: pos.naMao ? 1 : 0 } : { id, fora: 1 },
        });
      };
      if (reg.pendente) clearTimeout(reg.pendente);
      const espera = INTERVALO_CURSOR_MS - (Date.now() - reg.ultimo);
      if (espera <= 0) enviar();
      else reg.pendente = setTimeout(enviar, espera);
    },
    [eu, registrar],
  );

  /** Manda uma reação para a mesa (no máximo uma a cada 600 ms). */
  const ultimaReacao = useRef(0);
  const reagir = useCallback(
    (emoji: string) => {
      const agora = Date.now();
      if (agora - ultimaReacao.current < 600 || !(REACOES as readonly string[]).includes(emoji)) return false;
      ultimaReacao.current = agora;
      const canal = canalRef.current;
      if (canal && canal.state === "joined") canal.send({ type: "broadcast", event: "reacao", payload: { id: eu, e: emoji } });
      return true;
    },
    [eu],
  );

  return { online, maos: quadro as QuadroDeMaos, conectado, moverCursor, reagir };
}
