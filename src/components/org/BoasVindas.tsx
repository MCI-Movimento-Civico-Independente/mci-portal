"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { concluirBoasVindasAction } from "@/app/org/boas-vindas";
import { Botao } from "@/components/ui/Botao";
import { MiniCronograma, MiniPagina, MiniTabela, MiniVisaoGeral } from "./IlustracoesDoPasseio";

/** O menu do avatar dispara este evento para rever o passeio. */
export const EVENTO_PASSEIO = "mci:abrir-boas-vindas";

type Passo = {
  /** Tela mostrada por trás: o passeio leva a pessoa até ela. */
  rota: string;
  /** Item do menu a destacar (o href dele). */
  destaque?: string;
  /** "centro": janela com fundo escuro. "lateral": cartão ao lado, para ver a tela de verdade. */
  modo: "centro" | "lateral";
  grupo: string;
  titulo: string;
  texto: string;
  pontos?: string[];
  ilustracao?: ReactNode;
};

function passosDo(nome: string): Passo[] {
  return [
    {
      rota: "/org",
      modo: "centro",
      grupo: "Boas-vindas",
      titulo: `Bem-vindo(a) ao portal da MCI, ${nome}!`,
      texto: "Aqui a organização acompanha tarefas, projetos, reuniões e documentos num só lugar. Vamos passear pelas telas principais, em cerca de dois minutos. Você pode pular quando quiser e rever depois pelo menu do seu avatar.",
    },
    {
      rota: "/org",
      destaque: "/org",
      modo: "lateral",
      grupo: "Início",
      titulo: "Início: seu ponto de partida",
      texto: "Ao entrar, é aqui que você cai. Um resumo do que importa para você hoje:",
      pontos: ["Minhas tarefas: o que está com você, com os prazos à vista.", "Próximos: reuniões e debates dos próximos dias.", "Seu nível e os comitês, com quantas tarefas abertas cada um tem."],
    },
    {
      rota: "/org/tarefas",
      destaque: "/org/tarefas",
      modo: "lateral",
      grupo: "Minhas tarefas",
      titulo: "Minhas tarefas",
      texto: "Todas as tarefas num lugar só, vendo as suas ou as de todos.",
      pontos: ["Use “Nova tarefa”, no topo, para criar uma.", "Filtre por comitê, projeto ou pessoa.", "Abra uma tarefa para comentar, mudar prazo e executor, e ver subtarefas."],
    },
    {
      rota: "/org/projetos",
      destaque: "/org/projetos",
      modo: "lateral",
      grupo: "Projetos",
      titulo: "Projetos: um espaço para cada trabalho",
      texto: "Cada projeto reúne tarefas, páginas e arquivos. Cada cartão mostra o progresso e as tarefas abertas.",
      pontos: ["O quadro principal tem grupos de tarefas, como colunas de um mural: arraste a tarefa de um grupo para outro.", "Um projeto pode ser restrito a um comitê, em “Quem pode ver”.", "Não vamos abrir nenhum projeto agora. Nos próximos passos, veja o que há dentro de um."],
    },
    {
      rota: "/org/projetos",
      modo: "centro",
      grupo: "Dentro de um projeto",
      titulo: "Páginas estilo Notion",
      texto: "Além do quadro, cada projeto tem abas. Crie páginas de texto, como atas, planos e anotações, com títulos, listas, tabelas, imagens e arquivos.",
      pontos: ["Digite “{” para citar uma tarefa: ela aparece na página com o status atualizado.", "Digite “@” para marcar uma pessoa, que recebe um aviso."],
      ilustracao: <MiniPagina />,
    },
    {
      rota: "/org/projetos",
      modo: "centro",
      grupo: "Dentro de um projeto",
      titulo: "Cronograma",
      texto: "A linha do tempo do projeto: cada tarefa vira uma barra do início ao prazo.",
      pontos: ["A linha laranja marca o dia de hoje.", "Setas mostram quem depende de quem.", "Arraste uma barra para mudar as datas; clique nela para abrir a tarefa."],
      ilustracao: <MiniCronograma />,
    },
    {
      rota: "/org/projetos",
      modo: "centro",
      grupo: "Dentro de um projeto",
      titulo: "Visão geral",
      texto: "Como o projeto está andando, de relance.",
      pontos: ["Uma barra por grupo, dividida pelo status das tarefas; clique num pedaço para ver só aquelas tarefas.", "Tarefas atrasadas, entregas dos próximos 7 dias e a carga de cada pessoa."],
      ilustracao: <MiniVisaoGeral />,
    },
    {
      rota: "/org/projetos",
      modo: "centro",
      grupo: "Dentro de um projeto",
      titulo: "Tabela",
      texto: "Todas as tarefas do projeto em linhas e colunas, para comparar e atualizar rápido.",
      pontos: ["Clique numa célula para editar status, executor, prazo e outros campos.", "Escolha as colunas, filtre, agrupe e exporte."],
      ilustracao: <MiniTabela />,
    },
    {
      rota: "/org/calendario",
      destaque: "/org/calendario",
      modo: "lateral",
      grupo: "Calendário",
      titulo: "Calendário: prazos e reuniões",
      texto: "O mês inteiro com as tarefas que têm data e as reuniões.",
      pontos: ["Clique num dia para ver a lista dele logo abaixo.", "Use o filtro para ver só as suas tarefas, ou um comitê ou projeto.", "“Nova reunião” convida pessoas, que confirmam presença."],
    },
    {
      rota: "/org/documentos",
      destaque: "/org/documentos",
      modo: "lateral",
      grupo: "Documentos",
      titulo: "Documentos: atas, estatuto e guias",
      texto: "Os documentos da organização, fora dos projetos, organizados em pastas por tema.",
      pontos: ["Escreva no mesmo editor das páginas dos projetos.", "Ache rápido pela busca, pelos recentes e pelos favoritos (a estrela).", "Na página de uma reunião, “Criar ata” já abre o documento na pasta de atas."],
    },
  ];
}

/**
 * Passeio de boas-vindas: leva a pessoa por cada tela principal, com um cartão que explica o que
 * há nela e destaca o item do menu. Abre sozinho no primeiro acesso; pular ou fechar também conta
 * como visto. O menu do avatar permite rever.
 */
export function BoasVindas({
  primeiroAcesso,
  primeiroNome,
  temTelegram,
  irPara,
}: {
  primeiroAcesso: boolean;
  primeiroNome: string;
  temTelegram: boolean | null;
  /** Como levar a pessoa até a tela do passo. Sem isto, navega pelo roteador (só os testes trocam). */
  irPara?: (rota: string) => void;
}) {
  const router = useRouter();
  const ir = irPara ?? ((r: string) => router.push(r));
  const pathname = usePathname();
  const passos = passosDo(primeiroNome);
  // O passo final (avisos e Telegram) é um passo a mais, depois dos de tela.
  const total = passos.length + 1;
  const [aberto, setAberto] = useState(primeiroAcesso);
  const [passo, setPasso] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const ultimo = passo === total - 1;
  const atual = ultimo ? null : passos[passo];
  const rota = atual?.rota ?? "/org";
  const modo = atual?.modo ?? "centro";

  // Rever o passeio, pelo menu do avatar.
  useEffect(() => {
    const abrir = () => {
      setErro(null);
      setPasso(0);
      setAberto(true);
    };
    window.addEventListener(EVENTO_PASSEIO, abrir);
    return () => window.removeEventListener(EVENTO_PASSEIO, abrir);
  }, []);

  // Cada passo mostra a tela dele por trás.
  useEffect(() => {
    if (!aberto) return;
    if (pathname !== rota) ir(rota);
    // Só ao mudar de passo; o caminho muda por causa do push.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, passo]);

  // Destaca o item do menu do passo (nas duas barras: lateral e inferior).
  useEffect(() => {
    if (!aberto || !atual?.destaque) return;
    const itens = [...document.querySelectorAll<HTMLElement>(`nav[aria-label="Principal"] a[data-nav="${atual.destaque}"]`)];
    for (const i of itens) i.dataset.destaque = "true";
    return () => {
      for (const i of itens) delete i.dataset.destaque;
    };
  }, [aberto, atual?.destaque, pathname]);

  // Janela de fundo escuro: o <dialog> nativo; o cartão lateral deixa a tela à vista.
  useEffect(() => {
    if (aberto && modo === "centro" && dialogo.current && !dialogo.current.open) dialogo.current.showModal();
  }, [aberto, modo, passo]);

  // O foco acompanha o passo (depois de abrir a janela, que leva o foco ao primeiro botão): quem usa
  // teclado ou leitor de tela ouve o título novo.
  useEffect(() => {
    if (aberto) titulo.current?.focus({ preventScroll: true });
  }, [aberto, modo, passo]);

  async function terminar(paraOInicio = false) {
    if (primeiroAcesso) {
      const r = await concluirBoasVindasAction().catch(() => ({ erro: "Não deu para salvar." }));
      // Se não gravou, fecha mesmo assim: o passeio volta no próximo acesso, sem prender ninguém.
      if (r.erro) console.error("Boas-vindas não foram registradas.");
    }
    setAberto(false);
    if (paraOInicio && pathname !== "/org") ir("/org");
  }

  // Esc pula o passeio, nos dois modos.
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      void terminar();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, pathname]);

  if (!aberto) return null;

  const corpo = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="rotulo text-suave" aria-live="polite">
          Passo {passo + 1} de {total} · {atual?.grupo ?? "Avisos"}
        </p>
        <button type="button" onClick={() => void terminar()} className="-mr-2 min-h-11 px-2 text-sm font-bold text-suave underline hover:text-texto">
          Pular
        </button>
      </div>
      <div aria-hidden="true" className="mb-3 flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 flex-1 ${i <= passo ? "bg-marca" : "bg-borda"}`} />
        ))}
      </div>
      <h2 ref={titulo} tabIndex={-1} id="titulo-passeio" className="font-titulo text-xl font-black uppercase leading-tight tracking-tight outline-none md:text-2xl">
        {atual ? atual.titulo : "Receba os avisos importantes"}
      </h2>
      {atual ? (
        <>
          <p className="mt-2 text-[15px]">{atual.texto}</p>
          {atual.pontos && (
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm">
              {atual.pontos.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {atual.ilustracao && <div className="mt-3">{atual.ilustracao}</div>}
        </>
      ) : (
        <>
          <p className="mt-2 text-[15px]">Quando alguém menciona você, passa uma tarefa para você ou marca uma reunião, o aviso aparece no sininho do portal. Em Notificações, você escolhe o que quer receber e onde.</p>
          <p className="mt-2 text-[15px]">
            {temTelegram === null
              ? "Com o Telegram ligado à sua conta, os avisos também chegam pelo bot Carcará. Para ligar, entre no portal pelo Telegram. Em Notificações, você liga ou desliga cada tipo."
              : temTelegram
                ? "Seu Telegram já está ligado à conta: menções, atribuições, tarefas liberadas e reuniões já chegam pelo bot Carcará. Dá para ligar ou desligar cada tipo."
                : "Para receber também no Telegram, entre no portal pelo Telegram: os avisos chegam pelo bot Carcará. Depois, em Notificações, você liga cada tipo."}
          </p>
        </>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-sm font-bold text-marca-texto">
          {erro}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {passo > 0 && (
          <Botao variante="secundario" onClick={() => setPasso(passo - 1)}>
            Voltar
          </Botao>
        )}
        {ultimo ? (
          <>
            <Link
              href="/org/notificacoes?aba=preferencias"
              onClick={() => void terminar()}
              className="inline-flex min-h-11 items-center justify-center border-2 border-inverso px-5 text-sm font-bold hover:bg-inverso hover:text-sobre-inverso"
            >
              Escolher avisos
            </Link>
            <Botao onClick={() => void terminar(true)}>Concluir</Botao>
          </>
        ) : (
          <Botao onClick={() => setPasso(passo + 1)}>{passo === 0 ? "Começar o passeio" : "Próximo"}</Botao>
        )}
      </div>
    </>
  );

  return modo === "centro" ? (
    <dialog
      key="centro"
      ref={dialogo}
      aria-labelledby="titulo-passeio"
      onCancel={(e) => e.preventDefault()}
      className="m-auto max-h-[92dvh] w-[min(100%-1.5rem,34rem)] overflow-y-auto border-2 border-texto bg-menu p-4 text-texto backdrop:bg-black/60 md:p-6"
    >
      {corpo}
    </dialog>
  ) : (
    // Não é modal: a tela de verdade fica à vista e clicável. Acima da barra inferior, no celular.
    <section
      key="lateral"
      role="dialog"
      aria-modal="false"
      aria-labelledby="titulo-passeio"
      className="fixed inset-x-3 bottom-[84px] z-40 max-h-[62dvh] overflow-y-auto border-2 border-texto bg-menu p-4 text-texto md:inset-x-auto md:bottom-6 md:right-6 md:w-[24rem] md:max-h-[80dvh]"
    >
      {corpo}
    </section>
  );
}
