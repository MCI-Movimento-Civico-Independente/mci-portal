import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { EntradaDeConvidado } from "@/components/jogos/EntradaDeConvidado";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/ui/Logo";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import { getJogador } from "@/lib/jogos/jogador";
import { salaPorCodigo } from "@/lib/jogos/servidor";

export const metadata = { title: "Entrar na sala · Jogos · MCi" };

const CODIGO = /^[A-Z0-9]{5}$/;

export default function EntrarNaSalaPage({ params }: { params: Promise<{ codigo: string }> }) {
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
  if (await getJogador()) redirect(`/jogar/${codigo}`);
  const sala = await salaPorCodigo(codigo);
  if (!sala) notFound();
  const jogo = jogoPorSlug(sala.jogo);
  const encerrada = sala.status === "encerrada";

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-[18px] py-12">
      <div className="fixed right-5 top-5 z-10">
        <ThemeToggle />
      </div>
      <Logo className="self-start text-5xl" />
      <div>
        <p className="rotulo text-[11px] text-marca-texto">{jogo?.nome ?? "Jogo"} · sala {codigo}</p>
        <h1 className="mt-1 font-titulo text-4xl font-black uppercase leading-tight tracking-tight">{sala.nome}</h1>
        <p className="mt-2 text-suave">
          {encerrada ? "Esta sala já foi encerrada." : `${sala.estado.jogadores.filter((j) => j.ativo).length} de ${sala.estado.config.maxJogadores} pessoas na mesa.`}
        </p>
      </div>
      {!encerrada && <EntradaDeConvidado codigo={codigo} />}
    </main>
  );
}
