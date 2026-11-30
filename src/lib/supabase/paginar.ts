/** O banco devolve no máximo 1.000 linhas por pedido. */
const PAGINA = 1000;

/** Lê todas as linhas, uma página por vez. A consulta precisa ter uma ordem estável. */
export async function todasAsLinhas<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const linhas: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta(de, de + PAGINA - 1);
    if (error) throw error;
    const pagina = (data ?? []) as T[];
    linhas.push(...pagina);
    if (pagina.length < PAGINA) return linhas;
  }
}

/** Parte uma lista de ids, para o endereço da consulta não ficar grande demais. */
export function emPartes<T>(lista: T[], tamanho = 100): T[][] {
  const partes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamanho) partes.push(lista.slice(i, i + tamanho));
  return partes;
}
