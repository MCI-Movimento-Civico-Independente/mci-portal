import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { TbCards, TbClock, TbUsers } from "react-icons/tb";
import { Carregando, ErroDaSecao, TituloDeSecao } from "@/components/comunidade/Falhas";
import { AtualizarAoVivo } from "@/components/jogos/AtualizarAoVivo";
import { ListaDeSalas } from "@/components/jogos/ListaDeSalas";
import { getSessao } from "@/lib/auth/sessao";
import { JOGOS } from "@/lib/jogos/catalogo";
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
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {JOGOS.map((j) => (
            <li key={j.slug}>
              <Link href={`/comunidade/jogos/${j.slug}`} className="flex h-full flex-col gap-3 border-2 border-inverso bg-cartao p-5 hover:border-marca">
                <span className="flex items-center gap-2">
                  <span className="flex size-10 items-center justify-center bg-inverso text-sobre-inverso">
                    <TbCards size={22} aria-hidden="true" />
                  </span>
                  <span className="font-impacto text-2xl uppercase leading-none">{j.nome}</span>
                </span>
                <span className="text-sm">{j.chamada}</span>
                <span className="rotulo mt-auto flex flex-wrap gap-4 text-[10px] text-suave">
                  <span className="flex items-center gap-1"><TbUsers aria-hidden="true" /> {j.jogadores}</span>
                  <span className="flex items-center gap-1"><TbClock aria-hidden="true" /> {j.duracao}</span>
                </span>
              </Link>
            </li>
          ))}
          <li className="flex flex-col justify-center gap-1 border-2 border-dashed border-borda-forte p-5 text-sm">
            <p className="font-bold">Mais jogos em breve</p>
            <p className="text-suave">Tem ideia de jogo para a comunidade? Mande em Enviar.</p>
          </li>
        </ul>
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
