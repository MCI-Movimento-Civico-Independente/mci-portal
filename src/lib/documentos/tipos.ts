// Documentos da organização: tipos e contas puras sobre a árvore de pastas. Sem "server-only".
import { DOCUMENTOS } from "@/lib/limites";

export type Pasta = {
  id: string;
  nome: string;
  pai_id: string | null;
  posicao: number;
  comite_slug: string | null;
  /** Só admins alteram a pasta e o que há dentro (todos veem). */
  edicao_admin: boolean;
};

export type DocResumo = {
  id: string;
  pasta_id: string | null;
  titulo: string;
  atualizado_em: string;
  modelo: ModeloDeDocumento;
  reuniao_id: string | null;
};

export type ModeloDeDocumento = "branco" | "ata" | "guia" | "proposta";
export const MODELOS: { valor: ModeloDeDocumento; rotulo: string; descricao: string }[] = [
  { valor: "branco", rotulo: "Em branco", descricao: "Uma página vazia." },
  { valor: "ata", rotulo: "Ata de reunião", descricao: "Data, participantes, pauta, decisões e tarefas." },
  { valor: "guia", rotulo: "Guia", descricao: "Passo a passo, dúvidas e contatos." },
  { valor: "proposta", rotulo: "Proposta", descricao: "Contexto, objetivo, plano e próximos passos." },
];
export const ehModelo = (v: unknown): v is ModeloDeDocumento => MODELOS.some((m) => m.valor === v);

export const porId = (pastas: Pasta[]) => new Map(pastas.map((p) => [p.id, p]));

/** Da raiz até a pasta (inclusive). Pastas fora da lista (excluídas) cortam o caminho. */
export function caminhoDaPasta(pastas: Pasta[], id: string | null): Pasta[] {
  const mapa = porId(pastas);
  const saida: Pasta[] = [];
  const vistos = new Set<string>();
  for (let atual = id ? mapa.get(id) : undefined; atual && !vistos.has(atual.id); atual = atual.pai_id ? mapa.get(atual.pai_id) : undefined) {
    vistos.add(atual.id);
    saida.unshift(atual);
  }
  return saida;
}

/** Ids de todas as pastas de dentro (filhas, netas…), sem a própria. */
export function descendentesDe(pastas: Pasta[], id: string): string[] {
  const filhas = new Map<string, string[]>();
  for (const p of pastas) if (p.pai_id) filhas.set(p.pai_id, [...(filhas.get(p.pai_id) ?? []), p.id]);
  const saida: string[] = [];
  const fila = [...(filhas.get(id) ?? [])];
  while (fila.length) {
    const atual = fila.shift()!;
    if (saida.includes(atual)) continue;
    saida.push(atual);
    fila.push(...(filhas.get(atual) ?? []));
  }
  return saida;
}

/** Quantos níveis a subárvore da pasta tem (ela mesma conta 1). */
export function alturaDaSubarvore(pastas: Pasta[], id: string): number {
  const filhas = pastas.filter((p) => p.pai_id === id);
  return 1 + Math.max(0, ...filhas.map((f) => alturaDaSubarvore(pastas, f.id)));
}

/** Pode pôr a pasta `id` dentro de `destino` (nulo: raiz)? Sem ciclo e sem passar do limite de níveis. */
export function podeMoverPasta(pastas: Pasta[], id: string, destino: string | null): boolean {
  if (destino === null) return true;
  if (destino === id || descendentesDe(pastas, id).includes(destino)) return false;
  return caminhoDaPasta(pastas, destino).length + alturaDaSubarvore(pastas, id) <= DOCUMENTOS.profundidadeMax;
}

export const porPosicao = (a: Pasta, b: Pasta) => a.posicao - b.posicao || a.nome.localeCompare(b.nome, "pt-BR");

/** Termos que restringem a pasta: o comitê dela e o dos pais (todos precisam ser cumpridos). */
export function comitesExigidos(pastas: Pasta[], id: string | null): string[] {
  return [...new Set(caminhoDaPasta(pastas, id).flatMap((p) => (p.comite_slug ? [p.comite_slug] : [])))];
}

/** Alguma pasta do caminho (a própria incluída) é só de admins? */
export const pastaSoAdmin = (pastas: Pasta[], id: string | null) => caminhoDaPasta(pastas, id).some((p) => p.edicao_admin);

/** Pode criar, alterar ou excluir dentro desta pasta? Admin sempre; os demais, só se nenhuma do caminho for só de admins. */
export const podeEditarPasta = (pastas: Pasta[], id: string | null, quem: { souAdmin: boolean }) => quem.souAdmin || !pastaSoAdmin(pastas, id);

/** A pessoa vê a pasta? Admin vê tudo; os demais precisam ser de todos os comitês exigidos. */
export const podeVerPasta = (pastas: Pasta[], id: string | null, quem: { souAdmin: boolean; comites: Set<string> }) =>
  quem.souAdmin || comitesExigidos(pastas, id).every((c) => quem.comites.has(c));

// ---------- busca ----------

const MARCA_INICIO = "";
const MARCA_FIM = "";

/** Consulta para o banco: cada palavra vira prefixo ("ata junt" → "ata:* & junt:*"). Nulo se não sobrar nada. */
export function consultaDeBusca(texto: string): string | null {
  const termos = texto
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  return termos.length ? termos.map((t) => `${t.slice(0, 40)}:*`).join(" & ") : null;
}

export type Pedaco = { texto: string; destaque: boolean };

/** Divide o trecho que o banco devolveu nas partes comuns e nas achadas. */
export function pedacosDoTrecho(trecho: string): Pedaco[] {
  const saida: Pedaco[] = [];
  let destaque = false;
  for (const parte of trecho.split(new RegExp(`([${MARCA_INICIO}${MARCA_FIM}])`))) {
    if (parte === MARCA_INICIO) destaque = true;
    else if (parte === MARCA_FIM) destaque = false;
    else if (parte) saida.push({ texto: parte, destaque });
  }
  return saida;
}
