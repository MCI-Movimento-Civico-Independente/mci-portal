// O texto que a pessoa cola no assistente de IA antes de planejar o projeto.
import type { Catalogos, ProjetoExistente } from "./analise";
import { LIMITE_IMPORTACAO as L } from "./formato";

export function instrucoesParaIA(cat: Catalogos, atual: ProjetoExistente | null): string {
  const subtarefa = { titulo: "Revisar textos", responsavel_id: "ID de uma pessoa da lista", entrega: "AAAA-MM-DD" };
  const exemplo = {
    projeto: atual ? { id: atual.id } : { nome: "Campanha de lançamento", comite: "codigo-do-comite", descricao: "Do que se trata." },
    grupos: [
      {
        nome: "Divulgação",
        tarefas: [
          {
            titulo: "Criar peças para as redes",
            descricao: "Três artes para o lançamento.",
            responsavel_id: "ID de uma pessoa da lista",
            prioridade: "alta",
            inicio: "AAAA-MM-DD",
            entrega: "AAAA-MM-DD",
            subtarefas: [subtarefa],
          },
        ],
      },
    ],
  };

  const nomeDoComite = new Map(cat.comites.map((c) => [c.slug, c.nome]));
  const linhas = [
    atual
      ? `Quero planejar novas etapas do projeto “${atual.nome}” e importar no portal do MCI.`
      : "Quero planejar um projeto novo e importar no portal do MCI.",
    "Converse comigo para definir as etapas. Quando eu pedir o resultado, responda com um único bloco JSON neste formato, sem comentários:",
    "",
    "```json",
    JSON.stringify(exemplo, null, 2),
    "```",
    "",
    "Regras:",
    "- “grupos” são as etapas do projeto. Cada grupo tem “tarefas”, e cada tarefa pode ter “subtarefas” (um nível só).",
    atual
      ? "- Obrigatórios: o nome de cada grupo e o título de cada tarefa e subtarefa."
      : "- Obrigatórios: o nome e o comitê do projeto, o nome de cada grupo e o título de cada tarefa e subtarefa.",
    "- Os outros campos são opcionais: deixe de fora o que não foi definido, sem inventar.",
    "- “responsavel_id”: copie exatamente um ID da lista de pessoas abaixo. Nunca invente um ID.",
    "- “prioridade”: baixa, media, alta ou urgente.",
    `- “inicio” e “entrega”: AAAA-MM-DD. Hoje é ${cat.hoje}.`,
    "- Descrições em texto simples, sem Markdown.",
    "- Não acrescente outros campos.",
    `- Limites: ${L.grupos} grupos; ${L.tarefas} tarefas e subtarefas somadas; título com até ${L.titulo} caracteres; nome de grupo com até ${L.nomeGrupo}.`,
    "",
  ];

  if (atual) {
    linhas.push(
      "O projeto já existe. Inclua só o que for novo. Para acrescentar tarefas a um grupo existente, repita o nome dele exatamente;",
      "para acrescentar subtarefas a uma tarefa existente, repita o grupo e o título dela exatamente.",
      "",
      "O que o projeto já tem:",
      ...(atual.grupos.length
        ? atual.grupos.flatMap((g) => [
            `Grupo: ${g.nome}`,
            ...g.tarefas.flatMap((t) => [`  - ${t.titulo}`, ...t.subtarefas.map((s) => `    - ${s}`)]),
          ])
        : ["(nada ainda)"]),
    );
  } else {
    linhas.push("Comitês (use o código em “comite”):", ...cat.comites.map((c) => `- ${c.slug}: ${c.nome}`));
  }

  linhas.push(
    "",
    "Pessoas (ID | nome | comitês):",
    ...cat.pessoas.map((p) => `- ${p.id} | ${p.nome}${p.comites.length ? ` | ${p.comites.map((s) => nomeDoComite.get(s) ?? s).join(", ")}` : ""}`),
  );
  return linhas.join("\n");
}
