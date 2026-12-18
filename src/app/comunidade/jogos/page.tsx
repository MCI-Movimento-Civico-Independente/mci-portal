import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Carregando, ErroDaSecao, TituloDeSecao } from "@/components/comunidade/Falhas";
import { AtualizarAoVivo } from "@/components/jogos/AtualizarAoVivo";
import { CatalogoDeJogos } from "@/components/jogos/CatalogoDeJogos";
import { ListaDeSalas } from "@/components/jogos/ListaDeSalas";
import { getSessao } from "@/lib/auth/sessao";
import { listarSalas } from "@/lib/jogos/servidor";

export const metadata = { title: "Jogos · Comunidade MCi" };

export default async function JogosPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/jogos");
  await connection();
  return (
    <div className="flex flex-col gap-8">
      <AtualizarAoVivo />
      <section className="flex flex-col gap-3">
        <TituloDeSecao rotulo="// para descontrair" titulo="Jogos" />
        <p className="max-w-xl text-sm text-suave">Jogos rápidos para a comunidade jogar junto, ao vivo. Escolha um jogo, crie uma sala e mande o link para a turma.</p>
        <CatalogoDeJogos />
      </section>
      <section className="flex flex-col gap-3">
        <TituloDeSecao titulo="Salas abertas" rotulo="// ao vivo" />
        <Suspense fallback={<Carregando linhas={2} />}>
          <Salas contaId={sessao.conta.id} />
        </Suspense>
      </section>
    </div>
  );
}

async function Salas({ contaId }: { contaId: string }) {
  let salas;
  try {
    salas = await listarSalas(contaId);
  } catch (erro) {
    console.error("Jogos: falha ao ler as salas:", erro);
    return <ErroDaSecao />;
  }
  return <ListaDeSalas salas={salas} />;
}
