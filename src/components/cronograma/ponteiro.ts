// Segue o mouse (ou o dedo) depois que algo foi pego: avisa o deslocamento, rola a linha do
// tempo quando ele chega às beiradas e termina ao soltar ou com Esc.

type Opcoes = {
  rolagem: HTMLElement;
  /** Largura da coluna fixa à esquerda, que não faz parte da área de rolar. */
  coluna: number;
  /** Rolar também a página (para trazer a lista de baixo até a linha do tempo). */
  rolarPagina?: boolean;
  /** Cursor da tela inteira durante o arrasto. */
  classe: "arrastando" | "redimensionando";
  /** `dx` já conta o quanto a linha do tempo rolou. */
  aoMover: (p: { x: number; y: number; dx: number }) => void;
  /** `moveu` falso: foi só um clique. */
  aoSoltar: (moveu: boolean) => void;
  aoCancelar: () => void;
};

const BEIRADA = 40;
const PASSO = 12;

/** Devolve a função que encerra o acompanhamento (para quando a tela sai). */
export function seguirPonteiro(inicio: { pointerId: number; clientX: number; clientY: number }, o: Opcoes): () => void {
  const x0 = inicio.clientX;
  const y0 = inicio.clientY;
  const rolagem0 = o.rolagem.scrollLeft;
  let x = x0;
  let y = y0;
  let moveu = false;
  let quadro = 0;
  const atualizar = () => o.aoMover({ x, y, dx: x - x0 + o.rolagem.scrollLeft - rolagem0 });

  function mover(e: PointerEvent) {
    if (e.pointerId !== inicio.pointerId) return;
    x = e.clientX;
    y = e.clientY;
    // Um tremor da mão não é arrasto.
    if (!moveu && Math.hypot(x - x0, y - y0) < 4) return;
    if (!moveu) {
      moveu = true;
      document.body.classList.add(o.classe);
    }
    atualizar();
  }
  function rolar() {
    if (moveu) {
      const r = o.rolagem.getBoundingClientRect();
      const passo = x > r.right - BEIRADA ? PASSO : x < r.left + o.coluna + BEIRADA && x > r.left ? -PASSO : 0;
      if (passo && y > r.top && y < r.bottom) {
        const antes = o.rolagem.scrollLeft;
        o.rolagem.scrollLeft += passo;
        if (o.rolagem.scrollLeft !== antes) atualizar();
      }
      if (o.rolarPagina) {
        if (y < 90) window.scrollBy(0, -PASSO);
        else if (y > window.innerHeight - 60) window.scrollBy(0, PASSO);
      }
    }
    quadro = requestAnimationFrame(rolar);
  }
  function encerrar() {
    cancelAnimationFrame(quadro);
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    window.removeEventListener("pointercancel", cancelar);
    window.removeEventListener("keydown", tecla, true);
    document.body.classList.remove(o.classe);
  }
  function soltar(e: PointerEvent) {
    if (e.pointerId !== inicio.pointerId) return;
    encerrar();
    o.aoSoltar(moveu);
  }
  function cancelar() {
    encerrar();
    o.aoCancelar();
  }
  function tecla(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    cancelar();
  }

  window.addEventListener("pointermove", mover);
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", cancelar);
  window.addEventListener("keydown", tecla, true);
  quadro = requestAnimationFrame(rolar);
  return encerrar;
}
