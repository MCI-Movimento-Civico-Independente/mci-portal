// "bid": identificador fixo de cada citação (tarefa, grupo ou pessoa). Sem "server-only".
import type { Documento, No } from "./documento";

export const BID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Aceita o bid recebido se for válido e ainda não tiver aparecido; senão, cria outro. */
export function bidUnico(valor: unknown, vistos: Set<string>): string {
  const bid = typeof valor === "string" && BID.test(valor) && !vistos.has(valor.toLowerCase()) ? valor.toLowerCase() : crypto.randomUUID();
  vistos.add(bid);
  return bid;
}

/** Cópia do documento com bids novos (página duplicada). */
export function renovarBids(doc: Documento): Documento {
  const renovar = (no: No): No => ({
    ...no,
    ...(no.attrs && "bid" in no.attrs ? { attrs: { ...no.attrs, bid: crypto.randomUUID() } } : {}),
    ...(no.content ? { content: no.content.map(renovar) } : {}),
  });
  return renovar(doc as unknown as No) as unknown as Documento;
}

export type MencaoDePessoa = { contaId: string; bid: string };

export function mencoesDePessoas(doc: Documento | null | undefined): MencaoDePessoa[] {
  const saida: MencaoDePessoa[] = [];
  const andar = (no: No) => {
    const { contaId, bid } = no.attrs ?? {};
    if (no.type === "pessoaMencao" && typeof contaId === "string") saida.push({ contaId: contaId.toLowerCase(), bid: String(bid ?? "") });
    no.content?.forEach(andar);
  };
  doc?.content.forEach(andar);
  return saida;
}

/** Menções que não estavam no documento anterior (pelo bid). Uma por pessoa. */
export function mencoesNovas(novo: Documento, antigo: Documento | null | undefined): MencaoDePessoa[] {
  const antes = new Set(mencoesDePessoas(antigo).map((m) => `${m.contaId}:${m.bid}`));
  const porPessoa = new Map<string, MencaoDePessoa>();
  for (const m of mencoesDePessoas(novo)) {
    if (!antes.has(`${m.contaId}:${m.bid}`) && !porPessoa.has(m.contaId)) porPessoa.set(m.contaId, m);
  }
  return [...porPessoa.values()];
}
