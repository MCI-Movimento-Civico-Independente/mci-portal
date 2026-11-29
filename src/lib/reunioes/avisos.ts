import "server-only";
import { nomeDaConta } from "@/lib/notificacoes/eventos";
import { notificar } from "@/lib/notificacoes/servidor";
import { quandoPorExtenso } from "./tipos";

// Avisos das reuniões: só os convidados recebem, inclusive quem não entra no portal.

export type Aviso =
  | "convite"
  | "remarcada"
  | "remarcada-organizador"
  | "alterada"
  | "cancelada"
  | "retirado"
  | "lembrete-1d"
  | "lembrete-1h";

export type ReuniaoAvisada = {
  id: string;
  titulo: string;
  inicioEm: string;
  duracao: number;
  local: string | null;
  link: string | null;
  pauta?: string;
  motivo?: string | null;
};

/** No Telegram, saem na hora e com os botões Vou e Não vou. */
const COM_BOTOES: Aviso[] = ["convite", "remarcada"];
/** Quanto da pauta vai no convite. */
const TRECHO_DA_PAUTA = 300;

function trechoDaPauta(pauta: string) {
  // Por caractere, para não partir emoji.
  const letras = Array.from(pauta.trim());
  return letras.length > TRECHO_DA_PAUTA ? `${letras.slice(0, TRECHO_DA_PAUTA).join("")}…` : letras.join("");
}

export const linkDaReuniao = (id: string) => `/org/reunioes/${id}`;

function titulo(aviso: Aviso, r: ReuniaoAvisada, ator: string) {
  return {
    convite: `${ator} convidou você: ${r.titulo}`,
    remarcada: `Reunião remarcada: ${r.titulo}`,
    "remarcada-organizador": `Reunião remarcada: ${r.titulo}`,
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
  const falta =
    pendente && aviso.startsWith("lembrete")
      ? "Você ainda não respondeu."
      : aviso === "remarcada-organizador"
        ? "Você organiza, e a sua resposta voltou para Vou."
        : "";
  const resumo = [quando, onde, falta].filter(Boolean).join(". ");
  // O convite leva o começo da pauta, depois da data e do local.
  const pauta = COM_BOTOES.includes(aviso) ? trechoDaPauta(r.pauta ?? "") : "";
  return pauta ? `${resumo}\n\nPauta: ${pauta}` : resumo;
}

/**
 * Avisa os convidados. `marca` identifica o acontecimento: o mesmo não chega duas vezes à mesma
 * pessoa. `atorId` é quem fez a mudança; null nos lembretes. Essa pessoa só recebe na
 * remarcação (e se não for quem organiza), porque o convite antigo dela deixa de valer.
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
      incluirAtor: aviso === "remarcada",
      corpoLongo: true,
      telegram: { reuniao_id: r.id, inicio_em: r.inicioEm, presenca: COM_BOTOES.includes(aviso) },
    })),
  );
}
