// Importação de projeto: o JSON que a IA gera e a leitura dele. Funções puras, sem
// "server-only": a leitura não depende do banco.
import { dataValida } from "@/lib/datas";
import { PRIORIDADE_OPCOES, type Prioridade } from "@/lib/tarefas-campos";
import { corHexValida } from "@/lib/grupos-tipos";

export const LIMITE_IMPORTACAO = {
  /** Tamanho do texto colado. */
  texto: 200_000,
  grupos: 30,
  /** Tarefas e subtarefas somadas. */
  tarefas: 200,
  nomeProjeto: 120,
  descricaoProjeto: 1000,
  nomeGrupo: 60,
  titulo: 200,
  descricao: 5000,
};

export type TarefaPlano = {
  titulo: string;
  descricao: string | null;
  /** Como veio: o esperado é o ID de uma pessoa. */
  responsavel: string | null;
  prioridade: Prioridade | null;
  inicio: string | null;
  entrega: string | null;
  /** Sempre vazia nas subtarefas. */
  subtarefas: TarefaPlano[];
};

export type GrupoPlano = { nome: string; cor: string | null; tarefas: TarefaPlano[] };

export type Plano = {
  projeto: { id: string | null; nome: string | null; comite: string | null; descricao: string | null };
  grupos: GrupoPlano[];
};

export type Leitura = { plano: Plano; avisos: string[] } | { erros: string[] };

/** Para comparar nomes: sem acento, sem diferença de maiúscula nem espaço sobrando. */
export const comparavel = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** O assistente costuma devolver o JSON dentro de um bloco ``` ou com uma frase antes. */
export function extrairJson(texto: string): string {
  const bloco = /```(?:json)?\s*\n([\s\S]*?)```/i.exec(texto);
  const t = (bloco ? bloco[1] : texto).trim();
  const [inicio, fim] = [t.indexOf("{"), t.lastIndexOf("}")];
  return inicio >= 0 && fim > inicio ? t.slice(inicio, fim + 1) : t;
}

// O banco recusa o caractere nulo e metades soltas de emoji.
const limpar = (t: string) =>
  t.replace(/\r\n?/g, "\n").replace(/\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v);

export function lerPlano(bruto: string): Leitura {
  const L = LIMITE_IMPORTACAO;
  if (!bruto.trim()) return { erros: ["Cole o resultado antes de conferir."] };
  if (bruto.length > L.texto) return { erros: [`O texto passa de ${L.texto.toLocaleString("pt-BR")} caracteres.`] };
  let raiz: unknown;
  try {
    raiz = JSON.parse(extrairJson(bruto));
  } catch (erro) {
    const detalhe = erro instanceof Error ? ` (${erro.message})` : "";
    return { erros: [`Não consegui ler o JSON. Copie o bloco inteiro, do primeiro { ao último }, e tente de novo.${detalhe}`] };
  }
  if (!ehObjeto(raiz)) return { erros: ["O JSON precisa ser um objeto com “grupos”."] };

  const erros: string[] = [];
  const avisos: string[] = [];

  /** Avisa o que seria ignorado, para nada se perder sem a pessoa saber. */
  const sobras = (o: Objeto, onde: string, conhecidas: string[]) => {
    const fora = Object.keys(o).filter((k) => !conhecidas.includes(k));
    if (fora.length) avisos.push(`${onde}: ${fora.map((k) => `“${k}”`).join(", ")} não é lido e será ignorado.`);
  };
  const texto = (o: Objeto, chaves: string[], onde: string, max: number, umaLinha = true): string | null => {
    const chave = chaves.find((k) => o[k] !== undefined && o[k] !== null);
    if (!chave) return null;
    const v = o[chave];
    if (typeof v !== "string") {
      erros.push(`${onde}: “${chave}” precisa ser um texto.`);
      return null;
    }
    const t = (umaLinha ? limpar(v).replace(/\s+/g, " ") : limpar(v)).trim();
    if (t.length > max) erros.push(`${onde}: “${chave}” pode ter no máximo ${max} caracteres.`);
    return t || null;
  };
  const lista = (o: Objeto, chave: string, onde: string): unknown[] => {
    const v = o[chave];
    if (v === undefined || v === null) return [];
    if (Array.isArray(v)) return v;
    erros.push(`${onde}: “${chave}” precisa ser uma lista.`);
    return [];
  };

  sobras(raiz, "Início do arquivo", ["projeto", "grupos"]);
  const p = ehObjeto(raiz.projeto) ? raiz.projeto : {};
  if (raiz.projeto !== undefined && !ehObjeto(raiz.projeto)) erros.push("“projeto” precisa ser um objeto.");
  sobras(p, "Projeto", ["id", "nome", "comite", "comite_slug", "descricao"]);
  const projeto: Plano["projeto"] = {
    id: texto(p, ["id"], "Projeto", 60),
    nome: texto(p, ["nome"], "Projeto", L.nomeProjeto),
    comite: texto(p, ["comite", "comite_slug"], "Projeto", 120),
    descricao: texto(p, ["descricao"], "Projeto", L.descricaoProjeto, false),
  };

  let total = 0;
  const data = (o: Objeto, chaves: string[], onde: string) => {
    const v = texto(o, chaves, onde, 40);
    if (v && !dataValida(v)) erros.push(`${onde}: a data “${v}” precisa estar no formato AAAA-MM-DD.`);
    return v;
  };

  function tarefa(v: unknown, onde: string, sub: boolean): TarefaPlano | null {
    if (!ehObjeto(v)) {
      erros.push(`${onde}: cada tarefa precisa ser um objeto.`);
      return null;
    }
    total++;
    const titulo = texto(v, ["titulo"], onde, L.titulo);
    if (!titulo) erros.push(`${onde}: falta o “titulo”.`);
    const nome = titulo ? `${onde} (“${titulo.slice(0, 40)}”)` : onde;
    sobras(v, nome, [
      "titulo",
      "descricao",
      "responsavel_id",
      "responsavel",
      "prioridade",
      "inicio",
      "data_inicio",
      "entrega",
      "prazo",
      ...(sub ? [] : ["subtarefas"]),
    ]);
    let prioridade: Prioridade | null = null;
    const pedida = texto(v, ["prioridade"], nome, 20);
    if (pedida) {
      const achada = PRIORIDADE_OPCOES.find((o) => o.valor && o.valor === comparavel(pedida));
      if (achada) prioridade = achada.valor as Prioridade;
      else erros.push(`${nome}: prioridade “${pedida}” não existe. Use baixa, media, alta ou urgente.`);
    }
    const inicio = data(v, ["inicio", "data_inicio"], nome);
    const entrega = data(v, ["entrega", "prazo"], nome);
    if (inicio && entrega && dataValida(inicio) && dataValida(entrega) && inicio > entrega) {
      erros.push(`${nome}: o início é depois da entrega.`);
    }
    return {
      titulo: titulo ?? "",
      descricao: texto(v, ["descricao"], nome, L.descricao, false),
      responsavel: texto(v, ["responsavel_id", "responsavel"], nome, 120),
      prioridade,
      inicio,
      entrega,
      subtarefas: sub ? [] : lista(v, "subtarefas", nome).flatMap((s, i) => tarefa(s, `${nome} › subtarefa ${i + 1}`, true) ?? []),
    };
  }

  const brutos = lista(raiz, "grupos", "Início do arquivo");
  if (!brutos.length) erros.push("Inclua pelo menos um grupo em “grupos”.");
  if (brutos.length > L.grupos) return { erros: [`São no máximo ${L.grupos} grupos por importação.`] };

  const nomes = new Set<string>();
  const grupos = brutos.flatMap((g, i): GrupoPlano[] => {
    const onde = `Grupo ${i + 1}`;
    if (!ehObjeto(g)) {
      erros.push(`${onde}: cada grupo precisa ser um objeto.`);
      return [];
    }
    const nome = texto(g, ["nome"], onde, L.nomeGrupo);
    if (!nome) erros.push(`${onde}: falta o “nome”.`);
    else if (nomes.has(comparavel(nome))) erros.push(`O grupo “${nome}” aparece mais de uma vez. Junte as tarefas em um só.`);
    else nomes.add(comparavel(nome));
    const rotulo = nome ? `Grupo “${nome}”` : onde;
    sobras(g, rotulo, ["nome", "cor", "tarefas"]);
    const cor = texto(g, ["cor"], rotulo, 20);
    if (cor && !corHexValida(cor)) avisos.push(`${rotulo}: a cor “${cor}” não é um código como #579bfc; vou escolher outra.`);
    return [
      {
        nome: nome ?? "",
        cor: cor && corHexValida(cor) ? cor.toLowerCase() : null,
        tarefas: lista(g, "tarefas", rotulo).flatMap((t, j) => tarefa(t, `${rotulo} › tarefa ${j + 1}`, false) ?? []),
      },
    ];
  });
  if (total > L.tarefas) erros.push(`São ${total} tarefas e subtarefas; o limite é ${L.tarefas} por importação. Divida em partes.`);

  // Muitos erros iguais não ajudam: mostra os primeiros.
  if (erros.length) return { erros: erros.length > 12 ? [...erros.slice(0, 12), `E mais ${erros.length - 12} problemas.`] : erros };
  return { plano: { projeto, grupos }, avisos: avisos.slice(0, 12) };
}
