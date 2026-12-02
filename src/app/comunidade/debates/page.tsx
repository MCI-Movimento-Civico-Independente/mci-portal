import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CartaoDebate } from "@/components/comunidade/CartaoDebate";
import { Carregando, ErroDaSecao, TituloDeSecao, Vazio } from "@/components/comunidade/Falhas";
import { getSessao } from "@/lib/auth/sessao";
import { listarDebates, regrasDeXp } from "@/lib/comunidade/dados";

export const metadata = { title: "Debates · Comunidade MCi" };

export default async function DebatesPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/login?next=/comunidade/debates");
  await connection();
  return (
    <div className="flex flex-col gap-6">
      <TituloDeSecao titulo="Debates" />
      <Suspense fallback={<Carregando linhas={3} />}>
        <Lista contaId={sessao.conta.id} />
      </Suspense>
    </div>
  );
}

async function Lista({ contaId }: { contaId: string }) {
  let d;
  let xp = 0;
  try {
    d = await listarDebates(contaId);
    xp = (await regrasDeXp().catch(() => null))?.get("evento_inscricao")?.xp ?? 0;
  } catch (erro) {
    console.error("Comunidade: falha ao ler os debates:", erro);
    return <ErroDaSecao />;
  }
  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="proximos">
        <h2 id="proximos" className="rotulo text-suave">
          Próximos
        </h2>
        {d.proximos.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {d.proximos.map((x) => (
              <CartaoDebate key={x.id} debate={x} xp={xp} />
            ))}
          </div>
        ) : (
          <Vazio titulo="Nenhum debate marcado.">Tem um tema em mente? Proponha em Enviar.</Vazio>
        )}
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="anteriores">
        <h2 id="anteriores" className="rotulo text-suave">
          Anteriores
        </h2>
        {d.anteriores.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {d.anteriores.map((x) => (
              <CartaoDebate key={x.id} debate={x} passado />
            ))}
          </div>
        ) : (
          <Vazio titulo="Ainda não houve debates." />
        )}
      </section>
    </>
  );
}
