"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { canalDaSala } from "@/lib/jogos/catalogo";

// Canal ao vivo de uma sala: quem está online (presence), as mãozinhas de cada um (broadcast,
// sem passar pelo banco) e o aviso do servidor de que o estado do jogo mudou.

export type Cursor = { x: number; y: number; segurando: boolean; visto: number };

const INTERVALO_CURSOR_MS = 50; // até 20 posições por segundo
const CURSOR_SOME_MS = 6000;

export function useSalaAoVivo({ salaId, eu, nome, ligado, aoMudarEstado }: { salaId: string; eu: string; nome: string; ligado: boolean; aoMudarEstado: (versao: number) => void }) {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [cursores, setCursores] = useState<Record<string, Cursor>>({});
  const [conectado, setConectado] = useState(false);
  const canalRef = useRef<RealtimeChannel | null>(null);
  const ultimoEnvio = useRef(0);
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aoMudar = useRef(aoMudarEstado);
  useEffect(() => {
    aoMudar.current = aoMudarEstado;
  }, [aoMudarEstado]);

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
        if (payload.fora) {
          setCursores((c) => {
            const { [id]: _sai, ...resto } = c;
            void _sai;
            return resto;
          });
          return;
        }
        const x = Number(payload.x);
        const y = Number(payload.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        setCursores((c) => ({ ...c, [id]: { x, y, segurando: !!payload.s, visto: Date.now() } }));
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

    // Mãozinha parada há muito tempo some (a pessoa saiu da aba, por exemplo).
    const limpeza = setInterval(() => {
      const limite = Date.now() - CURSOR_SOME_MS;
      setCursores((c) => {
        const vivos = Object.entries(c).filter(([, v]) => v.visto > limite);
        return vivos.length === Object.keys(c).length ? c : Object.fromEntries(vivos);
      });
    }, 2000);

    return () => {
      ativo = false;
      clearInterval(limpeza);
      if (pendente.current) clearTimeout(pendente.current);
      canalRef.current = null;
      supabase.removeChannel(canal);
    };
  }, [salaId, eu, nome, ligado]);

  /** Manda a posição da minha mão (0 a 1, relativa à mesa). Limita a ~20 por segundo, sempre mandando a última. */
  const moverCursor = useCallback(
    (pos: { x: number; y: number; segurando: boolean } | null) => {
      const canal = canalRef.current;
      if (!canal) return;
      const enviar = () => {
        ultimoEnvio.current = Date.now();
        canal.send({ type: "broadcast", event: "cursor", payload: pos ? { id: eu, x: +pos.x.toFixed(4), y: +pos.y.toFixed(4), s: pos.segurando ? 1 : 0 } : { id: eu, fora: 1 } });
      };
      if (pendente.current) clearTimeout(pendente.current);
      const espera = INTERVALO_CURSOR_MS - (Date.now() - ultimoEnvio.current);
      if (espera <= 0) enviar();
      else pendente.current = setTimeout(enviar, espera);
    },
    [eu],
  );

  return { online, cursores, conectado, moverCursor };
}
