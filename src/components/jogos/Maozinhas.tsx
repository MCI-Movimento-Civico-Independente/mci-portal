"use client";

import { memo, useEffect, useRef, useState, type RefObject } from "react";
import type { QuadroDeMaos } from "./useSalaAoVivo";

// As mãozinhas dos outros jogadores por cima da mesa. Cada mão desliza até a última posição
// recebida (interpolação a cada quadro), mexendo direto no transform do elemento: o React só
// redesenha quando alguém entra ou sai.

export type DonoDaMao = { nome: string; cor: string };

/** Mão aberta apontando (a ponta do indicador é a posição do cursor). Desenho próprio. */
export function MaoApontando({ cor, tamanho = 30 }: { cor: string; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho * 1.15} viewBox="0 0 32 37" aria-hidden="true" style={{ filter: "drop-shadow(0 3px 2px rgba(0,0,0,.45))" }}>
      <path
        d="M8 5a3 3 0 0 1 6 0v8.6l.7-.1a2.8 2.8 0 0 1 3.2 2.1l.1.3.8-.2a2.8 2.8 0 0 1 3.4 2l.1.4.7-.1a2.7 2.7 0 0 1 3.2 2.2l.8 4.8c.6 3.6-.4 7.2-2.8 9.9L22.6 36H12.3l-7.4-8.7a3 3 0 0 1 4.3-4.2L8 21.8Z"
        fill={cor}
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M14 13.6v6.2M18 15.9v4.4M22 18.2v3.4" stroke="rgba(0,0,0,.35)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Mão fechada, segurando uma carta. */
export function MaoSegurando({ cor, tamanho = 30 }: { cor: string; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 32 32" aria-hidden="true" style={{ filter: "drop-shadow(0 3px 2px rgba(0,0,0,.45))" }}>
      <path
        d="M5 13a3 3 0 0 1 5.5-1.6 3 3 0 0 1 5.4-.6 3 3 0 0 1 5.3.4 3 3 0 0 1 5.8 1.3v7.2C27 25.6 23.4 30 18.3 30h-3.6C9.4 30 5 25.8 5 20.6Z"
        fill={cor}
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10.5 11.4v5M15.9 10.8v5.4M21.2 11.2v5.2" stroke="rgba(0,0,0,.35)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

type Props = {
  maos: QuadroDeMaos;
  /** Quem é cada mão (nome e cor). Mãos de quem não está na mesa não aparecem. */
  donos: Record<string, DonoDaMao>;
  /** Onde fica o lugar de cada jogador no palco (0 a 1), para mostrar quem está mexendo nas próprias cartas. */
  lugaresRef: RefObject<Record<string, { x: number; y: number }>>;
};

export const Maozinhas = memo(function Maozinhas({ maos, donos, lugaresRef }: Props) {
  const [ids, setIds] = useState<string[]>(() => [...maos.mapa.keys()]);
  const elementos = useRef(new Map<string, HTMLDivElement>());
  const mostradas = useRef(new Map<string, { x: number; y: number; segurando: boolean | null }>());

  useEffect(() => maos.ouvir(() => setIds([...maos.mapa.keys()])), [maos]);

  useEffect(() => {
    let quadro = 0;
    const passo = () => {
      for (const [id, el] of elementos.current) {
        const alvo = maos.mapa.get(id);
        if (!alvo) continue;
        let { x, y } = alvo;
        // Mexendo na própria mão de cartas: a mão aparece no lugar da pessoa, balançando de leve.
        if (alvo.naMao) {
          const lugar = lugaresRef.current?.[id];
          if (lugar) {
            const t = performance.now() / 380 + id.length;
            x = lugar.x + Math.sin(t) * 0.012;
            y = lugar.y - 0.05 + Math.cos(t * 1.3) * 0.008;
          }
        }
        let m = mostradas.current.get(id);
        if (!m) {
          m = { x, y, segurando: null };
          mostradas.current.set(id, m);
        }
        m.x += (x - m.x) * 0.35;
        m.y += (y - m.y) * 0.35;
        el.style.transform = `translate3d(${(m.x * 100).toFixed(3)}cqw, ${(m.y * 100).toFixed(3)}cqh, 0)`;
        el.style.opacity = "1";
        if (m.segurando !== alvo.segurando) {
          m.segurando = alvo.segurando;
          el.dataset.segurando = alvo.segurando ? "1" : "0";
        }
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [maos, lugaresRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 [container-type:size]" aria-hidden="true">
      {ids.map((id) => {
        const dono = donos[id];
        if (!dono) return null;
        return (
          <div
            key={id}
            ref={(el) => {
              if (el) elementos.current.set(id, el);
              else {
                elementos.current.delete(id);
                mostradas.current.delete(id);
              }
            }}
            data-segurando="0"
            className="group absolute left-0 top-0 opacity-0 will-change-transform"
          >
            <div className="-translate-x-[9px] -translate-y-[3px] group-data-[segurando=1]:hidden">
              <MaoApontando cor={dono.cor} />
            </div>
            <div className="relative hidden -translate-x-1/2 -translate-y-1/2 group-data-[segurando=1]:block">
              <div className="h-[84px] w-[60px] -rotate-6 border-2 border-[#000001] bg-marca shadow-[0_12px_18px_rgba(0,0,0,.5)]" />
              <div className="absolute -bottom-3 -right-4">
                <MaoSegurando cor={dono.cor} />
              </div>
            </div>
            <span className="ml-5 mt-0.5 block w-max px-1.5 py-0.5 text-[11px] font-bold text-white shadow-[0_2px_4px_rgba(0,0,0,.4)]" style={{ background: dono.cor }}>
              {dono.nome}
            </span>
          </div>
        );
      })}
    </div>
  );
});
