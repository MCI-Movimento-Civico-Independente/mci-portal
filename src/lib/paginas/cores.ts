// Cores de texto e de fundo das páginas. No documento fica só o nome; o tom de cada tema
// (Papel e Noite) está no globals.css. A tela e a validação do servidor usam esta lista.

export const CORES = [
  { valor: "cinza", rotulo: "Cinza" },
  { valor: "marrom", rotulo: "Marrom" },
  { valor: "laranja", rotulo: "Laranja" },
  { valor: "amarelo", rotulo: "Amarelo" },
  { valor: "verde", rotulo: "Verde" },
  { valor: "azul", rotulo: "Azul" },
  { valor: "roxo", rotulo: "Roxo" },
  { valor: "rosa", rotulo: "Rosa" },
  { valor: "vermelho", rotulo: "Vermelho" },
] as const;

export type Cor = (typeof CORES)[number]["valor"];

export const ehCor = (v: unknown): v is Cor => CORES.some((c) => c.valor === v);

/** Marcas do editor e o atributo que cada uma põe no HTML. */
export const MARCAS_DE_COR = { corDoTexto: "data-tinta", corDoFundo: "data-grifo" } as const;
export type MarcaDeCor = keyof typeof MARCAS_DE_COR;
