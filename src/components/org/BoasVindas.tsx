"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { concluirBoasVindasAction } from "@/app/org/boas-vindas";
import { Botao } from "@/components/ui/Botao";

const PASSOS = [
  {
    titulo: "O quadro é o centro de cada projeto",
    texto: "Cada projeto tem grupos de tarefas, como colunas de um mural. Crie tarefas dentro de um grupo e arraste entre eles conforme o trabalho anda. Abra uma tarefa para ver prazo, responsável, comentários e subtarefas.",
  },
  {
    titulo: "As abas mostram o mesmo projeto de outros jeitos",
    texto: "No alto do projeto você escolhe como olhar para as tarefas: Visão geral, Tabela, Calendário e Cronograma. Também dá para criar páginas de texto, como atas e anotações, e citar tarefas nelas digitando “{”.",
  },
] as const;

/** Três passos no primeiro acesso. Pular ou fechar também conta como visto. */
export function BoasVindas({ temTelegram }: { temTelegram: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [passo, setPasso] = useState(0);
  const [aberto, setAberto] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const ultimo = passo === PASSOS.length;

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  async function terminar() {
    const r = await concluirBoasVindasAction().catch(() => ({ erro: "Não deu para salvar. Tente de novo." }));
    // Se não gravou, fecha mesmo assim: a tela reaparece no próximo acesso, sem prender a pessoa.
    if (r.erro) setErro(r.erro);
    ref.current?.close();
  }

  if (!aberto) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby="titulo-boas-vindas"
      onCancel={(e) => {
        // Esc: conta como pular.
        e.preventDefault();
        void terminar();
      }}
      onClose={() => setAberto(false)}
      className="m-auto w-[min(100%-1.5rem,32rem)] border-2 border-texto bg-menu p-5 text-texto backdrop:bg-black/60 md:p-6"
    >
      <p className="rotulo text-suave" aria-live="polite">
        Passo {passo + 1} de {PASSOS.length + 1}
      </p>
      {!ultimo ? (
        <>
          <h2 id="titulo-boas-vindas" className="mt-2 font-titulo text-2xl font-black uppercase leading-tight tracking-tight">
            {PASSOS[passo].titulo}
          </h2>
          <p className="mt-3 text-[15px]">{PASSOS[passo].texto}</p>
        </>
      ) : (
        <>
          <h2 id="titulo-boas-vindas" className="mt-2 font-titulo text-2xl font-black uppercase leading-tight tracking-tight">
            Receba os avisos importantes
          </h2>
          <p className="mt-3 text-[15px]">
            Quando alguém menciona você, passa uma tarefa para você ou marca uma reunião, o aviso aparece no sininho do portal. Em Notificações você escolhe o que quer receber e onde.
          </p>
          <p className="mt-3 text-[15px]">
            {temTelegram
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
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => void terminar()} className="min-h-11 px-1 text-sm font-bold text-suave underline hover:text-texto">
          Pular
        </button>
        <div className="flex flex-wrap gap-2">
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
              <Botao onClick={() => void terminar()}>Começar</Botao>
            </>
          ) : (
            <Botao onClick={() => setPasso(passo + 1)}>Próximo</Botao>
          )}
        </div>
      </div>
    </dialog>
  );
}
