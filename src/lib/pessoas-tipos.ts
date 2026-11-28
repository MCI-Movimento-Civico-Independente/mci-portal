// Pessoas da organização para as menções "@". Sem "server-only".
export type PessoaDaOrg = {
  id: string;
  nome: string;
  papel: "Admin" | "Organização";
  nivel: { numero: number; nome: string | null } | null;
  comites: string[];
  tarefasAbertas: number;
  /** É solicitante ou executor de alguma tarefa do projeto em que se está escrevendo. */
  participa: boolean;
};
