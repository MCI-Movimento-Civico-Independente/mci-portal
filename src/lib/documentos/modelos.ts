// Modelos de documento: títulos e blocos prontos. Sem "server-only".
import type { Documento, No } from "@/lib/editor/documento";
import type { ModeloDeDocumento } from "./tipos";

const texto = (t: string, negrito = false): No => ({ type: "text", text: t, ...(negrito ? { marks: [{ type: "bold" }] } : {}) });
const paragrafo = (...filhos: No[]): No => ({ type: "paragraph", ...(filhos.length ? { content: filhos } : {}) });
const titulo = (t: string, level: 1 | 2 | 3 = 2): No => ({ type: "heading", attrs: { level }, content: [texto(t)] });
const item = (...filhos: No[]): No => ({ type: "listItem", content: [paragrafo(...filhos)] });
const lista = (itens: No[]): No => ({ type: "bulletList", content: itens.length ? itens : [item()] });
const numerada = (itens: No[]): No => ({ type: "orderedList", attrs: { start: 1 }, content: itens });
const tarefas = (n = 1): No => ({
  type: "taskList",
  content: Array.from({ length: n }, (): No => ({ type: "taskItem", attrs: { checked: false }, content: [paragrafo()] })),
});
const linhaComRotulo = (rotulo: string, valor = ""): No => paragrafo(texto(`${rotulo}: `, true), ...(valor ? [texto(valor)] : []));
const mencao = (contaId: string): No => ({ type: "pessoaMencao", attrs: { contaId, bid: crypto.randomUUID() } });

export type ModeloPronto = { titulo: string; doc: Documento };
const doc = (...blocos: No[]): Documento => ({ type: "doc", content: blocos });

/** "2026-12-02" → "02/12/2026". */
const dataBr = (d: string) => d.split("-").reverse().join("/");

/** Modelo extra da pasta "06 · Modelos" (não aparece em "Novo documento"). */
export function modeloRelatorioDeFiscalizacao(): ModeloPronto {
  return {
    titulo: "Relatório de fiscalização",
    doc: doc(
      linhaComRotulo("Órgão ou programa fiscalizado"),
      linhaComRotulo("Período analisado"),
      linhaComRotulo("Responsáveis"),
      titulo("Objetivo"),
      paragrafo(),
      titulo("Metodologia e fontes"),
      lista([item()]),
      titulo("Achados"),
      numerada([item(), item()]),
      titulo("Evidências"),
      lista([item()]),
      titulo("Conclusão"),
      paragrafo(),
      titulo("Encaminhamentos"),
      tarefas(),
    ),
  };
}

export function modeloDe(modelo: ModeloDeDocumento): ModeloPronto {
  switch (modelo) {
    case "ata":
      return {
        titulo: "Ata de reunião",
        doc: doc(
          linhaComRotulo("Data"),
          linhaComRotulo("Horário"),
          titulo("Participantes"),
          lista([item()]),
          titulo("Pauta"),
          lista([item()]),
          titulo("Decisões"),
          lista([item()]),
          titulo("Tarefas"),
          tarefas(),
        ),
      };
    case "guia":
      return {
        titulo: "Guia",
        doc: doc(
          titulo("Para quem é este guia"),
          paragrafo(),
          titulo("Passo a passo"),
          numerada([item(), item(), item()]),
          titulo("Dúvidas frequentes"),
          lista([item()]),
          titulo("Contatos"),
          lista([item()]),
        ),
      };
    case "proposta":
      return {
        titulo: "Proposta",
        doc: doc(
          titulo("Resumo"),
          paragrafo(),
          titulo("Contexto"),
          paragrafo(),
          titulo("Objetivo"),
          paragrafo(),
          titulo("O que propomos"),
          lista([item()]),
          titulo("Recursos necessários"),
          lista([item()]),
          titulo("Prazos"),
          lista([item()]),
          titulo("Próximos passos"),
          tarefas(),
        ),
      };
    default:
      return { titulo: "Sem título", doc: doc(paragrafo()) };
  }
}

export type DadosDaAta = {
  titulo: string;
  /** "AAAA-MM-DD" e "HH:MM", em Brasília. */
  data: string;
  hora: string;
  pauta: string;
  /** Quem respondeu "Vou". */
  participantes: string[];
};

/** A ata de uma reunião: título, data, pauta e participantes (com @) já preenchidos. */
export function ataDeReuniao(d: DadosDaAta): ModeloPronto {
  const pauta = d.pauta
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
  const cabeca = `Ata — ${d.titulo} — ${dataBr(d.data)}`;
  return {
    // O limite do título é 120; o resto da frase cede espaço para a data.
    titulo: cabeca.length <= 120 ? cabeca : `Ata — ${d.titulo.slice(0, 120 - 18 - dataBr(d.data).length)}… — ${dataBr(d.data)}`,
    doc: doc(
      linhaComRotulo("Data", dataBr(d.data)),
      linhaComRotulo("Horário", d.hora),
      titulo("Participantes"),
      lista(d.participantes.map((id) => item(mencao(id)))),
      titulo("Pauta"),
      lista(pauta.map((l) => item(texto(l.slice(0, 500))))),
      titulo("Decisões"),
      lista([item()]),
      titulo("Tarefas"),
      tarefas(),
    ),
  };
}
