// Reuniões: tipos, limites, horários e validação. Sem "server-only": a tela e o servidor usam.
import { nomeDoDia } from "@/lib/calendario";
import { dataValida } from "@/lib/datas";
import { hrefSeguro } from "@/lib/editor/documento";

export type Resposta = "pendente" | "vou" | "nao_vou";
export const ORIGEM_AVULSA = "avulso";

export const LIMITE_REUNIAO = {
  titulo: 200,
  pauta: 5000,
  local: 200,
  link: 500,
  motivo: 500,
  duracaoMin: 5,
  duracaoMax: 720,
  convidados: 200,
};

/** Quem pode ser convidado: pessoas com acesso à organização e membros dos comitês. */
export type Convidavel = {
  id: string;
  nome: string;
  /** Entra no portal; sem isso, só responde pelo Telegram. */
  acesso: boolean;
  /** Tem Telegram ligado à conta, ou seja, recebe o convite lá. */
  telegram: boolean;
  /** Slugs dos comitês de que é membro. */
  comites: string[];
};

export type Convite = { contaId: string; origem: string };

export type DadosReuniao = {
  titulo: string;
  /** "AAAA-MM-DD" e "HH:MM" em Brasília. */
  data: string;
  hora: string;
  duracao: number;
  local: string;
  link: string;
  pauta: string;
  convidados: Convite[];
};

export type Convidado = {
  contaId: string;
  nome: string;
  origem: string;
  resposta: Resposta;
  respondidoPor: "portal" | "telegram" | null;
  acesso: boolean;
  telegram: boolean;
};

export type ReuniaoView = {
  id: string;
  titulo: string;
  pauta: string;
  inicioEm: string;
  duracao: number;
  local: string | null;
  link: string | null;
  criadoPor: string | null;
  criadorNome: string | null;
  remarcadaEm: string | null;
  canceladaEm: string | null;
  motivo: string | null;
  /** O horário de término já passou. */
  encerrada: boolean;
  convidados: Convidado[];
};

const FUSO = "America/Sao_Paulo";

/** Instante de um dia e hora de Brasília (sem horário de verão desde 2019: sempre UTC-3). */
export const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

export function partesEmBrasilia(iso: string): { data: string; hora: string } {
  const quando = new Date(iso);
  return {
    data: quando.toLocaleDateString("en-CA", { timeZone: FUSO }),
    hora: quando.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }),
  };
}

export const fimDe = (inicioEm: string, duracao: number) => Date.parse(inicioEm) + duracao * 60_000;

/** "Quinta-feira, 3 de dezembro · 19:00 às 20:00". */
export function quandoPorExtenso(inicioEm: string, duracao: number): string {
  const { data, hora } = partesEmBrasilia(inicioEm);
  const fim = partesEmBrasilia(new Date(fimDe(inicioEm, duracao)).toISOString()).hora;
  return `${nomeDoDia(data)} · ${hora} às ${fim}`;
}

/** Quem criou ou um admin altera e cancela. */
export const podeAlterar = (r: { criadoPor: string | null }, quem: { contaId: string; souAdmin: boolean }) =>
  quem.souAdmin || r.criadoPor === quem.contaId;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Confere o que veio do navegador. Não olha o banco nem se a data já passou. */
export function validarReuniao(bruto: unknown): { dados: DadosReuniao } | { erro: string } {
  if (typeof bruto !== "object" || bruto === null) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  const b = bruto as Record<string, unknown>;
  const L = LIMITE_REUNIAO;
  const titulo = texto(b.titulo);
  if (!titulo) return { erro: "Dê um título à reunião." };
  if (titulo.length > L.titulo) return { erro: `O título pode ter no máximo ${L.titulo} caracteres.` };
  const data = texto(b.data);
  const hora = texto(b.hora);
  if (!dataValida(data)) return { erro: "Escolha a data." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { erro: "Escolha o horário." };
  const duracao = b.duracao;
  if (typeof duracao !== "number" || !Number.isInteger(duracao) || duracao < L.duracaoMin || duracao > L.duracaoMax) {
    return { erro: `A duração vai de ${L.duracaoMin} a ${L.duracaoMax} minutos.` };
  }
  const local = texto(b.local);
  if (local.length > L.local) return { erro: `O local pode ter no máximo ${L.local} caracteres.` };
  const pauta = texto(b.pauta);
  if (pauta.length > L.pauta) return { erro: `A pauta pode ter no máximo ${L.pauta.toLocaleString("pt-BR")} caracteres.` };
  let link = texto(b.link);
  if (link) {
    // Sem "https://" na frente, completa.
    const href = hrefSeguro(/^[a-z][a-z0-9+.-]*:/i.test(link) ? link : `https://${link}`);
    if (!href || !/^https?:/.test(href) || href.length > L.link) return { erro: "O link da reunião precisa ser um endereço http ou https." };
    link = href;
  }
  if (!Array.isArray(b.convidados)) return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
  const convidados = new Map<string, Convite>();
  for (const c of b.convidados as Partial<Convite>[]) {
    if (typeof c?.contaId !== "string" || !UUID.test(c.contaId) || typeof c.origem !== "string") return { erro: "Não deu para entender o pedido. Atualize a página e tente de novo." };
    const contaId = c.contaId.toLowerCase();
    if (!convidados.has(contaId)) convidados.set(contaId, { contaId, origem: c.origem.slice(0, 80) });
  }
  if (!convidados.size) return { erro: "Escolha pelo menos uma pessoa." };
  if (convidados.size > L.convidados) return { erro: `São no máximo ${L.convidados} convidados.` };
  return { dados: { titulo, data, hora, duracao, local, link, pauta, convidados: [...convidados.values()] } };
}
