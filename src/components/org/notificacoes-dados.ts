import type { NotificacaoView } from "@/lib/notificacoes/tipos";

/* As notificações do sininho: um estado só para a barra do computador e a do celular. */

export type EstadoDasNotificacoes = { itens: NotificacaoView[] | null; naoLidas: number; falhou: boolean };

const INICIAL: EstadoDasNotificacoes = { itens: null, naoLidas: 0, falhou: false };
let estado = INICIAL;
let pedido = 0;
let usando = 0;
let parar: (() => void) | null = null;
const ouvintes = new Set<() => void>();
const mudar = (novo: EstadoDasNotificacoes) => {
  estado = novo;
  ouvintes.forEach((f) => f());
};

export function ouvirNotificacoes(f: () => void) {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
}
export const lerNotificacoes = () => estado;
export const notificacoesIniciais = () => INICIAL;

export async function atualizarNotificacoes() {
  const meu = ++pedido;
  try {
    const r = await fetch("/api/notificacoes?limite=30", { cache: "no-store" });
    if (!r.ok) throw new Error();
    const dados = (await r.json()) as { itens: NotificacaoView[]; naoLidas: number };
    if (meu === pedido) mudar({ ...dados, falhou: false });
  } catch {
    if (meu === pedido) mudar({ ...estado, falhou: true });
  }
}

/** Atualiza ao abrir, ao voltar para a aba do navegador e a cada 60 s. */
export function acompanharNotificacoes() {
  if (usando++ === 0) {
    const visivel = () => document.visibilityState === "visible" && void atualizarNotificacoes();
    const cada = window.setInterval(visivel, 60_000);
    document.addEventListener("visibilitychange", visivel);
    void atualizarNotificacoes();
    parar = () => {
      window.clearInterval(cada);
      document.removeEventListener("visibilitychange", visivel);
    };
  }
  return () => {
    if (--usando === 0) parar?.();
  };
}

/** Marca na tela na hora e avisa o servidor. */
export async function marcarComoLidas(ids: string[] | "todas") {
  if (estado.itens) {
    const alvo = (id: string) => ids === "todas" || ids.includes(id);
    const marcadas = estado.itens.filter((n) => !n.lida && alvo(n.id)).length;
    mudar({
      ...estado,
      itens: estado.itens.map((n) => (alvo(n.id) ? { ...n, lida: true } : n)),
      naoLidas: ids === "todas" ? 0 : Math.max(0, estado.naoLidas - marcadas),
    });
  }
  pedido++; // uma resposta antiga não desfaz a marcação
  try {
    await fetch("/api/notificacoes/lidas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ids === "todas" ? { todas: true } : { ids }),
      keepalive: true,
    });
  } finally {
    await atualizarNotificacoes();
  }
}
