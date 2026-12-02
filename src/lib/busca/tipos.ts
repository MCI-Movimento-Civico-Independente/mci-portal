// Busca global: tipos e rótulos. Sem "server-only" (a tela e o servidor usam).

export type TipoDeBusca = "tarefa" | "projeto" | "pagina" | "documento" | "pessoa" | "comite";

export const TIPOS_DE_BUSCA: { tipo: TipoDeBusca; titulo: string }[] = [
  { tipo: "tarefa", titulo: "Tarefas" },
  { tipo: "projeto", titulo: "Projetos" },
  { tipo: "pagina", titulo: "Páginas de projeto" },
  { tipo: "documento", titulo: "Documentos" },
  { tipo: "pessoa", titulo: "Pessoas" },
  { tipo: "comite", titulo: "Comitês" },
];
export const ehTipoDeBusca = (v: unknown): v is TipoDeBusca => TIPOS_DE_BUSCA.some((t) => t.tipo === v);

export type ItemDeBusca = { tipo: TipoDeBusca; id: string; titulo: string; detalhe: string | null; href: string };
/** `mais`: há outros resultados além dos mostrados (o "Ver todos" aparece). */
export type GrupoDeBusca = { tipo: TipoDeBusca; titulo: string; itens: ItemDeBusca[]; mais: boolean };

export const MAX_POR_TIPO = 5;
export const hrefDeVerTodos = (q: string, tipo: TipoDeBusca) => `/org/busca?${new URLSearchParams({ q, tipo }).toString()}`;

/** Ações rápidas da caixa: aparecem com a caixa vazia e quando o texto combina. */
export type AtalhoDeBusca = { id: string; rotulo: string; palavras: string; href?: string; novoDocumento?: boolean };
export const ATALHOS: AtalhoDeBusca[] = [
  { id: "nova-tarefa", rotulo: "Nova tarefa", palavras: "criar adicionar tarefa", href: "/org/tarefas?nova=1" },
  { id: "novo-documento", rotulo: "Novo documento", palavras: "criar adicionar documento ata", novoDocumento: true },
  { id: "nova-reuniao", rotulo: "Nova reunião", palavras: "criar agendar marcar reuniao", href: "/org/reunioes/nova" },
  { id: "minhas-tarefas", rotulo: "Ir para Minhas tarefas", palavras: "ir abrir minhas tarefas", href: "/org/tarefas" },
];
/** Sem acento e em minúsculas, para comparar. */
export const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const atalhosQueCombinam = (q: string) => {
  const termos = semAcento(q).split(/\s+/).filter(Boolean);
  if (!termos.length) return ATALHOS;
  return ATALHOS.filter((a) => termos.every((t) => semAcento(`${a.rotulo} ${a.palavras}`).includes(t)));
};
