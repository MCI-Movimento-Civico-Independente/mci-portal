// Quem mexe em quais comitês. Sem "server-only": a tela usa as mesmas regras para mostrar os
// botões; quem de fato barra é o servidor.

/** Comitê cujos coordenadores formam a coordenação geral. */
export const COORDENACAO_GERAL = "coordenacao";

export type PapeisNosComites = {
  souAdmin: boolean;
  /** Slugs dos comitês em que a pessoa é coordenadora. */
  coordena: readonly string[];
};

export const ehCoordenacaoGeral = (p: PapeisNosComites) => p.coordena.includes(COORDENACAO_GERAL);

/**
 * Aceitar pedidos, adicionar e remover membros: a coordenação do próprio comitê e a coordenação
 * geral. O admin, só por ser admin, mexe apenas no Comitê de Coordenação (é onde ele define quem
 * forma a coordenação geral, e o que evita ficar sem ninguém para gerir).
 */
export const podeGerirMembros = (comite: string, p: PapeisNosComites) =>
  ehCoordenacaoGeral(p) || p.coordena.includes(comite) || (p.souAdmin && comite === COORDENACAO_GERAL);

/** Dar ou tirar o papel de coordenador (é cargo): admin ou coordenação geral. */
export const podeNomearCoordenacao = (p: PapeisNosComites) => p.souAdmin || ehCoordenacaoGeral(p);

/** Ligar e desligar "Aceitando pedidos" (configuração): admin ou coordenação geral. */
export const podeConfigurarPedidos = podeNomearCoordenacao;
