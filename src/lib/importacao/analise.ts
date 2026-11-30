// Compara o plano lido com o que o portal já tem e diz o que será criado. Funções puras:
// a prévia e a gravação passam pela mesma conta.
import { CORES_GRUPO } from "@/lib/grupos-tipos";
import type { Prioridade } from "@/lib/tarefas-campos";
import { comparavel, type Plano, type TarefaPlano } from "./formato";

export type PessoaImportavel = { id: string; nome: string; comites: string[] };

export type TarefaExistente = { id: string; titulo: string; subtarefas: string[] };
export type ProjetoExistente = {
  id: string;
  nome: string;
  comite: string;
  grupos: { id: string; nome: string; cor: string; tarefas: TarefaExistente[] }[];
};

export type Catalogos = {
  pessoas: PessoaImportavel[];
  comites: { slug: string; nome: string }[];
  /** Nomes dos projetos que já existem, para avisar de repetição. */
  projetos: { nome: string; comite: string }[];
  hoje: string;
};

export type Escolhas = {
  /** Código do comitê escolhido na prévia (projeto novo). */
  comite: string | null;
  /** Responsável escolhido na prévia, por caminho do item. "" é "sem responsável". */
  responsaveis: Record<string, string>;
  /** Em projeto existente: não cria de novo o que já está lá. */
  semRepetir: boolean;
};

export type ItemPrevia = {
  /** Posição no plano, como "0.2" ou "0.2.1". */
  caminho: string;
  titulo: string;
  descricao: string | null;
  prioridade: Prioridade | null;
  inicio: string | null;
  entrega: string | null;
  /** Já está no projeto: não é criado (mas pode ganhar subtarefas). */
  existente: string | null;
  jaExiste: boolean;
  /** Id da pessoa, "" para ninguém, ou null se o pedido não foi reconhecido. */
  responsavel: string | null;
  nota: string | null;
  subtarefas: ItemPrevia[];
};

export type GrupoPrevia = { nome: string; cor: string; existente: string | null; tarefas: ItemPrevia[] };

export type Previa = {
  projeto: { id: string | null; nome: string; descricao: string | null; comite: string | null };
  grupos: GrupoPrevia[];
  avisos: string[];
  /** O que impede de importar. Responsáveis não reconhecidos são contados à parte. */
  impedimentos: string[];
  contagem: { grupos: number; tarefas: number; subtarefas: number; jaExistem: number };
};

export function analisar(plano: Plano, cat: Catalogos, escolhas: Escolhas, atual: ProjetoExistente | null): Previa {
  const avisos: string[] = [];
  const impedimentos: string[] = [];

  const porId = new Map(cat.pessoas.map((p) => [p.id.toLowerCase(), p]));
  const porNome = new Map<string, PessoaImportavel[]>();
  for (const p of cat.pessoas) porNome.set(comparavel(p.nome), [...(porNome.get(comparavel(p.nome)) ?? []), p]);

  function responsavel(caminho: string, pedido: string | null): { responsavel: string | null; nota: string | null } {
    const escolhido = escolhas.responsaveis[caminho];
    if (escolhido !== undefined && (escolhido === "" || porId.has(escolhido))) return { responsavel: escolhido, nota: null };
    if (!pedido) return { responsavel: "", nota: null };
    const direto = porId.get(pedido.toLowerCase());
    if (direto) return { responsavel: direto.id, nota: null };
    const homonimos = porNome.get(comparavel(pedido)) ?? [];
    if (homonimos.length === 1) return { responsavel: homonimos[0].id, nota: `Reconhecido pelo nome “${pedido}”.` };
    return {
      responsavel: null,
      nota: homonimos.length ? `Há ${homonimos.length} pessoas com o nome “${pedido}”.` : `“${pedido}” não é o ID de ninguém da organização.`,
    };
  }

  const contagem = { grupos: 0, tarefas: 0, subtarefas: 0, jaExistem: 0 };
  let atrasadas = 0;

  function item(t: TarefaPlano, caminho: string, existente: string | null, jaExiste: boolean): ItemPrevia {
    if (!jaExiste && t.entrega && t.entrega < cat.hoje) atrasadas++;
    return {
      caminho,
      titulo: t.titulo,
      descricao: t.descricao,
      prioridade: t.prioridade,
      inicio: t.inicio,
      entrega: t.entrega,
      existente,
      jaExiste,
      // Quem já existe não é alterado, então não há o que escolher.
      ...(jaExiste ? { responsavel: "", nota: null } : responsavel(caminho, t.responsavel)),
      subtarefas: [],
    };
  }

  const reaproveitar = atual && escolhas.semRepetir;
  const grupos = plano.grupos.map((g, i): GrupoPrevia => {
    const doProjeto = atual?.grupos.find((x) => comparavel(x.nome) === comparavel(g.nome));
    if (!doProjeto) contagem.grupos++;
    // Cada tarefa que existe só pode ser usada uma vez.
    const disponiveis = reaproveitar ? [...(doProjeto?.tarefas ?? [])] : [];
    const tarefas = g.tarefas.map((t, j): ItemPrevia => {
      const caminho = `${i}.${j}`;
      const n = disponiveis.findIndex((x) => comparavel(x.titulo) === comparavel(t.titulo));
      const igual = n >= 0 ? disponiveis.splice(n, 1)[0] : null;
      if (igual) contagem.jaExistem++;
      else {
        contagem.tarefas++;
        const outro = reaproveitar
          ? atual.grupos.find((x) => x !== doProjeto && x.tarefas.some((y) => comparavel(y.titulo) === comparavel(t.titulo)))
          : undefined;
        if (outro) avisos.push(`“${t.titulo}” já existe no grupo “${outro.nome}” e será criada de novo em “${g.nome}”.`);
      }
      const subsExistentes = new Set((igual?.subtarefas ?? []).map(comparavel));
      return {
        ...item(t, caminho, igual?.id ?? null, !!igual),
        subtarefas: t.subtarefas.map((s, k) => {
          const repetida = subsExistentes.has(comparavel(s.titulo));
          if (repetida) contagem.jaExistem++;
          else contagem.subtarefas++;
          return item(s, `${caminho}.${k}`, null, repetida);
        }),
      };
    });
    return {
      nome: doProjeto?.nome ?? g.nome,
      // Grupo que existe mantém a cor que tem.
      cor: doProjeto?.cor ?? g.cor ?? CORES_GRUPO[((atual?.grupos.length ?? 0) + i) % CORES_GRUPO.length].valor,
      existente: doProjeto?.id ?? null,
      tarefas,
    };
  });

  let projeto: Previa["projeto"];
  if (atual) {
    projeto = { id: atual.id, nome: atual.nome, descricao: null, comite: atual.comite };
    if (plano.projeto.id && plano.projeto.id !== atual.id) avisos.unshift("Este plano indica o ID de outro projeto. Confira se o destino está certo.");
  } else {
    const pedido = comparavel(plano.projeto.comite ?? "");
    const comite =
      cat.comites.find((c) => c.slug === escolhas.comite)?.slug ??
      cat.comites.find((c) => comparavel(c.slug) === pedido || comparavel(c.nome) === pedido)?.slug ??
      null;
    projeto = { id: null, nome: plano.projeto.nome ?? "", descricao: plano.projeto.descricao, comite };
    if (!plano.projeto.nome) impedimentos.push("Falta o nome do projeto (“projeto”: { “nome”: … }).");
    if (!comite) impedimentos.push("Escolha o comitê do projeto.");
    if (plano.projeto.id) avisos.unshift("O plano indica um projeto que já existe, mas o destino escolhido é um projeto novo.");
    const nome = comparavel(plano.projeto.nome ?? "");
    if (nome && cat.projetos.some((p) => comparavel(p.nome) === nome)) {
      avisos.unshift(`Já existe um projeto chamado “${plano.projeto.nome}”. Para acrescentar a ele, mude o destino.`);
    }
  }
  if (atrasadas) {
    avisos.push(
      atrasadas === 1
        ? "1 tarefa tem entrega em uma data que já passou. Confira o ano."
        : `${atrasadas} tarefas têm entrega em uma data que já passou. Confira o ano.`,
    );
  }
  if (atual && !contagem.grupos && !contagem.tarefas && !contagem.subtarefas) impedimentos.push("Tudo o que está no plano já existe no projeto.");

  return { projeto, grupos, avisos, impedimentos, contagem };
}

/** Itens que ainda precisam de alguém escolher o responsável. */
export const semResposta = (grupos: GrupoPrevia[], escolhidos: Record<string, string>) =>
  grupos
    .flatMap((g) => g.tarefas.flatMap((t) => [t, ...t.subtarefas]))
    .filter((i) => i.responsavel === null && escolhidos[i.caminho] === undefined);
