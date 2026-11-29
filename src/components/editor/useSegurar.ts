import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

const TEMPO = 450;
/** Quanto o dedo pode se mexer antes de contar como rolagem. */
const FOLGA = 10;

/**
 * Segurar o dedo (ou a caneta) abre as ferramentas de um bloco; tocar fora fecha. O mouse
 * não passa por aqui: com ele as ferramentas aparecem ao passar por cima.
 */
export function useSegurar() {
  const [aberto, setAberto] = useState(false);
  const area = useRef<HTMLElement>(null);
  const espera = useRef<{ timer: number; x: number; y: number } | null>(null);
  /** O toque atual foi um toque longo: o clique que vem junto não conta. */
  const segurou = useRef(false);
  const dedo = useRef(false);

  const soltar = () => {
    if (espera.current) window.clearTimeout(espera.current.timer);
    espera.current = null;
  };
  const abrir = () => {
    soltar();
    segurou.current = true;
    setAberto(true);
  };

  useEffect(() => () => soltar(), []);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => {
      if (!area.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  return {
    aberto,
    area,
    fechar: () => setAberto(false),
    /** No clique: true se ele não deve fazer nada (fim do toque longo ou toque para fechar). */
    consumirToque() {
      if (segurou.current) {
        segurou.current = false;
        return true;
      }
      if (!aberto) return false;
      setAberto(false);
      return true;
    },
    eventos: {
      onPointerDown(e: PointerEvent) {
        soltar();
        segurou.current = false;
        dedo.current = e.pointerType !== "mouse";
        if (dedo.current) espera.current = { timer: window.setTimeout(abrir, TEMPO), x: e.clientX, y: e.clientY };
      },
      onPointerMove(e: PointerEvent) {
        const inicio = espera.current;
        if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > FOLGA) soltar();
      },
      onPointerUp: soltar,
      onPointerCancel: soltar,
      /** No toque, o menu do navegador ("salvar imagem") não aparece por cima. */
      onContextMenu(e: MouseEvent) {
        if (!dedo.current) return;
        e.preventDefault();
        abrir();
      },
    },
  };
}
