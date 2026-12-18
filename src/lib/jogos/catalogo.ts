// Catálogo dos jogos da comunidade. Um jogo novo entra aqui e ganha o próprio módulo em src/lib/jogos/<slug>.

export type JogoDoCatalogo = {
  slug: string;
  nome: string;
  chamada: string;
  descricao: string;
  jogadores: string;
  duracao: string;
  regras: string[];
};

export const JOGOS: JogoDoCatalogo[] = [
  {
    slug: "plenario",
    nome: "Plenário do Absurdo",
    chamada: "Complete a pauta com a resposta mais absurda.",
    descricao:
      "A cada rodada sai uma pauta com lacuna. Cada pessoa arrasta da mão a carta que completa melhor a frase, e o relator da vez escolhe a vencedora. Quem chegar primeiro aos pontos leva o plenário.",
    jogadores: "3 a 10 pessoas",
    duracao: "20 a 40 min",
    regras: [
      "Todo mundo começa com 10 cartas de resposta.",
      "A cada rodada, uma pessoa é o relator e vira a pauta.",
      "Os outros arrastam a carta (ou as cartas, se houver duas lacunas) até a pauta.",
      "O relator vira as respostas uma a uma e escolhe a mais engraçada: ela vale 1 ponto.",
      "O relator muda a cada rodada. Vence quem chegar primeiro aos pontos da sala.",
    ],
  },
  {
    slug: "jabuti",
    nome: "Emenda Jabuti",
    chamada: "Aprove os projetos antes que a Bancada Oculta enfie um jabuti.",
    descricao:
      "Jogo de dedução social. A maioria (Mandatos Limpos) tenta aprovar três projetos de lei; uma bancada infiltrada, que se conhece, tenta derrubá-los com jabutis sem ser descoberta. Todo mundo joga e vota. Abram uma chamada de voz: a conversa é metade do jogo.",
    jogadores: "5 a 10 pessoas",
    duracao: "20 a 35 min",
    regras: [
      "Cada pessoa recebe um papel secreto: Mandato Limpo (maioria) ou Bancada Oculta (minoria, que sabe quem são os colegas).",
      "A cada projeto, quem preside escolhe a comissão. A presidência passa de mão em mão.",
      "Todo mundo vota a comissão em aberto. Rejeitou, a presidência passa. Cinco rejeições seguidas: a Bancada Oculta vence.",
      "A comissão vota o projeto em segredo: Aprovar ou Jabuti. Mandato Limpo só pode aprovar. Um jabuti derruba o projeto.",
      "Três projetos aprovados: vencem os Mandatos Limpos. Três derrubados: vence a Bancada Oculta. No fim, todos os papéis aparecem.",
    ],
  },
];

export const jogoPorSlug = (slug: string) => JOGOS.find((j) => j.slug === slug) ?? null;

/** Canal ao vivo da lista de salas e de cada sala (Supabase Realtime, canais privados). */
export const CANAL_SALAS = "jogos:salas";
export const canalDaSala = (salaId: string) => `sala:${salaId}`;
