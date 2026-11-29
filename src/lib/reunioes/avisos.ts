import "server-only";
import { nomeDaConta } from "@/lib/notificacoes/eventos";
import { notificar } from "@/lib/notificacoes/servidor";
import { quandoPorExtenso } from "./tipos";

// Avisos das reuniões: só os convidados recebem, inclusive quem não entra no portal.

export type Aviso = "convite" | "remarcada" | "alterada" | "cancelada" | "retirado" | "lembrete-1d" | "lembrete-1h";

export type ReuniaoAvisada = {
  id: string;
  titulo: string;
  inicioEm: string;
  duracao: number;
  local: string | null;
  link: string | null;
  motivo?: string | null;
};

/** No Telegram, saem na hora e com os botões Vou e Não vou. */
const COM_BOTOES: Aviso[] = ["convite", "remarcada"];

export const linkDaReuniao = (id: string) => `/org/reunioes/${id}`;

function titulo(aviso: Aviso, r: ReuniaoAvisada, ator: string) {
  return {
    convite: `${ator} convidou você: ${r.titulo}`,
    remarcada: `Reunião remarcada: ${r.titulo}`,
    alterada: `Reunião alterada: ${r.titulo}`,
    cancelada: `Reunião cancelada: ${r.titulo}`,
    retirado: `Você saiu da lista: ${r.titulo}`,
    "lembrete-1d": `Falta 1 dia: ${r.titulo}`,
    "lembrete-1h": `Começa em 1 hora: ${r.titulo}`,
  }[aviso];
}

function corpo(aviso: Aviso, r: ReuniaoAvisada, pendente: boolean) {
  const quando = quandoPorExtenso(r.inicioEm, r.duracao);
  if (aviso === "cancelada") return r.motivo ? `${quando}. Motivo: ${r.motivo}` : quando;
  if (aviso === "retirado") return `${quando}. Você não está mais entre os convidados.`;
  const onde = [r.local && `Local: ${r.local}`, r.link && `Link: ${r.link}`].filter(Boolean).join(". ");
  const falta = pendente && aviso.startsWith("lembrete") ? "Você ainda não respondeu." : "";
  return [quando, onde, falta].filter(Boolean).join(". ");
}

/**
 * Avisa os convidados. `marca` identifica o acontecimento: o mesmo não chega duas vezes à mesma
 * pessoa. `atorId` é quem fez a mudança (não recebe); null nos lembretes.
 */
export async function avisarConvidados(
  aviso: Aviso,
  r: ReuniaoAvisada,
  convidados: { contaId: string; pendente?: boolean }[],
  atorId: string | null,
  marca: string,
): Promise<number> {
  if (!convidados.length) return 0;
  const ator = aviso === "convite" && atorId ? await nomeDaConta(atorId) : "";
  return notificar(
    convidados.map((c) => ({
      contaId: c.contaId,
      tipo: "reuniao",
      titulo: titulo(aviso, r, ator),
      corpo: corpo(aviso, r, !!c.pendente),
      link: linkDaReuniao(r.id),
      atorId,
      origemTipo: "reuniao",
      origemId: r.id,
      referencia: `reuniao:${r.id}:${aviso}:${marca}`,
      externos: true,
      telegram: { reuniao_id: r.id, inicio_em: r.inicioEm, presenca: COM_BOTOES.includes(aviso) },
    })),
  );
}
