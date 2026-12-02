// Tipos de notificação e os padrões de cada um. Sem "server-only".

export const TIPOS = [
  { tipo: "mencao", rotulo: "Menções", descricao: "Alguém marcou você com @.", telegram: true },
  { tipo: "atribuicao", rotulo: "Atribuições", descricao: "Você virou executor de uma tarefa.", telegram: true },
  { tipo: "comentario", rotulo: "Comentários", descricao: "Comentaram numa tarefa em que você é solicitante ou executor.", telegram: false },
  { tipo: "concluida", rotulo: "Conclusões", descricao: "Uma tarefa que você pediu foi concluída.", telegram: false },
  { tipo: "liberada", rotulo: "Tarefas liberadas", descricao: "A dependência foi concluída e a sua tarefa pode começar.", telegram: true },
  { tipo: "prazo", rotulo: "Prazos", descricao: "Sua tarefa vence amanhã ou atrasou.", telegram: false },
  { tipo: "reuniao", rotulo: "Reuniões", descricao: "Convites, mudanças, cancelamentos e lembretes de reuniões.", telegram: true },
  { tipo: "armazenamento", rotulo: "Armazenamento", descricao: "O espaço da organização está acabando (só para admins).", telegram: false },
] as const;

export type TipoNotificacao = (typeof TIPOS)[number]["tipo"];
export const ehTipo = (v: unknown): v is TipoNotificacao => TIPOS.some((t) => t.tipo === v);

export type Preferencia = { portal: boolean; telegram: boolean };
export type Preferencias = Record<TipoNotificacao, Preferencia>;

export const preferenciasPadrao = (): Preferencias =>
  Object.fromEntries(TIPOS.map((t) => [t.tipo, { portal: true, telegram: t.telegram }])) as Preferencias;

export type NotificacaoView = {
  id: string;
  tipo: TipoNotificacao;
  titulo: string;
  corpo: string;
  link: string;
  lida: boolean;
  criadoEm: string;
};
