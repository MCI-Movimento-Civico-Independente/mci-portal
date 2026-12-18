import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Carregando, ErroDaSecao, TituloDeSecao } from "@/components/comunidade/Falhas";
import { AtualizarAoVivo } from "@/components/jogos/AtualizarAoVivo";
import { CriarSala } from "@/components/jogos/CriarSala";
import { CriarSalaJabuti } from "@/components/jogos/jabuti/CriarSalaJabuti";
import { CriarSalaStop } from "@/components/jogos/stop/CriarSalaStop";
import { ListaDeSalas } from "@/components/jogos/ListaDeSalas";
import { getSessao } from "@/lib/auth/sessao";
import { jogoPorSlug } from "@/lib/jogos/catalogo";
import { listarPacotes, listarSalas } from "@/lib/jogos/servidor";

export const metadata = { title: "Jogos · Comunidade MCi" };

export default async function JogoPage({ params }: { params: Promise<{ jogo: string }> }) {
  const { jogo: slug } = await params;
  const sessao = await getSessao();
  if (!sessao) redirect(`/login?next=/comunidade/jogos/${encodeURIComponent(slug)}`);
  const jogo = jogoPorSlug(slug);
  if (!jogo) notFound();
  await connection();
  return (
    <div className="flex flex-col gap-8">
      <AtualizarAoVivo />
      <header className="flex flex-col gap-3">
        <p className="rotulo text-suave">
          <Link href="/comunidade/jogos" className="inline-flex min-h-11 items-center text-marca-texto hover:underline">
            Jogos
          </Link>
          <span aria-hidden="true"> / </span>
          {jogo.nome}
        </p>
        <TituloDeSecao titulo={jogo.nome} rotulo={`// ${jogo.jogadores}`} />
        <p className="max-w-2xl text-sm">{jogo.descricao}</p>
      </header>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section className="flex flex-col gap-3">
          <TituloDeSecao titulo="Salas abertas" rotulo="// ao vivo" />
          <Suspense fallback={<Carregando linhas={2} />}>
            <Salas contaId={sessao.conta.id} jogo={jogo.slug} />
          </Suspense>
          <details className="mt-4 border-2 border-borda bg-cartao p-4 text-sm">
            <summary className="cursor-pointer font-bold">Como se joga</summary>
            <ol className="mt-3 list-decimal space-y-1 pl-5">
              {jogo.regras.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ol>
          </details>
        </section>
        <section className="flex flex-col gap-3">
          <TituloDeSecao titulo="Criar sala" />
          <Suspense fallback={<Carregando linhas={2} />}>
            <Formulario jogo={jogo.slug} nomePadrao={`Sala de ${sessao.primeiroNome}`} />
          </Suspense>
          {sessao.souAdmin && jogo.slug === "plenario" && (
            <Link href="/org/admin/cartas" className="rotulo inline-flex min-h-11 w-fit items-center text-marca-texto hover:underline">
              Gerenciar pacotes e cartas (admin)
            </Link>
          )}
        </section>
      </div>
    </div>
  );
}

async function Salas({ contaId, jogo }: { contaId: string; jogo: string }) {
  let salas;
  try {
    salas = await listarSalas(contaId, jogo);
  } catch (erro) {
    console.error("Jogos: falha ao ler as salas:", erro);
    return <ErroDaSecao />;
  }
  return <ListaDeSalas salas={salas} mostrarJogo={false} />;
}

async function Formulario({ jogo, nomePadrao }: { jogo: string; nomePadrao: string }) {
  if (jogo === "stop") return <CriarSalaStop nomePadrao={nomePadrao.replace(/^Sala/, "Stop")} />;
  if (jogo === "jabuti") return <CriarSalaJabuti nomePadrao={nomePadrao.replace(/^Sala/, "Sessão")} />;
  let pacotes;
  try {
    pacotes = await listarPacotes(jogo);
  } catch (erro) {
    console.error("Jogos: falha ao ler os pacotes:", erro);
    return <ErroDaSecao />;
  }
  return <CriarSala jogo={jogo} pacotes={pacotes} nomePadrao={nomePadrao} />;
}
