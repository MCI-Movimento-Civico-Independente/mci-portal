import { Suspense } from "react";
import type { Viewport } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Vazio } from "@/components/comunidade/Falhas";
import { SalaDoJogo } from "@/components/jogos/SalaDoJogo";
import { getJogador } from "@/lib/jogos/jogador";
import { salaPorCodigo } from "@/lib/jogos/servidor";

// Página pública da sala, para o link que se manda à turma. Membro vai para a sala dentro da
// comunidade; quem não está logado escolhe como entrar; convidado joga aqui mesmo.
export const metadata = { title: "Sala · Jogos · MCi" };

// Mesma largura de tela da sala da comunidade (ver lá o porquê).
export const viewport: Viewport = { width: 1024, initialScale: undefined };

const CODIGO = /^[A-Z0-9]{5}$/;

export default function JogarPage({ params }: { params: Promise<{ codigo: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Promise<{ codigo: string }> }) {
  const codigo = (await params).codigo.toUpperCase();
  if (!CODIGO.test(codigo)) notFound();
  await connection();
  const jogador = await getJogador();
  if (!jogador) redirect(`/jogar/${codigo}/entrar`);
  if (!jogador.convidado) redirect(`/comunidade/jogos/sala/${codigo}`);
  const sala = await salaPorCodigo(codigo);
  if (!sala) notFound();

  if (sala.status === "encerrada") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-[18px]">
        <Vazio titulo="Esta sala já foi encerrada.">Peça um link novo para quem criou a sala.</Vazio>
      </main>
    );
  }
  return <SalaDoJogo sala={sala} jogador={jogador} voltar="/" />;
}
