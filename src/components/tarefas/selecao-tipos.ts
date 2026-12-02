/**
 * A seleção do quadro do projeto: tarefas e subtarefas na mesma lista, de qualquer grupo, com uma
 * barra de ações só. Também diz quais tarefas estão com as subtarefas à mostra, para o Shift+clique
 * saber o que está na tela.
 */
export type SelecaoGlobal = {
  marcada: (id: string) => boolean;
  /** `intervalo`: o clique veio com Shift. */
  alternar: (id: string, intervalo?: boolean) => void;
  definir: (ids: string[], marcar: boolean) => void;
  expandida: (id: string) => boolean;
  alternarExpansao: (id: string) => void;
};
