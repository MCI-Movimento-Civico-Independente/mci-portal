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
  {
    slug: "stop",
    nome: "Stop",
    chamada: "Sorteia a letra, preenche os temas e grita STOP antes de todo mundo.",
    descricao:
      "O clássico Stop (ou adedanha), ao vivo. Quem cria a sala escolhe os temas (ou deixa sortear), cria temas próprios, tira as letras difíceis e define o tempo de cada rodada e da conferência.",
    jogadores: "2 a 10 pessoas",
    duracao: "15 a 30 min",
    regras: [
      "A cada rodada sai uma letra, que não se repete na partida.",
      "Preencha cada tema com uma palavra que comece com a letra.",
      "Quem preencher tudo pode pedir STOP: a rodada acaba para todos. Se ninguém pedir, acaba quando o tempo esgota.",
      "Na conferência, todo mundo vê as respostas e anula as que não valem. Metade ou mais dos outros anulou, a resposta não vale.",
      "Resposta válida e só sua vale 10 pontos; repetida vale 5; vazia ou anulada, 0. Vence quem somar mais no fim das rodadas.",
    ],
  },
];

export const jogoPorSlug = (slug: string) => JOGOS.find((j) => j.slug === slug) ?? null;

/** Canal ao vivo da lista de salas e de cada sala (Supabase Realtime, canais privados). */
export const CANAL_SALAS = "jogos:salas";
export const canalDaSala = (salaId: string) => `sala:${salaId}`;
