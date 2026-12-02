import type { TipoDeBusca } from "@/lib/busca/tipos";

// Recentes da caixa de busca: ficam só neste navegador (nada vai para o servidor).
export type Recente = { tipo: TipoDeBusca; titulo: string; detalhe: string | null; href: string };
const CHAVE = "mci-busca-recentes";
const MAXIMO = 8;

export function lerRecentes(): Recente[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.titulo === "string" && typeof r.href === "string" && r.href.startsWith("/org")).slice(0, MAXIMO) : [];
  } catch {
    return [];
  }
}

export function guardarRecente(r: Recente) {
  try {
    const outros = lerRecentes().filter((x) => x.href !== r.href);
    localStorage.setItem(CHAVE, JSON.stringify([r, ...outros].slice(0, MAXIMO)));
  } catch {
    // Navegador sem armazenamento: só não há recentes.
  }
}
