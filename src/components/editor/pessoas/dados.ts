import type { PessoaDaOrg } from "@/lib/pessoas-tipos";

/* Pessoas da organização no navegador: a lista do "@" e o nome atual de cada menção. */

const VALIDADE = 60_000;
const pedidos = new Map<string, { quando: number; resposta: Promise<PessoaDaOrg[]> }>();
let diretorio: Map<string, PessoaDaOrg> | null = null;
const ouvintes = new Set<() => void>();

/** `contexto`: "" (todas), "projeto=<id>" ou "tarefa=<id>". Reaproveita a resposta por 1 minuto. */
export function buscarPessoas(contexto: string): Promise<PessoaDaOrg[]> {
  let p = pedidos.get(contexto);
  if (!p || Date.now() - p.quando > VALIDADE) {
    const resposta = fetch(`/api/pessoas?${contexto}`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error("pessoas");
      const { pessoas } = (await r.json()) as { pessoas: PessoaDaOrg[] };
      diretorio = new Map(pessoas.map((x) => [x.id, x]));
      ouvintes.forEach((f) => f());
      return pessoas;
    });
    p = { quando: Date.now(), resposta };
    pedidos.set(contexto, p);
    resposta.catch(() => pedidos.delete(contexto));
  }
  return p.resposta;
}

export function ouvirPessoas(f: () => void) {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
}
export const lerPessoas = () => diretorio;
